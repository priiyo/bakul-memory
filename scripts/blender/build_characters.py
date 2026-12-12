"""
Builds the two stylised 3D characters (boy + girl) in Blender, rigs them,
animates clips and exports GLB files for the website.

  python3 build.py <outdir> [preview]
"""
import sys, math, os
import bpy, bmesh
from mathutils import Vector, Euler, Quaternion, Matrix

OUT = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/chars/out"
PREVIEW = len(sys.argv) > 2 and sys.argv[2] == "preview"
os.makedirs(OUT, exist_ok=True)
FPS = 30


# ───────────────────────── helpers ─────────────────────────
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS


def mat(name, rgb, rough=0.6, sheen=0.0, emit=None):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    if sheen and "Sheen Weight" in b.inputs:
        b.inputs["Sheen Weight"].default_value = sheen
    if emit:
        b.inputs["Emission Color"].default_value = (*emit[0], 1)
        b.inputs["Emission Strength"].default_value = emit[1]
    m.diffuse_color = (*rgb, 1)
    return m


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def new_obj(name, me):
    return link(bpy.data.objects.new(name, me))


def sphere(name, r, loc, scale=(1, 1, 1), m=None, seg=32, rings=16, rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location = loc
    o.scale = scale
    o.rotation_euler = rot
    if m:
        o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def capsule(name, a, b, r, m, seg=16):
    """A smooth capsule between points a and b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=10, radius=r)
    for v in bm.verts:
        if v.co.z > 0:
            v.co.z += d.length / 2
        else:
            v.co.z -= d.length / 2
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location = (a + b) / 2
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def apply_all(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for md in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)


def subsurf(o, lv=2):
    md = o.modifiers.new("sub", "SUBSURF")
    md.levels = lv
    md.render_levels = lv


def lathe(name, profile, m, steps=40, loc=(0, 0, 0), scale=(1, 1, 1)):
    """profile: list of (radius, z) — revolved around Z."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rows = []
    for r, z in profile:
        row = []
        for i in range(steps):
            a = 2 * math.pi * i / steps
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rows.append(row)
    for j in range(len(rows) - 1):
        for i in range(steps):
            bm.faces.new((rows[j][i], rows[j][(i + 1) % steps], rows[j + 1][(i + 1) % steps], rows[j + 1][i]))
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location = loc
    o.scale = scale
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


# ───────────────────────── skeleton / body ─────────────────────────
def skin_body(name, joints, edges, radii, root):
    me = bpy.data.meshes.new(name)
    keys = list(joints.keys())
    me.from_pydata([joints[k] for k in keys], [(keys.index(a), keys.index(b)) for a, b in edges], [])
    o = new_obj(name, me)
    sk = o.modifiers.new("skin", "SKIN")
    sk.use_smooth_shade = True
    for i, k in enumerate(keys):
        sv = o.data.skin_vertices[0].data[i]
        r = radii[k]
        sv.radius = r if isinstance(r, tuple) else (r, r)
        sv.use_root = k == root
    subsurf(o, 2)
    apply_all(o)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def make_armature(name, bones):
    """bones: list of (name, head, tail, parent)"""
    arm = bpy.data.armatures.new(name)
    ob = new_obj(name, arm)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    eb = {}
    for bn, h, t, p in bones:
        b = arm.edit_bones.new(bn)
        b.head = h
        b.tail = t
        b.roll = 0
        if p:
            b.parent = eb[p]
            b.use_connect = (Vector(eb[p].tail) - Vector(h)).length < 1e-4
        eb[bn] = b
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def bind_auto(mesh, arm):
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")


def bind_rigid(mesh, arm, bone):
    apply_all(mesh)
    vg = mesh.vertex_groups.new(name=bone)
    vg.add(list(range(len(mesh.data.vertices))), 1.0, "REPLACE")
    md = mesh.modifiers.new("arm", "ARMATURE")
    md.object = arm
    mesh.parent = arm


def assign_materials(o, rule):
    """rule(center: Vector) -> material index"""
    for p in o.data.polygons:
        p.material_index = rule(p.center)


# ───────────────────────── face parts ─────────────────────────
def build_face(prefix, hc, r, skin, eye_scale=1.0, lips="#8a3b3b", brow="#120c0a", girl=False):
    """Returns (rigid parts for head bone, eye parts L, eye parts R)."""
    parts = []
    white = mat("eyewhite", srgb("#f4efe8"), 0.3)
    iris = mat(prefix + "iris", srgb("#2a160c"), 0.25)
    shine = mat("shine", (1, 1, 1), 0.1, emit=((1, 1, 1), 2.0))
    lipm = mat(prefix + "lips", srgb(lips), 0.5)
    browm = mat(prefix + "brow", srgb(brow), 0.8)
    hx, hy, hz = hc
    eyes = {"L": [], "R": []}
    for side, sx in (("L", 1), ("R", -1)):
        ex, ey, ez = hx + sx * 0.040 * r / 0.115, hy - 0.086 * r / 0.115, hz + 0.008
        er = 0.0205 * eye_scale * r / 0.115
        w = sphere(f"{prefix}eye{side}", er, (ex, ey, ez), (1.0, 0.75, 0.92), white, 24, 12)
        i = sphere(f"{prefix}iris{side}", er * 0.62, (ex, ey - er * 0.55, ez - er * 0.05), (1, 0.55, 1), iris, 20, 10)
        s = sphere(f"{prefix}shine{side}", er * 0.18, (ex + sx * 0.004 - 0.003, ey - er * 0.9, ez + er * 0.35), (1, 0.6, 1), shine, 10, 6)
        eyes[side] = [w, i, s]
        # brows
        b0 = (ex - sx * 0.018, ey + 0.004, ez + 0.03)
        b1 = (ex + sx * 0.02, ey + 0.012, ez + (0.028 if girl else 0.024))
        parts.append(capsule(f"{prefix}brow{side}", b0, b1, 0.0055 if not girl else 0.0042, browm, 10))
    # nose
    parts.append(sphere(prefix + "nose", 0.016 * r / 0.115, (hx, hy - 0.112 * r / 0.115, hz - 0.022), (0.85, 0.9, 1.1), skin, 16, 10))
    # smile: a gentle curved arc
    me = bpy.data.meshes.new(prefix + "mouth")
    bm = bmesh.new()
    pts = []
    n = 12
    for k in range(n + 1):
        u = k / n - 0.5
        pts.append(Vector((hx + u * 0.042, hy - 0.1 * r / 0.115 + abs(u) * 0.012, hz - 0.058 + (u * u) * 0.05)))
    bm.free()
    for k in range(n):
        parts.append(capsule(f"{prefix}mouth{k}", pts[k], pts[k + 1], 0.0035, lipm, 8))
    # ears
    for sx in (1, -1):
        parts.append(sphere(f"{prefix}ear{sx}", 0.026, (hx + sx * 0.098 * r / 0.115, hy + 0.005, hz - 0.005), (0.45, 0.8, 1.15), skin, 16, 10))
    return parts, eyes


# ───────────────────────── BOY ─────────────────────────
def build_boy():
    skin = mat("boy_skin", srgb("#c9926f"), 0.55)
    shirt = mat("boy_shirt", srgb("#1d1c20"), 0.85, sheen=0.4)
    print_m = mat("boy_print", srgb("#5a5a60"), 0.8)
    pants = mat("boy_pants", srgb("#16161a"), 0.9)
    hairm = mat("boy_hair", srgb("#1a110c"), 0.55, sheen=0.3)
    shoe = mat("boy_shoe", srgb("#ece8e0"), 0.6)
    sole = mat("boy_sole", srgb("#202020"), 0.7)

    J = {
        "pelvis": (0, 0, 0.96), "spine": (0, 0.005, 1.13), "chest": (0, 0.01, 1.3), "neck": (0, 0.0, 1.46),
        "shL": (0.2, 0.0, 1.405), "elL": (0.31, 0.02, 1.16), "wrL": (0.38, 0.0, 0.94), "haL": (0.405, -0.01, 0.86),
        "shR": (-0.2, 0.0, 1.405), "elR": (-0.31, 0.02, 1.16), "wrR": (-0.38, 0.0, 0.94), "haR": (-0.405, -0.01, 0.86),
        "hipL": (0.1, 0, 0.93), "knL": (0.11, -0.01, 0.51), "anL": (0.11, 0.01, 0.09),
        "hipR": (-0.1, 0, 0.93), "knR": (-0.11, -0.01, 0.51), "anR": (-0.11, 0.01, 0.09),
    }
    E = [("pelvis", "spine"), ("spine", "chest"), ("chest", "neck"), ("chest", "shL"), ("shL", "elL"), ("elL", "wrL"), ("wrL", "haL"),
         ("chest", "shR"), ("shR", "elR"), ("elR", "wrR"), ("wrR", "haR"), ("pelvis", "hipL"), ("hipL", "knL"), ("knL", "anL"),
         ("pelvis", "hipR"), ("hipR", "knR"), ("knR", "anR")]
    R = {
        "pelvis": (0.15, 0.115), "spine": (0.135, 0.1), "chest": (0.17, 0.105), "neck": 0.052,
        "shL": 0.068, "elL": 0.046, "wrL": 0.036, "haL": 0.034, "shR": 0.068, "elR": 0.046, "wrR": 0.036, "haR": 0.034,
        "hipL": 0.088, "knL": 0.064, "anL": 0.048, "hipR": 0.088, "knR": 0.064, "anR": 0.048,
    }
    body = skin_body("BoyBody", J, E, R, "pelvis")
    for m_ in (skin, shirt, pants, print_m):
        body.data.materials.append(m_)

    def rule(c):
        if c.z > 1.45:
            return 0  # neck
        if c.z < 0.95 and abs(c.x) < 0.2:
            return 2  # legs
        if abs(c.x) > 0.2:
            # arm: sleeve close to the shoulder
            d = (Vector((abs(c.x), c.y, c.z)) - Vector(J["shL"])).length
            return 1 if d < 0.17 else 0
        if c.y < -0.06 and 1.12 < c.z < 1.34 and abs(c.x) < 0.1:
            return 3  # faded print on the tee
        return 1
    assign_materials(body, rule)

    # shoes
    shoes = []
    for side, sx in (("L", 1), ("R", -1)):
        s = sphere(f"BoyShoe{side}", 0.06, (sx * 0.11, -0.05, 0.045), (0.85, 1.75, 0.62), shoe, 24, 12)
        so = sphere(f"BoySole{side}", 0.06, (sx * 0.11, -0.05, 0.02), (0.9, 1.8, 0.25), sole, 24, 8)
        shoes.append((s, f"foot.{side}"))
        shoes.append((so, f"foot.{side}"))

    # head
    hc = (0, -0.005, 1.6)
    r = 0.112
    head = sphere("BoyHead", r, hc, (0.86, 0.95, 1.1), skin, 40, 24)
    apply_all(head)
    for v in head.data.vertices:
        rel = v.co - Vector(hc)
        if rel.z < 0:
            k = min(1, -rel.z / (r * 1.1))
            v.co.x = hc[0] + rel.x * (1 - 0.32 * k * k)
            v.co.y = hc[1] + rel.y * (1 - 0.12 * k)
            if rel.y < 0 and abs(rel.x) < 0.03:
                v.co.z -= 0.006 * k  # chin
    parts, eyes = build_face("boy_", hc, r, skin, eye_scale=0.86)
    # hair: voluminous, swept to one side
    hair = []
    cap = sphere("BoyHair0", 0.119, (0, 0.006, 1.622), (0.93, 1.02, 1.05), hairm, 40, 24)
    apply_all(cap)
    bm = bmesh.new(); bm.from_mesh(cap.data)
    kill = [f for f in bm.faces if (lambda c: (c.y < -0.03 and c.z < 1.675) or (c.z < 1.6 and c.y < 0.02) or c.z < 1.53)(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=kill, context="FACES"); bm.to_mesh(cap.data); bm.free()
    sol = cap.modifiers.new("sol", "SOLIDIFY"); sol.thickness = 0.012; sol.offset = 1
    apply_all(cap)
    for pl in cap.data.polygons: pl.use_smooth = True
    hair.append(cap)
    # sculpt volume: lift the front and top, sweep it toward his right
    hc0 = Vector((0, 0.006, 1.622))
    for v in cap.data.vertices:
        rel = v.co - hc0
        n = rel.normalized()
        top = max(0.0, n.z) ** 1.5
        front = max(0.0, -n.y)
        side = abs(n.x)
        lift = 0.006 + 0.022 * top + 0.05 * front * max(0.0, n.z) ** 0.8 - 0.004 * side
        v.co += n * lift
        v.co.x -= 0.025 * top * (0.3 + front)
        v.co.z += 0.022 * front * max(0.0, n.z)
        v.co.y -= 0.012 * front * max(0.0, n.z)
    # sideburns
    for sx in (1, -1):
        hair.append(capsule(f"BoyBurn{sx}", (sx * 0.093, -0.015, 1.625), (sx * 0.09, -0.02, 1.575), 0.012, hairm, 10))
    # mustache + goatee
    hair.append(capsule("BoyMust", (-0.02, -0.104, 1.553), (0.02, -0.104, 1.553), 0.003, hairm, 8))
    hair.append(sphere("BoyGoatee", 0.014, (0, -0.092, 1.503), (0.9, 0.6, 1.2), hairm, 16, 10))

    head_parts = [head] + parts + hair
    bones = [
        ("root", (0, 0, 0), (0, 0.15, 0), None),
        ("hips", (0, 0, 0.96), (0, 0, 1.13), "root"),
        ("spine", (0, 0, 1.13), (0, 0, 1.3), "hips"),
        ("chest", (0, 0, 1.3), (0, 0, 1.46), "spine"),
        ("neck", (0, 0, 1.46), (0, 0, 1.52), "chest"),
        ("head", (0, 0, 1.52), (0, 0, 1.75), "neck"),
        ("eye.L", (0.04, -0.09, 1.608), (0.04, -0.12, 1.608), "head"),
        ("eye.R", (-0.04, -0.09, 1.608), (-0.04, -0.12, 1.608), "head"),
    ]
    for side, sx in (("L", 1), ("R", -1)):
        bones += [
            (f"upper_arm.{side}", (sx * 0.2, 0, 1.405), (sx * 0.31, 0.02, 1.16), "chest"),
            (f"forearm.{side}", (sx * 0.31, 0.02, 1.16), (sx * 0.38, 0, 0.94), f"upper_arm.{side}"),
            (f"hand.{side}", (sx * 0.38, 0, 0.94), (sx * 0.405, -0.01, 0.84), f"forearm.{side}"),
            (f"thigh.{side}", (sx * 0.1, 0, 0.93), (sx * 0.11, -0.01, 0.51), "hips"),
            (f"shin.{side}", (sx * 0.11, -0.01, 0.51), (sx * 0.11, 0.01, 0.09), f"thigh.{side}"),
            (f"foot.{side}", (sx * 0.11, 0.01, 0.09), (sx * 0.11, -0.13, 0.04), f"shin.{side}"),
        ]
    arm = make_armature("BoyRig", bones)
    # body auto weights; keep the head out of the body (neck only)
    bind_auto(body, arm)
    for o in head_parts:
        bind_rigid(o, arm, "head")
    for o in eyes["L"]:
        bind_rigid(o, arm, "eye.L")
    for o in eyes["R"]:
        bind_rigid(o, arm, "eye.R")
    for o, b in shoes:
        bind_rigid(o, arm, b)
    return arm


# ───────────────────────── GIRL ─────────────────────────
def build_girl():
    skin = mat("girl_skin", srgb("#ecc3a8"), 0.5)
    kameez = mat("girl_kameez", srgb("#c76f7b"), 0.75, sheen=0.6)
    embroid = mat("girl_embroid", srgb("#8e3c4a"), 0.6)
    hairg = mat("girl_hair", srgb("#1b1210"), 0.55, sheen=0.3)
    under = mat("girl_undercap", srgb("#16121a"), 0.6)
    pants = mat("girl_pants", srgb("#1c1719"), 0.9)
    shoe = mat("girl_shoe", srgb("#2a2224"), 0.6)

    J = {
        "pelvis": (0, 0, 0.88), "spine": (0, 0.005, 1.03), "chest": (0, 0.01, 1.19), "neck": (0, 0, 1.33),
        "shL": (0.17, 0.0, 1.285), "elL": (0.27, 0.02, 1.06), "wrL": (0.33, 0.0, 0.86), "haL": (0.35, -0.01, 0.79),
        "shR": (-0.17, 0.0, 1.285), "elR": (-0.27, 0.02, 1.06), "wrR": (-0.33, 0.0, 0.86), "haR": (-0.35, -0.01, 0.79),
        "hipL": (0.09, 0, 0.85), "knL": (0.095, -0.01, 0.47), "anL": (0.095, 0.01, 0.085),
        "hipR": (-0.09, 0, 0.85), "knR": (-0.095, -0.01, 0.47), "anR": (-0.095, 0.01, 0.085),
    }
    E = [("pelvis", "spine"), ("spine", "chest"), ("chest", "neck"), ("chest", "shL"), ("shL", "elL"), ("elL", "wrL"), ("wrL", "haL"),
         ("chest", "shR"), ("shR", "elR"), ("elR", "wrR"), ("wrR", "haR"), ("pelvis", "hipL"), ("hipL", "knL"), ("knL", "anL"),
         ("pelvis", "hipR"), ("hipR", "knR"), ("knR", "anR")]
    Rr = {
        "pelvis": (0.15, 0.115), "spine": (0.12, 0.09), "chest": (0.145, 0.1), "neck": 0.042,
        "shL": 0.056, "elL": 0.044, "wrL": 0.032, "haL": 0.03, "shR": 0.056, "elR": 0.044, "wrR": 0.032, "haR": 0.03,
        "hipL": 0.08, "knL": 0.056, "anL": 0.042, "hipR": 0.08, "knR": 0.056, "anR": 0.042,
    }
    body = skin_body("GirlBody", J, E, Rr, "pelvis")
    for m_ in (skin, kameez, pants):
        body.data.materials.append(m_)

    def rule(c):
        if c.z > 1.32:
            return 0
        if abs(c.x) > 0.2:
            d = (Vector((abs(c.x), c.y, c.z)) - Vector(J["wrL"])).length
            return 0 if d < 0.05 or c.z < 0.85 else 1
        if c.z < 0.86:
            return 2
        return 1
    assign_materials(body, rule)

    # long kameez flaring from the waist to below the knee, with a slit-like soft hem
    skirt = lathe("GirlKameez", [(0.135, 0.97), (0.16, 0.88), (0.19, 0.75), (0.225, 0.6), (0.255, 0.46), (0.262, 0.43)], kameez, 48, scale=(1.08, 0.82, 1))
    # embroidery panel down the chest
    emb = capsule("GirlEmb", (0, -0.093, 1.17), (0, -0.098, 0.98), 0.026, embroid, 12)
    emb.scale = (1, 0.35, 1)
    shoes = []
    for side, sx in (("L", 1), ("R", -1)):
        s = sphere(f"GirlShoe{side}", 0.05, (sx * 0.095, -0.045, 0.035), (0.8, 1.7, 0.55), shoe, 20, 10)
        shoes.append((s, f"foot.{side}"))

    # head
    hc = (0, -0.005, 1.47)
    r = 0.108
    head = sphere("GirlHead", r, hc, (0.88, 0.95, 1.06), skin, 40, 24)
    apply_all(head)
    for v in head.data.vertices:
        rel = v.co - Vector(hc)
        if rel.z < 0:
            k = min(1, -rel.z / (r * 1.05))
            v.co.x = hc[0] + rel.x * (1 - 0.22 * k * k)
    parts, eyes = build_face("girl_", hc, r, skin, eye_scale=0.95, lips="#bf4a55", brow="#1c120e", girl=True)

    # long open hair: a cap with a soft side parting, a fall down the back, and two locks over the shoulders
    hcap = sphere("GirlHairCap", r * 1.07, (hc[0], hc[1] + 0.008, hc[2] + 0.01), (0.97, 1.03, 1.05), hairg, 48, 28)
    apply_all(hcap)
    bm = bmesh.new(); bm.from_mesh(hcap.data)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median() - Vector(hc)
        hairline = 0.045 - 0.012 * max(0.0, -c.x) / 0.06  # parting slightly to her right
        if (c.y < -0.025 and c.z < hairline and abs(c.x) < 0.085) or c.z < -0.075 and c.y < 0.04:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context="FACES"); bm.to_mesh(hcap.data); bm.free()
    sol = hcap.modifiers.new("sol", "SOLIDIFY"); sol.thickness = 0.01; sol.offset = 1
    subsurf(hcap, 1); apply_all(hcap)
    for p_ in hcap.data.polygons: p_.use_smooth = True
    back = lathe("GirlHairBack", [(0.105, 1.5), (0.12, 1.42), (0.13, 1.32), (0.135, 1.2), (0.125, 1.08), (0.1, 1.0), (0.05, 0.96)],
                 hairg, 40, loc=(0, 0.045, 0), scale=(1.15, 0.45, 1))
    # keep only the back half so it falls behind her shoulders
    apply_all(back)
    bm = bmesh.new(); bm.from_mesh(back.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < 0.035], context="FACES")
    bm.to_mesh(back.data); bm.free()
    sol = back.modifiers.new("sol", "SOLIDIFY"); sol.thickness = 0.03; sol.offset = 0
    subsurf(back, 1); apply_all(back)
    for p_ in back.data.polygons: p_.use_smooth = True
    locks = []
    for sx in (1, -1):
        lk = capsule(f"GirlLock{sx}", (sx * 0.088, -0.02, 1.47), (sx * 0.135, -0.05, 1.16), 0.03, hairg, 14)
        lk.scale = (1.0, 0.55, 1.0)
        locks.append(lk)

    bones = [
        ("root", (0, 0, 0), (0, 0.15, 0), None),
        ("hips", (0, 0, 0.88), (0, 0, 1.03), "root"),
        ("spine", (0, 0, 1.03), (0, 0, 1.19), "hips"),
        ("chest", (0, 0, 1.19), (0, 0, 1.33), "spine"),
        ("neck", (0, 0, 1.33), (0, 0, 1.39), "chest"),
        ("head", (0, 0, 1.39), (0, 0, 1.6), "neck"),
        ("eye.L", (0.0375, -0.085, 1.478), (0.0375, -0.12, 1.478), "head"),
        ("eye.R", (-0.0375, -0.085, 1.478), (-0.0375, -0.12, 1.478), "head"),
    ]
    for side, sx in (("L", 1), ("R", -1)):
        bones += [
            (f"upper_arm.{side}", (sx * 0.17, 0, 1.285), (sx * 0.27, 0.02, 1.06), "chest"),
            (f"forearm.{side}", (sx * 0.27, 0.02, 1.06), (sx * 0.33, 0, 0.86), f"upper_arm.{side}"),
            (f"hand.{side}", (sx * 0.33, 0, 0.86), (sx * 0.35, -0.01, 0.77), f"forearm.{side}"),
            (f"thigh.{side}", (sx * 0.09, 0, 0.85), (sx * 0.095, -0.01, 0.47), "hips"),
            (f"shin.{side}", (sx * 0.095, -0.01, 0.47), (sx * 0.095, 0.01, 0.085), f"thigh.{side}"),
            (f"foot.{side}", (sx * 0.095, 0.01, 0.085), (sx * 0.095, -0.12, 0.035), f"shin.{side}"),
        ]
    arm = make_armature("GirlRig", bones)
    bind_auto(body, arm)
    bind_rigid(skirt, arm, "hips")
    for o in [head, hcap, back] + locks + parts:
        bind_rigid(o, arm, "head")
    bpy.data.objects.remove(emb)
    for o in eyes["L"]:
        bind_rigid(o, arm, "eye.L")
    for o in eyes["R"]:
        bind_rigid(o, arm, "eye.R")
    for o, b in shoes:
        bind_rigid(o, arm, b)
    return arm


