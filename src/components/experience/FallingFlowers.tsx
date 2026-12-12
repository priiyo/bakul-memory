"use client";
import { useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { xp } from "@/lib/store";
import { TREE_POS, T, A } from "@/lib/constants";
import { mulberry32 } from "@/lib/particleUtils";
import { windAt } from "@/lib/animationConfig";
import { burst } from "./BurstSystem";
import { heroFlowerSpots } from "./CharacterScene";

const dummy = new THREE.Object3D();
const tmpV = new THREE.Vector3();

/**
 * Bakul flowers that drift down from the crown, tumble in the wind and rest
 * on the brick — plus the carpet of already-fallen flowers on the ground.
 * Click / tap a falling flower and it dissolves into golden light.
 */
export function FallingFlowers({ count, groundCount }: { count: number; groundCount: number }) {
  const tex = useTexture(A("/images/bakul-flower.png"));
  useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
  }, [tex]);

  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.3,
        side: THREE.DoubleSide,
        roughness: 0.6,
        color: new THREE.Color("#e6dccb"),
        emissive: new THREE.Color("#fff0c8"),
        emissiveIntensity: 0.08,
        emissiveMap: tex,
      }),
    [tex],
  );
  const geo = useMemo(() => new THREE.PlaneGeometry(0.075, 0.075), []);

  const falling = useMemo(() => {
    const rnd = mulberry32(77);
    return Array.from({ length: count }, () => {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 4.2;
      return {
        sx: TREE_POS[0] + Math.cos(a) * r,
        sz: TREE_POS[2] + Math.sin(a) * r + 0.6,
        sy: 3.2 + rnd() * 2.4,
        period: 9 + rnd() * 10,
        phase: rnd() * 30,
        fallSpeed: 0.38 + rnd() * 0.25,
        spin: (rnd() - 0.5) * 6,
        wob: rnd() * 6.28,
        shift: 0,
        pos: new THREE.Vector3(),
      };
    });
  }, [count]);

  const fallRef = useRef<THREE.InstancedMesh>(null);
  const hitRef = useRef<THREE.InstancedMesh>(null);
  // a larger invisible twin makes tiny flowers easy to tap on a phone
  const hitGeo = useMemo(() => new THREE.PlaneGeometry(0.34, 0.34), []);
  const hitMat = useMemo(() => new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }), []);

  useFrame(() => {
    const mesh = fallRef.current;
    if (!mesh) return;
    const at = xp.at;
    const w = windAt(at, xp.gust);
    for (let i = 0; i < falling.length; i++) {
      const f = falling[i];
      const local = (at + f.phase + f.shift) % f.period;
      const fallDur = f.sy / f.fallSpeed;
      const tf = Math.min(local, fallDur);
      const y = Math.max(0.012, f.sy - tf * f.fallSpeed);
      const drift = tf * 0.35;
      const x = f.sx + w.x * drift + Math.sin(tf * 1.7 + f.wob) * 0.25;
      const z = f.sz + w.z * drift + Math.cos(tf * 1.3 + f.wob) * 0.18;
      const landed = local >= fallDur;
      // fade out at the end of a cycle by shrinking
      const life = local / f.period;
      const s = life > 0.9 ? (1 - life) * 10 : Math.min(1, local * 2);
      dummy.position.set(x, y, z);
      if (landed) dummy.rotation.set(-Math.PI / 2, 0, f.wob);
      else dummy.rotation.set(tf * f.spin * 0.6 + f.wob, tf * f.spin, Math.sin(tf * 2 + f.wob) * 0.8);
      dummy.scale.setScalar(Math.max(0.001, s));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      f.pos.set(x, y, z);
    }
    mesh.instanceMatrix.needsUpdate = true;
    const hit = hitRef.current;
    if (hit) {
      if (hit.instanceMatrix !== mesh.instanceMatrix) hit.instanceMatrix = mesh.instanceMatrix;
      if (!hit.boundingSphere) hit.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, -1), 14);
    }
  });

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.instanceId === undefined) return;
    e.stopPropagation();
    const f = falling[e.instanceId];
    burst(tmpV.copy(f.pos), 46);
    // send this flower back up into the crown
    f.shift += f.period - ((xp.at + f.phase + f.shift) % f.period);
    xp.onBurst?.();
  };

  /* ── already-fallen flowers carpeting the ground ── */
  const groundMats = useMemo(() => {
    const rnd = mulberry32(55);
    const arr: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < groundCount; i++) {
      // denser under the crown and near where he is gathering
      let x: number, z: number;
      if (rnd() < 0.35) {
        x = 0.4 + (rnd() - 0.5) * 2.2;
        z = 0.9 + (rnd() - 0.5) * 1.6;
      } else {
        const a = rnd() * Math.PI * 2;
        const r = 1.8 + Math.pow(rnd(), 0.8) * 4.2;
        x = TREE_POS[0] + Math.cos(a) * r;
        z = TREE_POS[2] + Math.sin(a) * r;
      }
      if (Math.hypot(x - TREE_POS[0], z - TREE_POS[2]) < 1.8) continue;
      q.setFromEuler(new THREE.Euler(-Math.PI / 2 + (rnd() - 0.5) * 0.3, 0, rnd() * 6.28));
      const s = 0.55 + rnd() * 0.4;
      m.compose(new THREE.Vector3(x, 0.012 + rnd() * 0.004, z), q, new THREE.Vector3(s, s, s));
      arr.push(m.clone());
    }
    return arr;
  }, [groundCount]);

  /* ── the specific flowers he picks up, one per gathering cycle ── */
  const heroRef = useRef<THREE.InstancedMesh>(null);
  useFrame(() => {
    const mesh = heroRef.current;
    if (!mesh) return;
    const spots = heroFlowerSpots();
    for (let k = 0; k < spots.length; k++) {
      const pickT = T.pickCycleStart + k * T.pickCycle + 3.8;
      const visible = xp.t < pickT || xp.ui.phase !== "story";
      dummy.position.copy(spots[k]);
      dummy.rotation.set(-Math.PI / 2, 0, k * 1.7);
      dummy.scale.setScalar(visible ? 1.15 : 0.0001);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    }
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={fallRef} args={[geo, mat, count]} frustumCulled={false} castShadow />
      <instancedMesh ref={hitRef} args={[hitGeo, hitMat, count]} frustumCulled={false} onPointerDown={onDown} />
      <instancedMesh
        args={[geo, mat, groundMats.length]}
        ref={(r) => {
          if (r && !r.userData.init) {
            groundMats.forEach((mm, i) => r.setMatrixAt(i, mm));
            r.instanceMatrix.needsUpdate = true;
            r.computeBoundingSphere();
            r.userData.init = true;
          }
        }}
        receiveShadow
      />
      <instancedMesh ref={heroRef} args={[geo, mat, 8]} frustumCulled={false} />
    </group>
  );
}
