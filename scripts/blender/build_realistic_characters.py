"""
Realistic characters for "The Memory Beneath the Bakul Tree".

Built from the CC0 MakeHuman base mesh, morph targets, skeleton and skin weights
(github.com/makehumancommunity/makehuman, makehuman/data), assembled, dressed,
rigged and animated in Blender, then exported as GLB.

  python3 mh_build.py <makehuman/data dir> <outdir> [preview]
"""
import sys, os, json, math, itertools, random
import numpy as np
import bpy, bmesh
from mathutils import Vector, Euler, Matrix, Quaternion

DATA = sys.argv[1]
OUT = sys.argv[2]
PREVIEW = len(sys.argv) > 3 and sys.argv[3] == "preview"
os.makedirs(OUT, exist_ok=True)
FPS = 30
WHICH = os.environ.get("WHICH", "both")


# ═════════════════════════ MakeHuman data ═════════════════════════
def load_obj():
    vs, vts, faces = [], [], []
    g = None
    for line in open(os.path.join(DATA, "3dobjs/base.obj")):
        if line.startswith("v "):
            vs.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("vt "):
            vts.append([float(x) for x in line.split()[1:3]])
        elif line.startswith("g "):
            g = line.split()[1]
        elif line.startswith("f "):
            idx, uv = [], []
            for t in line.split()[1:]:
                p = t.split("/")
                idx.append(int(p[0]) - 1)
                uv.append(int(p[1]) - 1 if len(p) > 1 and p[1] else -1)
            faces.append((idx, uv, g))
    return np.array(vs, np.float64), np.array(vts), faces


def load_target(rel):
    d = {}
    path = os.path.join(DATA, "targets", rel)
    for line in open(path):
        if line[0] in "#\n":
            continue
        p = line.split()
        d[int(p[0])] = np.array([float(p[1]), float(p[2]), float(p[3])])
    return d


def apply_targets(base, spec):
    v = base.copy()
    for rel, w in spec:
        if w == 0:
            continue
        for i, dv in load_target(rel).items():
            v[i] += dv * w
    return v


SKEL = json.load(open(os.path.join(DATA, "rigs/default.mhskel")))
WEIGHTS = json.load(open(os.path.join(DATA, "rigs/default_weights.mhw")))["weights"]
BASE_V, BASE_UV, FACES = load_obj()


def to_blender(v, scale, zoff):
    # MakeHuman: Y up, +Z forward, decimetres  →  Blender: Z up, facing -Y, metres
    out = np.empty_like(v)
    out[:, 0] = v[:, 0] * scale
    out[:, 1] = -v[:, 2] * scale
    out[:, 2] = v[:, 1] * scale + zoff
    return out


