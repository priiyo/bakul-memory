"use client";
import { useMemo } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { TREE_POS, A } from "@/lib/constants";
import { addWind } from "@/lib/materials";
import { mulberry32 } from "@/lib/particleUtils";

/**
 * A procedurally grown Bakul (Mimusops elengi) tree: a short, thick, slightly
 * twisted trunk that splits into spreading limbs, carrying a dense, rounded
 * evergreen crown of glossy leaves with small cream flowers.
 */
interface Branch {
  curve: THREE.CatmullRomCurve3;
  r0: number;
  r1: number;
}

function growTree(seed: number) {
  const rnd = mulberry32(seed);
  const branches: Branch[] = [];
  const tips: THREE.Vector3[] = [];

  const trunkTop = new THREE.Vector3(0.12, 2.5, 0.05);
  branches.push({
    curve: new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.2, 0),
      new THREE.Vector3(0.05, 0.9, -0.04),
      new THREE.Vector3(-0.06, 1.7, 0.06),
      trunkTop,
    ]),
    r0: 0.46,
    r1: 0.33,
  });

  const grow = (start: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const pts = [start.clone()];
    const d = dir.clone();
    const seg = 4;
    let p = start.clone();
    for (let i = 0; i < seg; i++) {
      d.x += (rnd() - 0.5) * 0.35;
      d.z += (rnd() - 0.5) * 0.35;
      d.y += (rnd() - 0.4) * 0.2;
      d.normalize();
      p = p.clone().addScaledVector(d, len / seg);
      pts.push(p);
    }
    branches.push({ curve: new THREE.CatmullRomCurve3(pts), r0: r, r1: r * 0.62 });
    if (depth <= 0 || r < 0.035) {
      tips.push(p.clone());
      return;
    }
    const kids = depth >= 2 ? 3 : 2 + (rnd() > 0.5 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const nd = d.clone();
      const ang = (k / kids) * Math.PI * 2 + rnd() * 1.2;
      nd.x += Math.cos(ang) * 0.75;
      nd.z += Math.sin(ang) * 0.75;
      nd.y += 0.15 + rnd() * 0.25;
      nd.normalize();
      grow(p, nd, len * (0.62 + rnd() * 0.15), r * 0.62, depth - 1);
    }
  };

  const limbs = 5;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + rnd() * 0.6;
    const dir = new THREE.Vector3(Math.cos(a) * 0.9, 0.85 + rnd() * 0.4, Math.sin(a) * 0.9).normalize();
    grow(trunkTop, dir, 2.6 + rnd() * 0.8, 0.22, 3);
  }
  return { branches, tips };
}

