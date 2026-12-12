"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { SkeletonUtils } from "three-stdlib";
import { xp } from "@/lib/store";
import { A, ANIMATION_CUES, BOY_FACING, BOY_POS, GIRL_POS, MODELS, PICK_MOMENT, type AnimCue } from "@/lib/constants";
import { addRim } from "@/lib/materials";

/**
 * Scene 4 — the two of them as animated 3D characters (modelled, rigged and
 * animated in Blender: scripts/blender/build_characters.py).
 * He kneels and gathers fallen Bakul flowers one by one; she stands nearby, watching.
 *
 * Animation is driven by ANIMATION_CUES (src/lib/constants.ts) and evaluated
 * directly from story time, so scrubbing, pausing and replay stay in sync.
 */

const FADE = 0.45;

function bone(root: THREE.Object3D, name: string) {
  return root.getObjectByName(name) ?? root.getObjectByName(name.replace(".", ""));
}

interface Rig {
  scene: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  durations: Record<string, number>;
}

function useRig(url: string): Rig {
  const gltf = useGLTF(url);
  return useMemo(() => {
    const scene = SkeletonUtils.clone(gltf.scene);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = false;
        m.frustumCulled = false;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mt) => {
          const sm = mt as THREE.MeshPhysicalMaterial;
          if (sm.name === "shine") {
            sm.emissiveIntensity = 0.25;
            return;
          }
          if (sm.name.includes("hair") || sm.name.includes("shirt") || sm.name.includes("pants") || sm.name.includes("undercap")) {
            if ("sheen" in sm) sm.sheen = 0;
            sm.roughness = Math.max(sm.roughness, 0.75);
            addRim(sm, "#ffc27a", 0.22);
          } else addRim(sm, "#ffcf8a", 0.3);
        });
      }
    });
    const mixer = new THREE.AnimationMixer(scene);
    const actions: Record<string, THREE.AnimationAction> = {};
    const durations: Record<string, number> = {};
    gltf.animations.forEach((clip) => {
      const a = mixer.clipAction(clip);
      a.play();
      a.setEffectiveWeight(0);
      actions[clip.name] = a;
      durations[clip.name] = clip.duration;
    });
    return { scene, mixer, actions, durations };
  }, [gltf]);
}

/** Evaluate the cue list at story time t (pure function of t → scrub-safe). */
function evaluate(rig: Rig, cues: AnimCue[], t: number) {
  let i = 0;
  for (let k = 0; k < cues.length; k++) if (cues[k].at <= t) i = k;
  const cur = cues[i];
  const prev = i > 0 ? cues[i - 1] : null;
  const timeIn = (c: AnimCue, local: number) => {
    const d = rig.durations[c.clip] ?? 1;
    return c.loop ? ((local % d) + d) % d : Math.min(Math.max(local, 0), d - 1e-3);
  };
  const local = t - cur.at;
  const fade = prev && prev.clip !== cur.clip ? Math.min(1, local / FADE) : 1;
  for (const a of Object.values(rig.actions)) a.setEffectiveWeight(0);
  const ca = rig.actions[cur.clip];
  if (ca) {
    ca.time = timeIn(cur, local);
    ca.setEffectiveWeight(fade);
  }
  if (prev && fade < 1) {
    const pa = rig.actions[prev.clip];
    if (pa) {
      pa.time = timeIn(prev, t - prev.at);
      pa.setEffectiveWeight(1 - fade);
    }
  }
  rig.mixer.update(0);
  // body turn
  const k = Math.min(1, Math.max(0, local / 1.5));
  const s = k * k * (3 - 2 * k);
  return (prev?.yaw ?? 0) + ((cur.yaw ?? 0) - (prev?.yaw ?? 0)) * s;
}

/* Spots on the ground where each picked flower lies — measured from the animation itself. */
let heroSpots: THREE.Vector3[] = [];
export function heroFlowerSpots() {
  return heroSpots;
}

const tip = new THREE.Vector3();
const tmp = new THREE.Vector3();
function fingertip(root: THREE.Object3D, side: "L" | "R", out: THREE.Vector3) {
  const hand = bone(root, `wrist.${side}`);
  const fore = bone(root, `lowerarm02.${side}`);
  if (!hand || !fore) return out.set(0, 0, 0);
  hand.getWorldPosition(out);
  fore.getWorldPosition(tmp);
  return out.addScaledVector(tmp.sub(out).normalize(), -0.12);
}