# ═════════════════════════ blender helpers ═════════════════════════
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def material(name, color=None, rough=0.6, vcol=False, tex=None, sheen=0.0, spec=0.5, alpha_tex=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    if "Specular IOR Level" in b.inputs:
        b.inputs["Specular IOR Level"].default_value = spec
    if sheen and "Sheen Weight" in b.inputs:
        b.inputs["Sheen Weight"].default_value = sheen
    if color:
        b.inputs["Base Color"].default_value = (*color, 1)
        m.diffuse_color = (*color, 1)
    if vcol:
        a = nt.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Col"
        nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    if tex:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(tex)
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        if alpha_tex:
            nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
            m.blend_method = "HASHED" if hasattr(m, "blend_method") else None
    return m


def mesh_from(name, verts, faces, uvs=None, mats=None, mat_idx=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.validate()
    if uvs is not None:
        uvl = me.uv_layers.new(name="UVMap")
        k = 0
        for p in me.polygons:
            for li in p.loop_indices:
                uvl.data[li].uv = uvs[k]
                k += 1
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for m in mats or []:
        o.data.materials.append(m)
    if mat_idx is not None:
        for p, mi in zip(o.data.polygons, mat_idx):
            p.material_index = mi
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def sub_mesh(name, V, groups, keep_face, mats=None, mat_rule=None, offset=0.0, with_uv=True):
    """Builds an object from the base faces selected by keep_face(face_index, verts_idx, group)."""
    sel = [k for k, (idx, uv, g) in enumerate(FACES) if g in groups and keep_face(k, idx, g)]
    used = sorted({i for k in sel for i in FACES[k][0]})
    remap = {g_: i for i, g_ in enumerate(used)}
    verts = V[used].copy()
    faces = [[remap[i] for i in FACES[k][0]] for k in sel]
    uvs = []
    if with_uv:
        for k in sel:
            for t in FACES[k][1]:
                uvs.append(tuple(BASE_UV[t]) if t >= 0 else (0, 0))
    mat_idx = None
    if mat_rule:
        mat_idx = [mat_rule(V[FACES[k][0]].mean(axis=0)) for k in sel]
    o = mesh_from(name, verts, faces, uvs if with_uv else None, mats, mat_idx)
    if offset:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.normal_update()
        for v in bm.verts:
            v.co += v.normal * offset
        bm.to_mesh(o.data)
        bm.free()
    # skin weights (global vertex ids)
    o["mh_ids"] = used
    return o, used


def add_weights(o, used):
    gl = {g_: i for i, g_ in enumerate(used)}
    for bone, lst in WEIGHTS.items():
        items = [(gl[i], w) for i, w in lst if i in gl]
        if not items:
            continue
        vg = o.vertex_groups.get(bone) or o.vertex_groups.new(name=bone)
        for i, w in items:
            vg.add([i], w, "REPLACE")


def bind(o, arm):
    md = o.modifiers.new("arm", "ARMATURE")
    md.object = arm
    o.parent = arm


def rigid(o, arm, bone):
    vg = o.vertex_groups.new(name=bone)
    vg.add(list(range(len(o.data.vertices))), 1.0, "REPLACE")
    bind(o, arm)


def transfer_weights(dst, src):
    """Copy skin weights from the body to clothes/hair by nearest surface."""
    bpy.ops.object.select_all(action="DESELECT")
    dt = dst.modifiers.new("dt", "DATA_TRANSFER")
    dt.object = src
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    dt.layers_vgroup_select_src = "ALL"
    dt.layers_vgroup_select_dst = "NAME"
    bpy.context.view_layer.objects.active = dst
    dst.select_set(True)
    bpy.ops.object.datalayout_transfer(modifier="dt")
    bpy.ops.object.modifier_apply(modifier="dt")


def make_armature(name, V):
    joints = SKEL["joints"]
    jpos = {k: Vector(V[idx].mean(axis=0)) for k, idx in joints.items()}
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    eb = {}
    bones = SKEL["bones"]
    order = []
    seen = set()

    def visit(n):
        if n in seen:
            return
        p = bones[n]["parent"]
        if p:
            visit(p)
        seen.add(n)
        order.append(n)

    for n in bones:
        visit(n)
    for n in order:
        b = arm.edit_bones.new(n)
        h = jpos[bones[n]["head"]]
        t = jpos[bones[n]["tail"]]
        if (t - h).length < 1e-4:
            t = h + Vector((0, 0, 0.01))
        b.head, b.tail = h, t
        b.roll = 0
        if bones[n]["parent"]:
            b.parent = eb[bones[n]["parent"]]
        eb[n] = b
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def paint_vcol(o, fn):
    me = o.data
    if not me.color_attributes.get("Col"):
        me.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    ca = me.color_attributes["Col"]
    for p in me.polygons:
        for li, vi in zip(p.loop_indices, p.vertices):
            c = fn(me.vertices[vi].co, me.vertices[vi].normal)
            ca.data[li].color = (*c, 1.0)


def strand_texture(path, base, hi, w=256, h=1024, seed=1):
    rng = np.random.default_rng(seed)
    img = np.zeros((h, w, 4), np.float32)
    x = np.arange(w)
    cols = np.zeros(w)
    for _ in range(140):
        c = rng.uniform(0, w)
        wd = rng.uniform(0.6, 2.5)
        cols += np.exp(-((x - c) ** 2) / (2 * wd * wd)) * rng.uniform(0.2, 1.0)
    cols = cols / cols.max()
    yy = np.linspace(0, 1, h)[:, None]
    wave = 0.5 + 0.5 * np.sin(yy * 9 + x[None, :] * 0.05)
    t = np.clip(cols[None, :] * 0.75 + wave * 0.25, 0, 1)
    b = np.array(base)
    hh = np.array(hi)
    img[:, :, :3] = b[None, None, :] * (1 - t[..., None]) + hh[None, None, :] * t[..., None]
    img[:, :, 3] = 1.0
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    im.pixels = img[::-1].ravel()
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()
    return path


def cylinder_uv(o, center, zmin, zmax):
    me = o.data
    uvl = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        for li, vi in zip(p.loop_indices, p.vertices):
            c = me.vertices[vi].co - center
            u = (math.atan2(c.x, -c.y) / (2 * math.pi)) + 0.5
            v = (c.z + center.z - zmin) / (zmax - zmin)
            uvl.data[li].uv = (u * 3.0, v)


# ═════════════════════════ character assembly ═════════════════════════
def build_character(cfg):
    V = apply_targets(BASE_V, cfg["targets"])
    body_idx = sorted({i for idx, uv, g in FACES if g == "body" for i in idx})
    ys = V[body_idx, 1]
    scale = cfg["height"] / (ys.max() - ys.min())
    zoff = -ys.min() * scale
    W = to_blender(V, scale, zoff)
    blink_delta = None
    if cfg.get("blink"):
        Vb = apply_targets(V, cfg["blink"])
        blink_delta = to_blender(Vb, scale, zoff) - W

    arm = make_armature(cfg["name"] + "Rig", W)

    # ── body with painted skin ──
    skin = material(cfg["name"] + "_skin", rough=0.52, vcol=True, sheen=0.25, spec=0.45)
    hide = cfg.get("hide", lambda c: False)
    body, used = sub_mesh(cfg["name"] + "Body", W, {"body"}, lambda k, i, g: not hide(face_center_mh(k)), [skin])
    add_weights(body, used)
    lm = cfg["landmarks"](W)
    paint_vcol(body, lambda co, n: cfg["skin_color"](co, n, lm))
    if blink_delta is not None:
        body.shape_key_add(name="Basis")
        sk = body.shape_key_add(name="blink")
        for i, gid in enumerate(used):
            sk.data[i].co = Vector(W[gid] + blink_delta[gid])
    bind(body, arm)

    # ── eyes (fitted proxy) ──
    eyes = fit_eyes(W, arm, cfg)

    # ── eyelashes ──
    lash = material(cfg["name"] + "_lash", srgb("#120c0a"), 0.8)
    lashes, used = sub_mesh(cfg["name"] + "Lashes", W, {"helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1", "helper-r-eyelashes-2"},
                            lambda k, i, g: True, [lash], offset=0.0, with_uv=False)
    add_weights(lashes, used)
    bind(lashes, arm)

    parts = [body, lashes] + eyes
    parts += cfg["dress"](W, arm, body)
    return arm, parts, lm


def fit_eyes(W, arm, cfg):
    path = os.path.join(DATA, "eyes/high-poly/high-poly.mhclo")
    lines = open(path).read().splitlines()
    i = lines.index("verts 0") + 1
    refs = []
    xs = ys = zs = None
    for l in lines:
        if l.startswith("x_scale"):
            a, b, d = l.split()[1:]
            xs = (int(a), int(b), float(d))
        if l.startswith("y_scale"):
            a, b, d = l.split()[1:]
            ys = (int(a), int(b), float(d))
        if l.startswith("z_scale"):
            a, b, d = l.split()[1:]
            zs = (int(a), int(b), float(d))
    while i < len(lines) and lines[i].strip() and lines[i][0].isdigit():
        p = lines[i].split()
        refs.append(([int(x) for x in p[:3]], [float(x) for x in p[3:6]], [float(x) for x in p[6:9]]))
        i += 1
    # work in MakeHuman space for offsets, then convert
    V = W  # already blender space; offsets need MH axes → convert the scale factors per axis
    def axis_scale(s, comp):
        a, b, d = s
        return abs(V[a][comp] - V[b][comp]) / d

    # MH x → bl x, MH y → bl z, MH z → -bl y
    sx = axis_scale(xs, 0)
    sy = axis_scale(ys, 2)
    sz = axis_scale(zs, 1)
    verts = []
    for (a, b, c), (wa, wb, wc), (ox, oy, oz) in refs:
        p = V[a] * wa + V[b] * wb + V[c] * wc
        verts.append(p + np.array([ox * sx, -oz * sz, oy * sy]))
    # faces / uvs from obj
    ov, ovt, of = [], [], []
    for l in open(os.path.join(DATA, "eyes/high-poly/high-poly.obj")):
        if l.startswith("vt "):
            ovt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith("f "):
            idx, uv = [], []
            for t in l.split()[1:]:
                q = t.split("/")
                idx.append(int(q[0]) - 1)
                uv.append(int(q[1]) - 1)
            of.append((idx, uv))
    of = [(f, u) for f, u in of if not all(ovt[t][0] > 0.82 and ovt[t][1] < 0.18 for t in u)]
    uvs = [tuple(ovt[t]) for f, u in of for t in u]
    m = material(cfg["name"] + "_eye", rough=0.15, tex=os.path.join(DATA, "eyes/materials/brown_eye.png"), spec=0.8)
    o = mesh_from(cfg["name"] + "Eyes", verts, [f for f, u in of], uvs, [m])
    # each eye follows its own eye bone
    vgL = o.vertex_groups.new(name="eye.L")
    vgR = o.vertex_groups.new(name="eye.R")
    for k, v in enumerate(o.data.vertices):
        (vgL if v.co.x > 0 else vgR).add([k], 1.0, "REPLACE")
    bind(o, arm)
    return [o]


# ───────────── clothing helpers ─────────────
def face_center_mh(k):
    return BASE_V[FACES[k][0]].mean(axis=0)


def scalp(c, back=6.65, side=7.05, front=7.72):
    """Is this (MakeHuman-space) face centre on the scalp?"""
    if abs(c[0]) > 0.68 and c[1] < 7.62 and -0.4 < c[2] < 0.5:
        return False  # ears
    if c[2] > 0.55:
        return c[1] > front + 0.08 * max(0.0, abs(c[0]) - 0.3)
    if abs(c[0]) > 0.5 and c[2] > -0.3:
        return c[1] > side
    return c[1] > back + 0.4 * max(0.0, c[2] + 0.3)


def make_hair(cfg, W, arm, body, cut_fn, color, hi, lift=0.0, thickness=0.012, extra=None, group="body", offset=0.004):
    tex = strand_texture(os.path.join(OUT, cfg["name"].lower() + "_hair.png"), color, hi, seed=len(cfg["name"]))
    m = material(cfg["name"] + "_hair", rough=0.45, tex=tex, sheen=0.4, spec=0.6)
    hair, used = sub_mesh(cfg["name"] + "Hair" + group, W, {group}, lambda k, i, g: cut_fn(face_center_mh(k)), [m], offset=offset, with_uv=False)
    if extra:
        extra(hair)
    sol = hair.modifiers.new("sol", "SOLIDIFY")
    sol.thickness = thickness
    sol.offset = 1
    bpy.context.view_layer.objects.active = hair
    bpy.ops.object.modifier_apply(modifier="sol")
    sub = hair.modifiers.new("sub", "SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier="sub")
    for p in hair.data.polygons:
        p.use_smooth = True
    hc = Vector(W[SKEL["joints"]["head____head"]].mean(axis=0))
    zs = [v.co.z for v in hair.data.vertices]
    cylinder_uv(hair, Vector((hc.x, hc.y, 0)), min(zs), max(zs))
    rigid(hair, arm, "head")
    return hair


def cloth(cfg, name, W, arm, body, groups, keep, color, rough=0.85, offset=0.006, thick=0.003, sheen=0.3, pattern=None):
    m = material(cfg["name"] + "_" + name, color, rough, sheen=sheen)
    o, used = sub_mesh(cfg["name"] + name, W, groups, keep, [m], offset=offset, with_uv=False)
    # MakeHuman ships skin weights for its clothing helpers too: use them directly,
    # so garments bend exactly like the body underneath (no tearing when kneeling)
    add_weights(o, used)
    if pattern:
        pattern(o)
    # soften the cut edges of the garment
    sub = o.modifiers.new("sub", "SUBSURF")
    sub.levels = 1
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="sub")
    bm = bmesh.new()
    bm.from_mesh(o.data)
    edge_v = [v for v in bm.verts if v.is_boundary]
    for _ in range(14):
        bmesh.ops.smooth_vert(bm, verts=edge_v, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data)
    bm.free()
    sol = o.modifiers.new("sol", "SOLIDIFY")
    sol.thickness = thick
    sol.offset = -1
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="sol")
    for p in o.data.polygons:
        p.use_smooth = True
    bind(o, arm)
    return o


# ═════════════════════════ the two people ═════════════════════════
def landmarks(W):
    J = SKEL["joints"]
    eL = Vector(W[J["eye.L____head"]].mean(axis=0))
    eR = Vector(W[J["eye.R____head"]].mean(axis=0))
    head = Vector(W[J["head____head"]].mean(axis=0))
    # mouth from the teeth helpers
    teeth = sorted({i for idx, uv, g in FACES if g in ("helper-upper-teeth", "helper-lower-teeth") for i in idx})
    mouth = Vector(W[teeth].mean(axis=0))
    front = min(W[teeth][:, 1])
    return {"eL": eL, "eR": eR, "head": head, "mouth": mouth, "front": front}


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def face_paint(base, lips, brow, blush, brow_thick=1.0):
    base = np.array(base)
    lips = np.array(lips)
    brow = np.array(brow)
    blush = np.array(blush)

    def fn(co, n, lm):
        c = base.copy()
        if co.z > lm["mouth"].z - 0.25 and n.y < 0.2:
            # lips: ellipse around the mouth on the front of the face
            d = co - lm["mouth"]
            e = (d.x / 0.026) ** 2 + ((d.z + 0.002) / 0.011) ** 2
            if co.y < lm["front"] - 0.004 and e < 1.6:
                k = 1 - smoothstep(0.55, 1.6, e)
                c = c * (1 - k) + lips * k
            # eyebrows: an arch above each eye
            for eye in (lm["eL"], lm["eR"]):
                dx = co.x - eye.x
                side = 1 if eye.x > 0 else -1
                arch = 0.021 + 0.006 * math.cos(min(1.5, abs(dx + side * 0.004) / 0.02)) - 0.004 * (dx * side > 0.012)
                dz = co.z - (eye.z + arch)
                ds = dx * side  # distance outward from the eye centre
                if -0.013 < ds < 0.026 and abs(dz) < 0.0045 * brow_thick and n.y < -0.2:
                    k = smoothstep(-0.013, -0.006, ds) * (1 - smoothstep(0.018, 0.026, ds)) * (1 - smoothstep(0.0022 * brow_thick, 0.0045 * brow_thick, abs(dz)))
                    c = c * (1 - 0.9 * k) + brow * 0.9 * k
                # soft cheek warmth
                dch = math.hypot(co.x - eye.x * 1.15, co.z - (eye.z - 0.035))
                if dch < 0.03 and n.y < -0.3:
                    k = (1 - smoothstep(0.0, 0.03, dch)) * 0.25
                    c = c * (1 - k) + blush * k
        return tuple(float(x) for x in c)

    return fn


def blob(o):
    """Smooth a foot-shaped shell into a shoe (no toes)."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for _ in range(25):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * 0.004
    bm.to_mesh(o.data)
    bm.free()


def soften_crotch(o):
    """Flatten the front of the trousers so they hang like denim, not tights."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    band = [v.co.y for v in bm.verts if abs(v.co.x) < 0.1 and 0.93 < v.co.z < 0.98]
    if band:
        plane = min(band) + 0.006
        for v in bm.verts:
            if abs(v.co.x) < 0.13 and 0.66 < v.co.z < 0.95 and v.co.y < plane:
                v.co.y = plane + (v.co.y - plane) * 0.15
    vs = [v for v in bm.verts if abs(v.co.x) < 0.14 and 0.64 < v.co.z < 0.97]
    for _ in range(10):
        bmesh.ops.smooth_vert(bm, verts=vs, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data)
    bm.free()


def sneakers(cfg, W, arm, upper, sole_col, scale=1.0):
    """Simple rounded shoes, each riding rigidly on its foot bone."""
    mu = material(cfg["name"] + "_shoe", upper, 0.55)
    ms = material(cfg["name"] + "_sole", sole_col, 0.7)
    out = []
    for side in ("L", "R"):
        b = arm.data.bones[f"foot.{side}"]
        h = arm.matrix_world @ b.head_local
        t = arm.matrix_world @ b.tail_local
        d = (t - h)
        fwd = Vector((d.x, d.y, 0)).normalized()
        L = 0.27 * scale
        center = Vector((h.x, h.y, 0.045)) + fwd * (L * 0.28)
        ang = math.atan2(fwd.x, -fwd.y)
        for nm, m, zc, sz, sx in (("Shoe", mu, 0.048, 0.052, 1.0), ("Sole", ms, 0.014, 0.018, 1.04)):
            me = bpy.data.meshes.new(cfg["name"] + nm + side)
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=14, radius=1)
            for v in bm.verts:
                x, y, z = v.co
                # toe a little higher and rounder, heel narrower
                v.co = Vector((x * 0.05 * sx * scale * (1 - 0.15 * max(0, y)), y * L / 2 * sx, z * sz + (0.008 if y < 0 else 0) * max(0, z)))
            bm.to_mesh(me)
            bm.free()
            o = bpy.data.objects.new(cfg["name"] + nm + side, me)
            bpy.context.scene.collection.objects.link(o)
            o.data.materials.append(m)
            o.rotation_euler = (0, 0, ang)
            o.location = (center.x, center.y, zc)
            for p_ in o.data.polygons:
                p_.use_smooth = True
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            rigid(o, arm, f"foot.{side}")
            out.append(o)
    return out