# ───────────────────────── posing & animation ─────────────────────────
def pose_delta(pb, euler_xyz):
    """Rotation given in armature axes (X = side, Y = back, Z = up), applied relative to the parent."""
    R = pb.bone.matrix_local.to_3x3()
    q = Euler(euler_xyz, "XYZ").to_quaternion()
    ql = (R.inverted() @ q.to_matrix() @ R).to_quaternion()
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = ql


def loc_delta(pb, v):
    R = pb.bone.matrix_local.to_3x3()
    pb.location = R.inverted() @ Vector(v)


POSE_KEYS = ["hips_y", "hips_z", "thL", "knL", "thR", "knR", "torso", "spine2", "head", "headYaw", "headRoll",
             "lShX", "lShY", "lShZ", "lEl", "lElY", "rShX", "rShY", "rShZ", "rEl", "rElY", "hipsYaw"]


def P(**kw):
    d = {k: 0.0 for k in POSE_KEYS}
    d.update(kw)
    return d


def mix(a, b, t):
    return {k: a[k] + (b[k] - a[k]) * t for k in POSE_KEYS}


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


THIGH, SHIN = 0.42, 0.42


def apply_pose(arm, p):
    pb = arm.pose.bones
    loc_delta(pb["hips"], (0, p["hips_y"], p["hips_z"]))
    pose_delta(pb["hips"], (0, 0, p["hipsYaw"]))
    pose_delta(pb["spine"], (p["torso"] * 0.55, 0, 0))
    pose_delta(pb["chest"], (p["torso"] * 0.45 + p["spine2"], 0, 0))
    pose_delta(pb["neck"], (p["head"] * 0.35, 0, p["headYaw"] * 0.4))
    pose_delta(pb["head"], (p["head"] * 0.65, p["headRoll"], p["headYaw"] * 0.6))
    for s_ in ("L", "R"):
        th, kn = p["th" + s_], p["kn" + s_]
        pose_delta(pb[f"thigh.{s_}"], (th, 0, 0))
        pose_delta(pb[f"shin.{s_}"], (kn, 0, 0))
        # keep the sole flat on the ground (or toes down when kneeling)
        pose_delta(pb[f"foot.{s_}"], (-(th + kn) * (0.35 if kn > 1.2 and th > -0.3 else 1.0), 0, 0))
    pose_delta(pb["upper_arm.L"], (p["lShX"], p["lShY"], p["lShZ"]))
    pose_delta(pb["forearm.L"], (p["lEl"], p["lElY"], 0))
    pose_delta(pb["upper_arm.R"], (p["rShX"], p["rShY"], p["rShZ"]))
    pose_delta(pb["forearm.R"], (p["rEl"], p["rElY"], 0))