export function BakulTree({ leafCards, shadows }: { leafCards: number; shadows: boolean }) {
  const [bark, leafA, leafB] = useTexture([A("/images/bark.jpg"), A("/images/leaf-cluster-0.png"), A("/images/leaf-cluster-1.png")]);

  const { woodGeo, leafMatsA, leafMatsB, barkMat, leafMat0, leafMat1, depth0, depth1 } = useMemo(() => {
    bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
    bark.colorSpace = THREE.SRGBColorSpace;
    leafA.colorSpace = THREE.SRGBColorSpace;
    leafB.colorSpace = THREE.SRGBColorSpace;
    leafA.anisotropy = 4;
    leafB.anisotropy = 4;

    const { branches, tips } = growTree(42);
    const geos = branches.map((b) => {
      const radial = b.r0 > 0.3 ? 16 : b.r0 > 0.1 ? 9 : 6;
      const g = new THREE.TubeGeometry(b.curve, b.r0 > 0.3 ? 10 : 6, 1, radial, false);
      // taper radius from r0 to r1
      const pos = g.attributes.position as THREE.BufferAttribute;
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const center = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        b.curve.getPointAt(Math.min(1, u), center);
        v.fromBufferAttribute(pos, i).sub(center);
        const r = THREE.MathUtils.lerp(b.r0, b.r1, u);
        v.normalize().multiplyScalar(r);
        pos.setXYZ(i, center.x + v.x, center.y + v.y, center.z + v.z);
        uv.setXY(i, uv.getY(i) * 2, u * b.curve.getLength() * 0.8);
      }
      g.computeVertexNormals();
      return g;
    });
    const woodGeo = mergeGeometries(geos, false)!;

    const barkMat = new THREE.MeshStandardMaterial({ map: bark, color: "#a88c74", roughness: 0.95 });

    // crown: leaf cards distributed in a dome around the branch tips
    const rnd = mulberry32(99);
    const leafMatsA: THREE.Matrix4[] = [];
    const leafMatsB: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const crownC = new THREE.Vector3(0.1, 5.5, 0);
    for (let i = 0; i < leafCards; i++) {
      let p: THREE.Vector3;
      if (rnd() < 0.55 && tips.length) {
        const t = tips[Math.floor(rnd() * tips.length)];
        p = t.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.6, (rnd() - 0.3) * 1.1, (rnd() - 0.5) * 1.6));
      } else {
        // outer shell of a squashed dome
        const th = rnd() * Math.PI * 2;
        const ph = Math.acos(1 - rnd() * 1.25);
        const rr = 0.55 + Math.sqrt(rnd()) * 0.47;
        p = new THREE.Vector3(Math.sin(ph) * Math.cos(th) * 5.0 * rr, Math.cos(ph) * 3.0 * rr, Math.sin(ph) * Math.sin(th) * 5.0 * rr).add(crownC);
      }
      if (p.y < 3.0) p.y = 3.0 + rnd() * 0.7;
      const out = p.clone().sub(crownC).normalize();
      e.set(rnd() * Math.PI, Math.atan2(out.x, out.z) + (rnd() - 0.5) * 1.5, rnd() * Math.PI);
      q.setFromEuler(e);
      const s = 0.85 + rnd() * 0.7;
      m.compose(p, q, new THREE.Vector3(s, s, s));
      (rnd() < 0.3 ? leafMatsB : leafMatsA).push(m.clone());
    }
    const translucency = new THREE.Color("#5f6a1c");
    const mk = (map: THREE.Texture) =>
      addWind(
        new THREE.MeshStandardMaterial({
          map,
          alphaTest: 0.45,
          side: THREE.DoubleSide,
          roughness: 0.55,
          metalness: 0.02,
          color: "#d5dcbc",
        }),
        { amount: 0.05, freq: 1.1, translucency },
      );
    const leafMat0 = mk(leafA);
    const leafMat1 = mk(leafB);
    const depth0 = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafA, alphaTest: 0.45 });
    const depth1 = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafB, alphaTest: 0.45 });
    return { woodGeo, leafMatsA, leafMatsB, barkMat, leafMat0, leafMat1, depth0, depth1 };
  }, [bark, leafA, leafB, leafCards]);

  const card = useMemo(() => new THREE.PlaneGeometry(1.45, 1.45), []);

  const setup = (mats: THREE.Matrix4[]) => (r: THREE.InstancedMesh | null) => {
    if (r && !r.userData.init) {
      mats.forEach((mm, i) => r.setMatrixAt(i, mm));
      r.instanceMatrix.needsUpdate = true;
      r.computeBoundingSphere();
      r.userData.init = true;
    }
  };

  return (
    <group position={TREE_POS}>
      <mesh geometry={woodGeo} material={barkMat} castShadow={shadows} receiveShadow={shadows} />
      <instancedMesh
        ref={setup(leafMatsA)}
        args={[card, leafMat0, leafMatsA.length]}
        castShadow={shadows}
        receiveShadow={false}
        customDepthMaterial={depth0}
      />
      <instancedMesh
        ref={setup(leafMatsB)}
        args={[card, leafMat1, leafMatsB.length]}
        castShadow={shadows}
        receiveShadow={false}
        customDepthMaterial={depth1}
      />
    </group>
  );
}