def dress_boy(W, arm, body):
    cfg = BOY
    parts = []
    mh = lambda k: face_center_mh(k)
    # black T-shirt: torso + short sleeves, from the tights helper
    def tee(k, i, g):
        c = mh(k)
        if c[1] < 0.15 or c[1] > 6.4 or (c[1] > 5.75 and abs(c[0]) < 1.2) or (c[1] > 5.35 and abs(c[0]) < 0.55 and c[2] > 0.0):
            return False
        if abs(c[0]) > 1.95:  # short sleeve, a little above the elbow
            return abs(c[0]) < 2.6
        return True
    parts.append(cloth(cfg, "Tee", W, arm, body, {"helper-tights"}, tee, srgb("#1b1a1d"), 0.9, offset=0.007))
    # black pants
    def pants(k, i, g):
        c = mh(k)
        return c[1] < 0.6 and c[1] > -7.55 and (c[1] < -1.2 or abs(c[0]) < 1.9)
    parts.append(cloth(cfg, "Pants", W, arm, body, {"helper-tights"}, pants, srgb("#141418"), 0.88, offset=0.006, pattern=soften_crotch))
    # white sneakers from the feet
    def shoe(k, i, g):
        return mh(k)[1] < -7.18
    parts += sneakers(cfg, W, arm, srgb("#e6e2da"), srgb("#2a2a2c"))
    # hair: short at the back and sides, with volume swept up and to one side at the front
    def cut(c):
        return scalp(c, back=6.75, side=7.1, front=7.78)
    def sculpt(o):
        hc = Vector(W[SKEL["joints"]["head____head"]].mean(axis=0))
        top = max(v.co.z for v in o.data.vertices)
        for v in o.data.vertices:
            rel = v.co - hc
            up = smoothstep(top - 0.12, top, v.co.z)
            front = smoothstep(0.0, 0.06, -rel.y)
            v.co.z += 0.022 * up * (0.5 + front)
            v.co.y -= 0.012 * up * front
            v.co.x -= 0.014 * up * (0.3 + front)
            n = rel.normalized()
            v.co += n * 0.008 * up
    parts.append(make_hair(cfg, W, arm, body, cut, srgb("#15100d"), srgb("#3b2a20"), thickness=0.01, extra=sculpt, offset=0.006))
    return parts


