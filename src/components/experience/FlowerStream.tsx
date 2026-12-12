"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { xp } from "@/lib/store";
import { A, BOY_POS, GIRL_POS } from "@/lib/constants";
import { mulberry32, quadBezier } from "@/lib/particleUtils";

/**
 * Real Bakul flowers floating from his hands to hers — tumbling gently on the
 * breeze, one after another, and gathering in a soft cluster in front of her.
 */
const COUNT = 64;
const START = 28.8;
const GAP = 0.13;
const TRAVEL = 4.2;

const dummy = new THREE.Object3D();
const p = new THREE.Vector3();
const from = new THREE.Vector3();

export function FlowerStream() {
  const tex = useTexture(A("/images/bakul-flower.png"));
  const mesh = useRef<THREE.InstancedMesh>(null);

  const { geo, mat, flowers, C, B } = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.6,
      emissive: new THREE.Color("#fff3d6"),
      emissiveMap: tex,
      emissiveIntensity: 0.55,
      transparent: true,
    });
    const geo = new THREE.PlaneGeometry(0.11, 0.11);
    const rnd = mulberry32(91);
    const B = new THREE.Vector3(GIRL_POS[0] + 0.32, 1.12, GIRL_POS[2] + 0.22);
    const C = new THREE.Vector3((BOY_POS[0] + GIRL_POS[0]) / 2, 1.95, (BOY_POS[2] + GIRL_POS[2]) / 2 + 0.55);
    const flowers = Array.from({ length: COUNT }, (_, i) => ({
      t0: START + i * GAP + rnd() * 0.08,
      side: (rnd() - 0.5) * 0.5,
      up: (rnd() - 0.5) * 0.35,
      spin: (rnd() - 0.5) * 7,
      wob: rnd() * 6.28,
      // where each one comes to rest around her hands
      rest: new THREE.Vector3((rnd() - 0.5) * 0.32, (rnd() - 0.5) * 0.26, (rnd() - 0.5) * 0.2),
      s: 0.75 + rnd() * 0.5,
    }));
    return { geo, mat, flowers, C, B };
  }, [tex]);

  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const t = xp.ui.phase === "story" ? xp.t : 0;
    const fadeAll = 1 - THREE.MathUtils.smoothstep(t, 40, 44);
    let any = false;
    for (let i = 0; i < COUNT; i++) {
      const f = flowers[i];
      const local = t - f.t0;
      if (local < 0 || fadeAll <= 0) {
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        continue;
      }
      any = true;
      const u = Math.min(1, local / TRAVEL);
      const e = u * u * (3 - 2 * u);
      from.copy(xp.boyHand);
      quadBezier(from, C, B, e, p);
      // drift sideways and bob on the breeze, strongest mid-flight
      const mid = Math.sin(Math.PI * e);
      p.x += Math.sin(local * 1.3 + f.wob) * 0.08 * mid + f.side * mid * 0.4;
      p.y += Math.sin(local * 1.9 + f.wob) * 0.05 * mid + f.up * mid * 0.4;
      p.z += Math.cos(local * 1.1 + f.wob) * 0.08 * mid;
      // settle into a loose, slowly turning cluster in front of her
      if (u >= 1) {
        const hold = local - TRAVEL;
        const a = hold * 0.4 + f.wob;
        p.copy(B)
          .add(f.rest)
          .add(new THREE.Vector3(Math.cos(a) * 0.04, Math.sin(hold * 1.2 + f.wob) * 0.02, Math.sin(a) * 0.04));
      }
      dummy.position.copy(p);
      dummy.rotation.set(local * f.spin * 0.4 + f.wob, local * f.spin * 0.25, local * 0.6 + f.wob);
      const grow = Math.min(1, local * 2.5);
      dummy.scale.setScalar(f.s * grow * fadeAll);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.visible = any;
    m.instanceMatrix.needsUpdate = true;
    mat.opacity = fadeAll;
  });

  return <instancedMesh ref={mesh} args={[geo, mat, COUNT]} frustumCulled={false} castShadow />;
}