def key_all(arm, frame):
    for pb in arm.pose.bones:
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        pb.keyframe_insert("location", frame=frame)


def blink(arm, frames):
    for f in frames:
        for s in ("L", "R"):
            pb = arm.pose.bones[f"eye.{s}"]
            for df, sc in ((-3, 1.0), (0, 0.1), (3, 1.0)):
                # bone Y points forward, X is sideways: squash the vertical axis (bone local Z)
                pb.scale = (1, 1, sc)
                pb.keyframe_insert("scale", frame=f + df)
            pb.scale = (1, 1, 1)


def new_action(arm, name):
    arm.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)
    return act


def bake_clip(arm, name, length_s, pose_fn, blinks=(), step=3):
    act = new_action(arm, name)
    n = int(length_s * FPS)
    for f in list(range(0, n, step)) + [n]:
        apply_pose(arm, pose_fn(f / FPS))
        key_all(arm, f + 1)
    blink(arm, [int(b * FPS) + 1 for b in blinks])
    # push to NLA so the exporter writes every clip
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 1, act)
    arm.animation_data.action = None
    return act


def hand_world(arm, side="R"):
    bpy.context.view_layer.update()
    pb = arm.pose.bones[f"hand.{side}"]
    return arm.matrix_world @ pb.tail


def solve_arm(arm, base, side, target, tip_drop=0.0):
    """Coarse search for shoulder/elbow angles that bring the hand tip to a target (armature space)."""
    import itertools
    pre = "l" if side == "L" else "r"
    sgn = 1 if side == "L" else -1
    tgt = Vector(target)
    best = (9e9, None)
    for sx, sy, el, ely in itertools.product(
        [x * 0.15 - 1.8 for x in range(14)], [sgn * (x * 0.12 - 0.3) for x in range(10)],
        [x * 0.15 - 1.95 for x in range(14)], [sgn * (x * 0.15 - 0.9) for x in range(9)],
    ):
        p = {**base, pre + "ShX": sx, pre + "ShY": sy, pre + "El": el, pre + "ElY": ely}
        apply_pose(arm, p)
        h = hand_world(arm, side)
        h.z -= tip_drop
        err = (h - tgt).length + 0.02 * abs(ely) + 0.01 * abs(sy)
        if err < best[0]:
            best = (err, p)
    print("solve_arm", side, round(best[0], 3))
    return best[1]