def long_hair(cfg, W, arm, body):
    J = SKEL["joints"]
    hc = Vector(W[J["head____head"]].mean(axis=0))
    top = max(W[sorted({i for idx, uv, g in FACES if g == "body" for i in idx})][:, 2])
    tex = os.path.join(OUT, "girl_hair.png")
    m = bpy.data.materials.get("Girl_hair")
    # back sheet: half a flattened tube from the crown to below the shoulder blades
    prof = [(0.088, top - 0.06), (0.098, top - 0.11), (0.1, top - 0.17), (0.11, top - 0.23), (0.135, top - 0.3),
            (0.148, top - 0.39), (0.145, top - 0.47), (0.13, top - 0.53)]
    steps = 36
    me = bpy.data.meshes.new("GirlLongHair")
    bm = bmesh.new()
    rows = []
    for r, z in prof:
        row = []
        for i in range(steps + 1):
            a = math.pi * (0.04 + 0.92 * i / steps)  # round the back of the head only
            row.append(bm.verts.new((hc.x + math.cos(a) * r * 1.05, hc.y + math.sin(a) * r * 0.62 + 0.012, z)))
        rows.append(row)
    for j in range(len(rows) - 1):
        for i in range(steps):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    # wavy, uneven ends
    for i, v in enumerate(rows[-1]):
        v.co.z += 0.03 * math.sin(i * 1.7) + 0.02 * math.sin(i * 0.6)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    back = bpy.data.objects.new("GirlLongHair", me)
    bpy.context.scene.collection.objects.link(back)
    back.data.materials.append(m)
    # two locks falling over the shoulders in front
    locks = []
    for sx in (1, -1):
        pts = [Vector((hc.x + sx * 0.085, hc.y - 0.02, top - 0.1)), Vector((hc.x + sx * 0.1, hc.y - 0.035, top - 0.2)),
               Vector((hc.x + sx * 0.12, hc.y - 0.06, top - 0.3)), Vector((hc.x + sx * 0.13, hc.y - 0.085, top - 0.42)),
               Vector((hc.x + sx * 0.125, hc.y - 0.095, top - 0.5))]
        me2 = bpy.data.meshes.new(f"GirlLock{sx}")
        bm = bmesh.new()
        prev = None
        for k, pnt in enumerate(pts):
            w = 0.035 * (1 - 0.35 * k / (len(pts) - 1))
            a = bm.verts.new(pnt + Vector((-w, 0.012, 0)))
            b = bm.verts.new(pnt + Vector((w, 0.012, 0)))
            if prev:
                bm.faces.new((prev[0], prev[1], b, a))
            prev = (a, b)
        bm.to_mesh(me2)
        bm.free()
        lo = bpy.data.objects.new(f"GirlLock{sx}", me2)
        bpy.context.scene.collection.objects.link(lo)
        lo.data.materials.append(m)
        locks.append(lo)
    out = []
    for o in [back] + locks:
        sol = o.modifiers.new("sol", "SOLIDIFY")
        sol.thickness = 0.018
        sub = o.modifiers.new("sub", "SUBSURF")
        sub.levels = 2
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="sol")
        bpy.ops.object.modifier_apply(modifier="sub")
        for p_ in o.data.polygons:
            p_.use_smooth = True
        zs = [v.co.z for v in o.data.vertices]
        cylinder_uv(o, Vector((hc.x, hc.y, 0)), min(zs), max(zs))
        transfer_weights(o, body)
        bind(o, arm)
        out.append(o)
    return out