/** Natural blinking through the "blink" morph target baked into each body. */
function useBlink(root: THREE.Object3D, seed: number) {
  return useMemo(() => {
    const targets: { mesh: THREE.Mesh; i: number }[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.morphTargetDictionary && "blink" in m.morphTargetDictionary) {
        targets.push({ mesh: m, i: m.morphTargetDictionary.blink });
      }
    });
    return (at: number) => {
      const period = 3.6 + (seed % 3) * 0.7;
      const ph = (at + seed) % period;
      const v = ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
      for (const t of targets) if (t.mesh.morphTargetInfluences) t.mesh.morphTargetInfluences[t.i] = v;
    };
  }, [root, seed]);
}

export function CharacterScene({ onReady }: { onReady?: () => void }) {
  const boy = useRig(MODELS.boy);
  const girl = useRig(MODELS.girl);
  const flowerTex = useTexture(A("/images/bakul-flower.png"));
  const boyRoot = useRef<THREE.Group>(null);
  const blinkBoy = useBlink(boy.scene, 1);
  const blinkGirl = useBlink(girl.scene, 2.3);
  const girlRoot = useRef<THREE.Group>(null);

  // flowers he is holding
  const { inHand, heroInHand } = useMemo(() => {
    flowerTex.colorSpace = THREE.SRGBColorSpace;
    const fm = new THREE.MeshStandardMaterial({
      map: flowerTex,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      emissive: "#fff2cc",
      emissiveIntensity: 0.35,
      emissiveMap: flowerTex,
    });
    const fg = new THREE.PlaneGeometry(0.06, 0.06);
    const inHand: THREE.Mesh[] = [];
    const handL = bone(boy.scene, "wrist.L");
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(fg, fm);
      f.position.set(((i * 37) % 5) * 0.012 - 0.024, 0.08 + ((i * 13) % 3) * 0.012, ((i * 7) % 4) * 0.01 - 0.03);
      f.rotation.set(i * 1.3, i * 0.7, i * 2.1);
      f.visible = false;
      handL?.add(f);
      inHand.push(f);
    }
    const heroInHand = new THREE.Mesh(fg, fm);
    heroInHand.position.set(0, 0.11, -0.02);
    bone(boy.scene, "wrist.R")?.add(heroInHand);
    return { inHand, heroInHand };
  }, [boy, flowerTex]);

  // measure where his fingers touch the ground in each gathering cycle
  useEffect(() => {
    const root = boyRoot.current;
    if (!root) return;
    const picks = ANIMATION_CUES.boy.filter((c) => c.clip === "PickFlower");
    heroSpots = picks.map((c) => {
      evaluate(boy, ANIMATION_CUES.boy, c.at + PICK_MOMENT);
      root.rotation.y = BOY_FACING + (c.yaw ?? 0);
      root.updateMatrixWorld(true);
      fingertip(boy.scene, "R", tip);
      return new THREE.Vector3(tip.x, 0.014, tip.z);
    });
    onReady?.();
  }, [boy, onReady]);

  useFrame(() => {
    const t = xp.ui.phase === "story" ? xp.t : 0;
    const by = evaluate(boy, ANIMATION_CUES.boy, t);
    evaluate(girl, ANIMATION_CUES.girl, t);
    blinkBoy(xp.at);
    blinkGirl(xp.at);
    if (boyRoot.current) boyRoot.current.rotation.y = BOY_FACING + by;

    // which flowers are in his hands
    const picks = ANIMATION_CUES.boy.filter((c) => c.clip === "PickFlower");
    let picked = 0;
    let holding = false;
    for (const c of picks) {
      const l = t - c.at;
      if (l >= PICK_MOMENT) picked++;
      if (l >= PICK_MOMENT && l < PICK_MOMENT + 2.5) holding = true;
    }
    const inLeft = holding ? picked - 1 : picked;
    inHand.forEach((f, i) => (f.visible = i < Math.min(inLeft, 6)));
    heroInHand.visible = holding;

    boyRoot.current?.updateMatrixWorld(true);
    fingertip(boy.scene, "R", xp.boyHand);
    fingertip(boy.scene, "L", xp.boyHandL);
    const chest = bone(girl.scene, "spine01");
    if (chest) chest.getWorldPosition(xp.girlChest);
  });

  const girlYaw = Math.atan2(BOY_POS[0] - GIRL_POS[0], BOY_POS[2] - GIRL_POS[2]) - 0.12;

  return (
    <group>
      <group ref={boyRoot} position={BOY_POS} rotation-y={BOY_FACING}>
        <primitive object={boy.scene} />
      </group>
      <group ref={girlRoot} position={GIRL_POS} rotation-y={girlYaw}>
        <primitive object={girl.scene} />
      </group>
    </group>
  );
}

useGLTF.preload(MODELS.boy);
useGLTF.preload(MODELS.girl);