# Boy poses (armature axes; +X rotation leans forward / swings legs back)
B_STAND = P(torso=0.06, head=0.4, lShX=0.0, lShY=0.25, lShZ=0, lEl=-0.2, rShX=0.0, rShY=-0.25, rEl=-0.2)
B_CROUCH = P(hips_z=-0.56, thL=0.12, knL=1.5, thR=-1.3, knR=2.11, torso=1.0, head=0.25, lShX=-0.6, lShY=0.15, lEl=-1.2, lElY=-0.4, rShX=-1.0, rShY=-0.15, rEl=-0.15)
B_HOLD = P(torso=0.12, head=0.62, lShX=-0.4, lShY=0.35, lEl=-1.45, lElY=-0.6, rShX=-0.55, rShY=-0.4, rEl=-1.5, rElY=0.7)
B_LOOK = P(torso=0.02, head=0.05, headYaw=0.15, lShX=-0.38, lShY=0.35, lEl=-1.35, lElY=-0.6, rShX=-0.45, rShY=-0.4, rEl=-1.35, rElY=0.7)


def solve_reach(arm):
    import itertools
    base = {**B_CROUCH, "torso": 1.3, "spine2": 0.15}
    best = (9e9, None)
    for sx, sy, el in itertools.product([x * 0.1 - 2.0 for x in range(20)], [-(x * 0.1 - 0.3) for x in range(9)], [x * 0.1 - 0.8 for x in range(9)]):
        p = {**base, "rShX": sx, "rShY": sy, "rEl": el}
        apply_pose(arm, p)
        h = hand_world(arm, "R")
        err = abs(h.z - 0.04) + 0.3 * max(0.0, (Vector((h.x, h.y)) - Vector((-0.15, -0.3))).length - 0.18)
        if err < best[0]:
            best = (err, p)
    print("reach", round(best[0], 3))
    return best[1]