def dress_girl(W, arm, body):
    cfg = GIRL
    parts = []
    mh = lambda k: face_center_mh(k)
    # pink kameez top with long sleeves
    def top(k, i, g):
        c = mh(k)
        if c[1] < -0.3 or c[1] > 6.4 or (c[1] > 5.75 and abs(c[0]) < 1.2) or (c[1] > 5.3 and abs(c[0]) < 0.6 and c[2] > 0.0):
            return False
        if abs(c[0]) > 1.85:
            return abs(c[0]) < 4.0
        return True
    parts.append(cloth(cfg, "Kameez", W, arm, body, {"helper-tights"}, top, srgb("#c56877"), 0.8, offset=0.007))
    # kameez skirt falling to just below the knee
    def skirt(k, i, g):
        return mh(k)[1] > -4.1
    def flare(o):
        for v in o.data.vertices:
            k = smoothstep(0.85, 0.3, v.co.z)
            v.co.x *= 1 + 0.12 * k
            v.co.y *= 1 + 0.08 * k
    parts.append(cloth(cfg, "KameezSkirt", W, arm, body, {"helper-skirt"}, skirt, srgb("#c56877"), 0.8, offset=0.01, pattern=flare))
    # dark salwar
    def pants(k, i, g):
        c = mh(k)
        return c[1] < -1.0 and c[1] > -7.55 and (c[1] < -1.6 or abs(c[0]) < 1.9)
    parts.append(cloth(cfg, "Salwar", W, arm, body, {"helper-tights"}, pants, srgb("#1a1618"), 0.9, offset=0.004))
    def shoe(k, i, g):
        return mh(k)[1] < -7.18
    parts += sneakers(cfg, W, arm, srgb("#2b2326"), srgb("#1a1416"), scale=0.88)
    # long open hair (the MakeHuman hair helper reaches the upper back)
    def cut(c):
        return scalp(c, back=6.6, side=6.95, front=7.7)
    parts.append(make_hair(cfg, W, arm, body, cut, srgb("#17100e"), srgb("#4a3226"), thickness=0.012, offset=0.005))
    parts += long_hair(cfg, W, arm, body)
    return parts


TWIST = float(os.environ.get("TWIST", "1.3"))

RACE_MIX = [("asian", 0.5), ("caucasian", 0.33), ("african", 0.17)]

BOY = {
    "name": "Boy",
    "height": 1.73,
    "targets": [
        ("macrodetails/universal-male-young-averagemuscle-averageweight.target", 0.6),
        ("macrodetails/universal-male-young-averagemuscle-minweight.target", 0.4),
    ] + [(f"macrodetails/{r}-male-young.target", w) for r, w in RACE_MIX] + [
        ("expression/units/asian/mouth-corner-puller.target", 0.35),
        ("chin/chin-width-decr.target", 0.3),
        ("cheek/l-cheek-volume-decr.target", 0.3),
        ("cheek/r-cheek-volume-decr.target", 0.3),
    ],
    "blink": [("expression/units/asian/eye-left-closure.target", 1.0), ("expression/units/asian/eye-right-closure.target", 1.0)],
    # body skin hidden under the clothes (prevents it poking through)
    "hide": lambda c: (abs(c[0]) < 2.35 and 0.9 < c[1] < 5.2) or (c[1] < 0.3 and abs(c[0]) < 2.9 and c[1] > -9),
    "landmarks": landmarks,
    "skin_color": face_paint(srgb("#c8916d"), srgb("#a26a5e"), srgb("#1a120e"), srgb("#c07a68"), 1.15),
    "dress": lambda W, arm, body: dress_boy(W, arm, body),
}
GIRL = {
    "name": "Girl",
    "height": 1.57,
    "targets": [
        ("macrodetails/universal-female-young-averagemuscle-averageweight.target", 0.75),
        ("macrodetails/universal-female-young-averagemuscle-minweight.target", 0.25),
    ] + [(f"macrodetails/{r}-female-young.target", w) for r, w in [("asian", 0.45), ("caucasian", 0.45), ("african", 0.1)]] + [
        ("expression/units/asian/mouth-corner-puller.target", 0.3),
        ("cheek/l-cheek-volume-incr.target", 0.25),
        ("cheek/r-cheek-volume-incr.target", 0.25),
    ],
    "blink": [("expression/units/asian/eye-left-closure.target", 1.0), ("expression/units/asian/eye-right-closure.target", 1.0)],
    "hide": lambda c: (abs(c[0]) < 3.7 and 0.0 < c[1] < 5.2) or (c[1] < -0.2 and abs(c[0]) < 2.9 and c[1] > -9),
    "landmarks": landmarks,
    "skin_color": face_paint(srgb("#ebc1a4"), srgb("#c86a70"), srgb("#2a1b15"), srgb("#e59a8e"), 0.85),
    "dress": lambda W, arm, body: dress_girl(W, arm, body),
}


# ═════════════════════════ posing & animation ═════════════════════════
POSE_KEYS = ["hips_y", "hips_z", "thL", "knL", "thR", "knR", "torso", "spine2", "head", "headYaw", "headRoll",
             "lShX", "lShY", "lShZ", "lEl", "lElY", "rShX", "rShY", "rShZ", "rEl", "rElY", "hipsYaw", "curl", "lTwist", "rTwist"]


def P(**kw):
    d = {k: 0.0 for k in POSE_KEYS}
    d.update(kw)
    return d


def mix(a, b, t):
    return {k: a[k] + (b[k] - a[k]) * t for k in POSE_KEYS}


def pose_delta(pb, e):
    R = pb.bone.matrix_local.to_3x3()
    q = Euler(e, "XYZ").to_quaternion()
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = (R.inverted() @ q.to_matrix() @ R).to_quaternion()


def loc_delta(pb, v):
    R = pb.bone.matrix_local.to_3x3()
    pb.location = R.inverted() @ Vector(v)


ARM_REST = {}