def animate_boy(arm):
    global B_HOLD, B_LOOK
    crouch = solve_reach(arm)
    B_HOLD = solve_arm(arm, B_HOLD, "R", (-0.06, -0.2, 1.22))
    B_HOLD = solve_arm(arm, B_HOLD, "L", (0.07, -0.2, 1.1))
    B_LOOK = solve_arm(arm, B_LOOK, "R", (-0.05, -0.2, 1.12))
    B_LOOK = solve_arm(arm, B_LOOK, "L", (0.05, -0.2, 1.1))
    apply_pose(arm, crouch)
    hand = hand_world(arm)
    print("PICK_SPOT", tuple(round(c, 4) for c in hand))

    def idle(t):
        b = math.sin(t / 4 * 2 * math.pi)
        return {**B_STAND, "spine2": b * 0.012, "head": B_STAND["head"] + math.sin(t / 4 * 4 * math.pi) * 0.03, "headYaw": b * 0.05}

    def pick(t):
        if t < 1.5:
            return {**B_STAND, "head": B_STAND["head"] + math.sin(t * 2) * 0.04}
        if t < 3.3:
            return mix(B_STAND, crouch, smooth((t - 1.5) / 1.8))
        if t < 4.3:
            dip = math.sin(min(1, (t - 3.3) / 1.0) * math.pi) * 0.08
            return {**crouch, "rShX": crouch["rShX"] - dip * 0.5, "rEl": crouch["rEl"] + dip, "head": crouch["head"] + dip}
        if t < 6.1:
            return mix(crouch, B_HOLD, smooth((t - 4.3) / 1.8))
        return mix(B_HOLD, B_STAND, smooth((t - 6.1) / 0.9))

    def look(t):
        b = math.sin(t / 4 * 2 * math.pi)
        return {**B_LOOK, "spine2": b * 0.01, "headRoll": 0.05 + b * 0.02}

    bake_clip(arm, "Idle", 4, idle, blinks=(1.2, 3.4))
    bake_clip(arm, "PickFlower", 7, pick, blinks=(0.6, 5.0))
    bake_clip(arm, "HoldLook", 4, look, blinks=(0.8, 2.9))
    return hand