def apply_pose(arm, p):
    pb = arm.pose.bones
    loc_delta(pb["root"], (0, p["hips_y"], p["hips_z"]))
    pose_delta(pb["root"], (0, 0, p["hipsYaw"]))
    t = p["torso"]
    for b, k in (("spine05", 0.15), ("spine04", 0.2), ("spine03", 0.25), ("spine02", 0.2), ("spine01", 0.2)):
        pose_delta(pb[b], (t * k + (p["spine2"] if b == "spine02" else 0), 0, 0))
    for b, k in (("neck01", 0.15), ("neck02", 0.15), ("neck03", 0.15), ("head", 0.55)):
        pose_delta(pb[b], (p["head"] * k, p["headRoll"] * k, p["headYaw"] * k))
    for s in ("L", "R"):
        th, kn = p["th" + s], p["kn" + s]
        pose_delta(pb[f"upperleg01.{s}"], (th, 0, 0))
        pose_delta(pb[f"lowerleg01.{s}"], (kn, 0, 0))
        pose_delta(pb[f"foot.{s}"], (-(th + kn) * (0.35 if kn > 1.2 and th > -0.3 else 1.0), 0, 0))
    pose_delta(pb["upperarm01.L"], (p["lShX"], p["lShY"], p["lShZ"]))
    pose_delta(pb["lowerarm01.L"], (p["lEl"], p["lElY"], 0))
    pose_delta(pb["upperarm01.R"], (p["rShX"], p["rShY"], p["rShZ"]))
    pose_delta(pb["lowerarm01.R"], (p["rEl"], p["rElY"], 0))
    # forearm twist (turns the palm) — around the bone's own axis
    for s_, k in (("L", "lTwist"), ("R", "rTwist")):
        b = pb[f"lowerarm02.{s_}"]
        b.rotation_mode = "QUATERNION"
        b.rotation_quaternion = Quaternion((0, 1, 0), p[k])
    # relaxed, slightly curled fingers
    for s in ("L", "R"):
        for f in range(1, 6):
            for j in range(1, 4):
                n = f"finger{f}-{j}.{s}"
                if n in pb:
                    c = (0.18 + p["curl"]) * (0.6 if f == 1 else 1.0)
                    pose_delta(pb[n], (c, 0, 0) if f != 1 else (0, 0, c * (1 if s == "L" else -1)))


def key_all(arm, frame):
    for pb in arm.pose.bones:
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        if pb.name == "root":
            pb.keyframe_insert("location", frame=frame)


def new_action(arm, name):
    arm.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    return act


def bake_clip(arm, name, length_s, pose_fn, step=3):
    act = new_action(arm, name)
    n = int(length_s * FPS)
    for f in list(range(0, n, step)) + [n]:
        apply_pose(arm, pose_fn(f / FPS))
        key_all(arm, f + 1)
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 1, act)
    arm.animation_data.action = None


def bone_world(arm, name, tail=False):
    bpy.context.view_layer.update()
    pb = arm.pose.bones[name]
    return arm.matrix_world @ (pb.tail if tail else pb.head)


def hand_tip(arm, side):
    return bone_world(arm, f"finger3-3.{side}", tail=True) if f"finger3-3.{side}" in arm.pose.bones else bone_world(arm, f"wrist.{side}", True)


def solve_arm(arm, base, side, target):
    pre = "l" if side == "L" else "r"
    sgn = 1 if side == "L" else -1
    tgt = Vector(target)
    best = (9e9, None)
    for sx, sy, el, ely in itertools.product(
        [x * 0.15 - 1.8 for x in range(14)], [sgn * (x * 0.12 - 0.3) for x in range(12)],
        [x * 0.15 - 1.95 for x in range(14)], [sgn * (x * 0.15 - 0.9) for x in range(9)],
    ):
        p = {**base, pre + "ShX": sx, pre + "ShY": sy, pre + "El": el, pre + "ElY": ely}
        apply_pose(arm, p)
        h = bone_world(arm, f"wrist.{side}")
        err = (h - tgt).length + 0.02 * abs(ely) + 0.01 * abs(sy)
        if err < best[0]:
            best = (err, p)
    print("solve_arm", side, round(best[0], 3))
    return best[1]


def arms_down(arm, base):
    """Find the shoulder rotation that brings arms naturally to the sides."""
    p = dict(base)
    for side in ("L", "R"):
        pre = "l" if side == "L" else "r"
        sgn = 1 if side == "L" else -1
        sh = bone_world(arm, f"upperarm01.{side}")
        best = (9e9, 0)
        for y in [x * 0.05 for x in range(30)]:
            p[pre + "ShY"] = sgn * y
            apply_pose(arm, p)
            w = bone_world(arm, f"wrist.{side}")
            err = abs((w.x - sh.x) * sgn - 0.06)
            if err < best[0]:
                best = (err, y)
        p[pre + "ShY"] = sgn * best[1]
        p[pre + "El"] = -0.15
    return p


def ground_kneel(arm, base):
    """Place the hips so the back knee rests on the ground, then plant the front foot."""
    p = dict(base)
    best = (9e9, 0)
    for hz in [-x * 0.01 for x in range(70)]:
        p["hips_z"] = hz
        apply_pose(arm, p)
        kz = bone_world(arm, "lowerleg01.L").z
        if abs(kz - 0.06) < best[0]:
            best = (abs(kz - 0.06), hz)
    p["hips_z"] = best[1]
    ankle_rest = bone_world_rest(arm, "foot.R").z
    best = (9e9, None)
    for th, kn in itertools.product([-x * 0.05 for x in range(10, 36)], [x * 0.05 for x in range(20, 54)]):
        q = {**p, "thR": th, "knR": kn}
        apply_pose(arm, q)
        a = bone_world(arm, "foot.R")
        err = abs(a.z - ankle_rest) + 0.2 * abs(a.y + 0.25)
        if err < best[0]:
            best = (err, q)
    print("kneel", round(best[0], 3))
    return best[1]


def bone_world_rest(arm, name):
    return arm.matrix_world @ arm.data.bones[name].head_local


def animate_boy(arm):
    stand = arms_down(arm, P(torso=0.05, head=0.35))
    kneel = ground_kneel(arm, {**stand, "thL": 0.1, "knL": 1.5, "torso": 1.05, "spine2": 0.12, "head": 0.25})
    # reach for the flower in front of the front foot
    best = (9e9, None)
    for sx, sy, el in itertools.product([x * 0.1 - 2.0 for x in range(20)], [-(x * 0.1 - 0.3) for x in range(10)], [x * 0.1 - 0.8 for x in range(9)]):
        q = {**kneel, "rShX": sx, "rShY": sy, "rEl": el}
        apply_pose(arm, q)
        h = hand_tip(arm, "R")
        err = abs(h.z - 0.02) + 0.3 * max(0.0, (Vector((h.x, h.y)) - Vector((-0.12, -0.32))).length - 0.18)
        if err < best[0]:
            best = (err, q)
    reach = {**best[1], "curl": 0.15}
    print("reach", round(best[0], 3))
    hold = solve_arm(arm, {**stand, "torso": 0.12, "head": 0.6}, "R", (-0.05, -0.22, 1.18))
    hold = solve_arm(arm, hold, "L", (0.06, -0.2, 1.06))
    hold["curl"] = 0.35
    look = solve_arm(arm, {**stand, "torso": 0.02, "head": 0.05, "headYaw": 0.15}, "R", (-0.04, -0.2, 1.08))
    look = solve_arm(arm, look, "L", (0.04, -0.2, 1.06))
    look["curl"] = 0.35

    def smooth(t):
        t = max(0, min(1, t))
        return t * t * (3 - 2 * t)

    def idle(t):
        b = math.sin(t / 4 * 2 * math.pi)
        return {**stand, "spine2": b * 0.012, "head": stand["head"] + math.sin(t / 4 * 4 * math.pi) * 0.03, "headYaw": b * 0.05}

    def pick(t):
        if t < 1.5:
            return {**stand, "head": stand["head"] + math.sin(t * 2) * 0.04}
        if t < 3.3:
            return mix(stand, reach, smooth((t - 1.5) / 1.8))
        if t < 4.3:
            dip = math.sin(min(1, (t - 3.3) / 1.0) * math.pi) * 0.06
            return {**reach, "rShX": reach["rShX"] - dip * 0.5, "rEl": reach["rEl"] + dip, "curl": 0.15 + 0.5 * smooth((t - 3.6) / 0.3)}
        if t < 6.1:
            return mix({**reach, "curl": 0.65}, hold, smooth((t - 4.3) / 1.8))
        return mix(hold, stand, smooth((t - 6.1) / 0.9))

    def look_fn(t):
        b = math.sin(t / 4 * 2 * math.pi)
        return {**look, "spine2": b * 0.01, "headRoll": 0.05 + b * 0.02}

    bake_clip(arm, "Idle", 4, idle)
    bake_clip(arm, "PickFlower", 7, pick)
    bake_clip(arm, "HoldLook", 4, look_fn)
    return stand, reach


def animate_girl(arm):
    stand = arms_down(arm, P(torso=0.03, head=0.12, headRoll=-0.1))
    w = {**stand, "lShX": -0.12, "rShX": -0.12, "lEl": -0.35, "rEl": -0.35, "curl": 0.38}
    r = solve_arm(arm, {**w, "head": 0.05, "headRoll": -0.05}, "R", (-0.12, -0.3, 0.98))
    r["rTwist"] = TWIST
    r["curl"] = 0.05

    def smooth(t):
        t = max(0, min(1, t))
        return t * t * (3 - 2 * t)

    def watch(t):
        b = math.sin(t / 5 * 2 * math.pi)
        return {**w, "spine2": b * 0.012, "hipsYaw": b * 0.02, "headRoll": w["headRoll"] + math.sin(t / 5 * 4 * math.pi) * 0.02}

    def reach(t):
        k = smooth(t / 1.4) * (1 - smooth((t - 3.0) / 1.4))
        return mix(w, r, k)

    bake_clip(arm, "Watch", 5, watch)
    bake_clip(arm, "Reach", 4.4, reach)
    return w


# ═════════════════════════ export & preview ═════════════════════════
def export(arm, path):
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for ch in arm.children:
        ch.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_animations=True,
        export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_skins=True,
        export_morph=True, export_morph_normal=False, export_yup=True, export_image_format="JPEG",
        export_jpeg_quality=85, export_def_bones=True,
    )
    print("exported", path, os.path.getsize(path))


def preview(arm, path, pose, cam, res=(700, 900)):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_WORKBENCH"
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "VERTEX"
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.world = bpy.data.worlds.new("w")
    camd = bpy.data.cameras.new("cam")
    camd.lens = 50
    co = bpy.data.objects.new("cam", camd)
    sc.collection.objects.link(co)
    co.location = cam[0]
    co.rotation_euler = (Vector(cam[1]) - Vector(cam[0])).to_track_quat("-Z", "Y").to_euler()
    sc.camera = co
    if arm.animation_data:
        arm.animation_data.action = None
        for tr in arm.animation_data.nla_tracks:
            tr.mute = True
    apply_pose(arm, pose)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False


def build(cfg, animate, outname):
    reset()
    arm, parts, lm = build_character(cfg)
    poses = animate(arm)
    export(arm, os.path.join(OUT, outname))
    if PREVIEW:
        p0 = poses[0] if isinstance(poses, tuple) else poses
        h = cfg["height"]
        preview(arm, os.path.join(OUT, outname.replace(".glb", "_front.png")), p0, ((0.4, -3.6, h * 0.6), (0, 0, h * 0.55)))
        preview(arm, os.path.join(OUT, outname.replace(".glb", "_face.png")), p0, ((0.12, -0.75, h * 0.93), (0, 0, h * 0.925)))
        if isinstance(poses, tuple):
            preview(arm, os.path.join(OUT, outname.replace(".glb", "_kneel.png")), poses[1], ((-2.4, -2.2, 0.9), (0, 0, 0.5)))


if __name__ == "__main__":
    if WHICH in ("both", "boy"):
        build(BOY, animate_boy, "boy.glb")
    if WHICH in ("both", "girl"):
        build(GIRL, animate_girl, "girl.glb")