G_WATCH = P(torso=0.03, head=0.18, headRoll=-0.12, lShX=-0.35, lShY=0.45, lEl=-1.25, lElY=-0.75, rShX=-0.35, rShY=-0.45, rEl=-1.25, rElY=0.75)
G_REACH = P(torso=0.0, head=-0.05, headRoll=-0.06, lShX=-0.35, lShY=0.45, lEl=-1.25, lElY=-0.75, rShX=-1.2, rShY=-0.2, rShZ=0.0, rEl=-0.55, rElY=0.2)


def animate_girl(arm):
    global G_WATCH, G_REACH
    w = solve_arm(arm, G_WATCH, "L", (0.035, -0.16, 0.93))
    w = solve_arm(arm, w, "R", (-0.035, -0.16, 0.94))
    G_WATCH = w
    G_REACH = {**w, "head": -0.05, "headRoll": -0.06}
    G_REACH = solve_arm(arm, G_REACH, "R", (-0.2, -0.48, 1.32))

    def watch(t):
        b = math.sin(t / 5 * 2 * math.pi)
        return {**G_WATCH, "spine2": b * 0.012, "hipsYaw": b * 0.02, "headRoll": G_WATCH["headRoll"] + math.sin(t / 5 * 4 * math.pi) * 0.02}

    def reach(t):
        k = smooth(t / 1.4) * (1 - smooth((t - 3.0) / 1.4))
        return mix(G_WATCH, G_REACH, k)

    bake_clip(arm, "Watch", 5, watch, blinks=(1.0, 3.7))
    bake_clip(arm, "Reach", 4.4, reach, blinks=(2.2,))


def export(arm, path):
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for ch in arm.children:
        ch.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_force_sampling=True,
        export_frame_step=1,
        export_apply=False,
        export_skins=True,
        export_morph=False,
        export_yup=True,
        export_draco_mesh_compression_enable=False,
    )
    print("exported", path, os.path.getsize(path))


def preview(arm, path, pose=None, cam=((0.0, -3.2, 1.2), (0, 0, 0.95))):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_cavity = True
    sc.render.resolution_x = 700
    sc.render.resolution_y = 900
    sc.render.film_transparent = False
    world = bpy.data.worlds.new("w")
    sc.world = world
    camd = bpy.data.cameras.new("cam")
    camd.lens = 50
    co = new_obj("cam", camd)
    co.location = cam[0]
    d = Vector(cam[1]) - Vector(cam[0])
    co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sc.camera = co
    if pose:
        if arm.animation_data:
            arm.animation_data.action = None
            for tr in arm.animation_data.nla_tracks:
                tr.mute = True
        apply_pose(arm, pose)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)
    if arm.animation_data:
        for tr in arm.animation_data.nla_tracks:
            tr.mute = False


if __name__ == "__main__":
    which = os.environ.get("WHICH", "both")
    if which in ("both", "boy"):
        reset()
        boy = build_boy()
        spot = animate_boy(boy)
        export(boy, os.path.join(OUT, "boy.glb"))
        if PREVIEW:
            preview(boy, os.path.join(OUT, "boy_front.png"), B_STAND, ((0, -3.4, 1.1), (0, 0, 0.95)))
            preview(boy, os.path.join(OUT, "boy_face.png"), B_STAND, ((0.15, -0.9, 1.6), (0, 0, 1.58)))
            preview(boy, os.path.join(OUT, "boy_crouch.png"), solve_reach(boy), ((-2.6, -2.0, 1.0), (0, 0, 0.6)))
    if which in ("both", "girl"):
        reset()
        girl = build_girl()
        animate_girl(girl)
        export(girl, os.path.join(OUT, "girl.glb"))
        if PREVIEW:
            preview(girl, os.path.join(OUT, "girl_front.png"), G_WATCH, ((0, -3.2, 1.0), (0, 0, 0.85)))
            preview(girl, os.path.join(OUT, "girl_face.png"), G_WATCH, ((-0.15, -0.85, 1.48), (0, 0, 1.46)))
