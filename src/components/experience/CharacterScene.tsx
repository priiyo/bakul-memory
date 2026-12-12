"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { xp } from "@/lib/store";
import { BOY_FACING, BOY_POS, GIRL_POS, T, A } from "@/lib/constants";
import { rimMaterial } from "@/lib/materials";
import { clamp01, lerp, smooth, range } from "@/lib/animationConfig";

/**
 * Scene 4 — the two of them, as back-lit golden-hour figures.
 * He bends down and gathers fallen Bakul flowers one by one;
 * she stands a little way off, watching him.
 * (Their real faces appear in Scene 6 as layered photo-portraits.)
 */

/* ───────────── Rig ───────────── */
const THIGH = 0.44;
const SHIN = 0.43;
const ANKLE = 0.075;

interface Rig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  lSh: THREE.Group;
  rSh: THREE.Group;
  lEl: THREE.Group;
  rEl: THREE.Group;
  lHand: THREE.Group;
  rHand: THREE.Group;
  lTh?: THREE.Group;
  rTh?: THREE.Group;
  lKn?: THREE.Group;
  rKn?: THREE.Group;
  lAn?: THREE.Group;
  rAn?: THREE.Group;
}

type Mats = { skin: THREE.Material; top: THREE.Material; pants: THREE.Material; hair: THREE.Material; shoe: THREE.Material };

function capsule(r: number, len: number, mat: THREE.Material, y: number, sx = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat);
  m.position.y = y;
  m.scale.set(sx, 1, sz);
  m.castShadow = true;
  return m;
}

function buildBoy(M: Mats): Rig {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  root.add(hips);
  const pelvis = capsule(0.13, 0.08, M.pants, 0.02, 1.25, 0.8);
  hips.add(pelvis);
  const torso = new THREE.Group();
  hips.add(torso);
  torso.add(capsule(0.13, 0.14, M.top, 0.1, 1.2, 0.78));
  torso.add(capsule(0.15, 0.24, M.top, 0.32, 1.3, 0.72));
  const neck = capsule(0.045, 0.06, M.skin, 0.56);
  torso.add(neck);
  const head = new THREE.Group();
  head.position.y = 0.6;
  torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), M.skin);
  skull.scale.set(0.86, 1.06, 0.98);
  skull.position.set(0, 0.11, 0.01);
  skull.castShadow = true;
  head.add(skull);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 14), M.hair);
  hair.scale.set(1.0, 0.8, 1.1);
  hair.position.set(0, 0.165, -0.02);
  hair.castShadow = true;
  head.add(hair);
  const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), M.hair);
  fringe.scale.set(1.15, 0.5, 0.85);
  fringe.position.set(0.0, 0.19, 0.045);
  head.add(fringe);

  const arm = (side: 1 | -1) => {
    const sh = new THREE.Group();
    sh.position.set(0.205 * side, 0.46, 0);
    torso.add(sh);
    sh.add(capsule(0.062, 0.07, M.top, -0.06));
    sh.add(capsule(0.044, 0.2, M.skin, -0.15));
    const el = new THREE.Group();
    el.position.y = -0.29;
    sh.add(el);
    el.add(capsule(0.04, 0.19, M.skin, -0.12));
    const hand = new THREE.Group();
    hand.position.y = -0.25;
    el.add(hand);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), M.skin);
    h.scale.set(0.75, 1.15, 0.55);
    h.position.y = -0.03;
    h.castShadow = true;
    hand.add(h);
    return { sh, el, hand };
  };
  const L = arm(1);
  const R = arm(-1);

  const leg = (side: 1 | -1) => {
    const th = new THREE.Group();
    th.position.set(0.1 * side, 0, 0);
    hips.add(th);
    th.add(capsule(0.072, THIGH - 0.1, M.pants, -THIGH / 2));
    const kn = new THREE.Group();
    kn.position.y = -THIGH;
    th.add(kn);
    kn.add(capsule(0.056, SHIN - 0.08, M.pants, -SHIN / 2));
    const an = new THREE.Group();
    an.position.y = -SHIN;
    kn.add(an);
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.15, 4, 10), M.shoe);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1, 1, 0.75);
    shoe.position.set(0, -0.045, 0.05);
    shoe.castShadow = true;
    an.add(shoe);
    return { th, kn, an };
  };
  const LL = leg(1);
  const RL = leg(-1);
  return {
    root,
    hips,
    torso,
    head,
    lSh: L.sh,
    rSh: R.sh,
    lEl: L.el,
    rEl: R.el,
    lHand: L.hand,
    rHand: R.hand,
    lTh: LL.th,
    rTh: RL.th,
    lKn: LL.kn,
    rKn: RL.kn,
    lAn: LL.an,
    rAn: RL.an,
  };
}

/* ───────────── Poses ───────────── */
interface Pose {
  thigh: number;
  knee: number;
  ankle: number;
  torso: number;
  head: number;
  headYaw: number;
  lShX: number;
  lShZ: number;
  lEl: number;
  rShX: number;
  rShZ: number;
  rEl: number;
}
const STAND: Pose = { thigh: 0, knee: 0, ankle: 0, torso: 0.06, head: 0.42, headYaw: 0, lShX: 0.02, lShZ: 0.09, lEl: -0.2, rShX: 0.04, rShZ: -0.09, rEl: -0.18 };
const CROUCH: Pose = { thigh: -1.28, knee: 2.05, ankle: -0.75, torso: 0.78, head: 0.32, headYaw: 0, lShX: -0.55, lShZ: 0.18, lEl: -1.25, rShX: -1.0, rShZ: -0.06, rEl: -0.15 };
const HOLD: Pose = { thigh: 0, knee: 0, ankle: 0, torso: 0.12, head: 0.6, headYaw: 0, lShX: -0.38, lShZ: 0.2, lEl: -1.35, rShX: -0.5, rShZ: -0.28, rEl: -1.45 };
const LOOK: Pose = { thigh: 0, knee: 0, ankle: 0, torso: 0.02, head: 0.02, headYaw: 0.12, lShX: -0.36, lShZ: 0.18, lEl: -1.3, rShX: -0.42, rShZ: -0.24, rEl: -1.3 };

function mixPose(a: Pose, b: Pose, k: number): Pose {
  const o = {} as Pose;
  (Object.keys(a) as (keyof Pose)[]).forEach((key) => (o[key] = lerp(a[key], b[key], k)));
  return o;
}

const YAW_OFF = [0, 0.14, -0.1, 0.18, -0.06, 0.08];

function applyBoyPose(rig: Rig, p: Pose, yaw: number) {
  const fy = -(THIGH * Math.cos(p.thigh) + SHIN * Math.cos(p.thigh + p.knee));
  const fz = -(THIGH * Math.sin(p.thigh) + SHIN * Math.sin(p.thigh + p.knee));
  rig.root.position.set(BOY_POS[0], BOY_POS[1], BOY_POS[2]);
  rig.root.rotation.y = BOY_FACING + yaw;
  rig.hips.position.set(0, -fy + ANKLE, -fz);
  rig.torso.rotation.x = p.torso;
  rig.head.rotation.set(p.head, p.headYaw, 0);
  rig.lTh!.rotation.set(p.thigh, 0, 0.04);
  rig.rTh!.rotation.set(p.thigh * 0.92, 0, -0.04);
  rig.lKn!.rotation.x = p.knee;
  rig.rKn!.rotation.x = p.knee * 0.95;
  rig.lAn!.rotation.x = -(p.thigh + p.knee);
  rig.rAn!.rotation.x = -(p.thigh * 0.92 + p.knee * 0.95);
  rig.lSh.rotation.set(p.lShX, 0, p.lShZ);
  rig.rSh.rotation.set(p.rShX, 0, p.rShZ);
  rig.lEl.rotation.x = p.lEl;
  rig.rEl.rotation.x = p.rEl;
}

/* Solve the reaching arm once so his fingers really meet the ground. */
let solved: { rShX: number; rEl: number; spots: THREE.Vector3[] } | null = null;
function solve() {
  if (solved) return solved;
  const dummyMat = new THREE.MeshBasicMaterial();
  const rig = buildBoy({ skin: dummyMat, top: dummyMat, pants: dummyMat, hair: dummyMat, shoe: dummyMat });
  const hand = new THREE.Vector3();
  let best = { err: Infinity, rShX: CROUCH.rShX, rEl: CROUCH.rEl };
  for (let a = -1.7; a <= -0.3; a += 0.02) {
    for (let e = -0.7; e <= 0.0; e += 0.05) {
      applyBoyPose(rig, { ...CROUCH, rShX: a, rEl: e }, 0);
      rig.root.updateMatrixWorld(true);
      rig.rHand.getWorldPosition(hand);
      const tip = hand.y - 0.07; // fingertips
      const err = Math.abs(tip - 0.02) + Math.abs(e + 0.2) * 0.05;
      if (err < best.err) best = { err, rShX: a, rEl: e };
    }
  }
  const spots: THREE.Vector3[] = [];
  for (let k = 0; k < 5; k++) {
    applyBoyPose(rig, { ...CROUCH, rShX: best.rShX, rEl: best.rEl }, YAW_OFF[k]);
    rig.root.updateMatrixWorld(true);
    rig.rHand.getWorldPosition(hand);
    spots.push(new THREE.Vector3(hand.x, 0.014, hand.z));
  }
  solved = { rShX: best.rShX, rEl: best.rEl, spots };
  return solved;
}

export function heroFlowerSpots() {
  return solve().spots;
}

function boyPoseAt(t: number, inStory: boolean): { pose: Pose; yaw: number; picked: number; holding: boolean } {
  const s = solve();
  const crouch = { ...CROUCH, rShX: s.rShX, rEl: s.rEl };
  if (!inStory || t < T.pickCycleStart) return { pose: STAND, yaw: 0, picked: 0, holding: false };
  const since = t - T.pickCycleStart;
  if (t < T.pickCyclesEnd) {
    const k = Math.floor(since / T.pickCycle);
    const l = since - k * T.pickCycle;
    const yawPrev = k > 0 ? YAW_OFF[(k - 1) % 6] : 0;
    const yaw = lerp(yawPrev, YAW_OFF[k % 6], smooth(l / 1.5));
    const picked = k + (l >= 3.8 ? 1 : 0);
    let pose: Pose;
    if (l < 1.5) pose = { ...STAND, head: STAND.head + Math.sin(l * 2) * 0.04 };
    else if (l < 3.3) pose = mixPose(STAND, crouch, smooth((l - 1.5) / 1.8));
    else if (l < 4.3) {
      const dip = Math.sin(clamp01((l - 3.3) / 1.0) * Math.PI) * 0.08;
      pose = { ...crouch, rShX: crouch.rShX - dip * 0.5, rEl: crouch.rEl + dip, head: crouch.head + dip };
    } else if (l < 6.1) pose = mixPose(crouch, HOLD, smooth((l - 4.3) / 1.8));
    else pose = mixPose(HOLD, STAND, smooth((l - 6.1) / 0.9));
    const holding = l >= 3.8 && l < 6.3;
    return { pose, yaw, picked, holding };
  }
  const k = mixPose(STAND, LOOK, smooth((t - T.pickCyclesEnd) / 1.8));
  return { pose: k, yaw: lerp(YAW_OFF[4], 0.05, smooth((t - T.pickCyclesEnd) / 1.8)), picked: 5, holding: false };
}

/* ───────────── Girl ───────────── */
function lathe(points: [number, number][], mat: THREE.Material, segs = 28) {
  const g = new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    segs,
  );
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

function buildGirl(skin: THREE.Material, kameez: THREE.Material, hijab: THREE.Material, pants: THREE.Material, shoe: THREE.Material) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // legs
  [-1, 1].forEach((s) => {
    const legM = capsule(0.05, 0.55, pants, 0.36);
    legM.position.x = 0.075 * s;
    body.add(legM);
    const shoeM = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.13, 4, 10), shoe);
    shoeM.rotation.x = Math.PI / 2;
    shoeM.position.set(0.075 * s, 0.04, 0.04);
    shoeM.castShadow = true;
    body.add(shoeM);
  });
  // long kameez
  const k = lathe(
    [
      [0.001, 1.36],
      [0.12, 1.355],
      [0.175, 1.31],
      [0.17, 1.2],
      [0.145, 1.04],
      [0.16, 0.92],
      [0.2, 0.72],
      [0.24, 0.5],
      [0.245, 0.46],
    ],
    kameez,
  );
  k.scale.set(1.05, 1, 0.72);
  const chest = new THREE.Group();
  chest.add(k);
  body.add(chest);
  // head + hijab
  const head = new THREE.Group();
  head.position.y = 1.44;
  body.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.093, 24, 18), skin);
  face.scale.set(0.86, 1.08, 0.95);
  face.position.set(0, 0.04, 0.012);
  face.castShadow = true;
  head.add(face);
  const open = 1.5;
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.112, 28, 20, Math.PI / 2 + open / 2, Math.PI * 2 - open, 0, Math.PI * 0.8),
    hijab,
  );
  cap.material = hijab;
  cap.scale.set(0.95, 1.08, 1);
  cap.position.set(0, 0.045, -0.005);
  cap.castShadow = true;
  head.add(cap);
  const drape = lathe(
    [
      [0.085, 1.39],
      [0.11, 1.36],
      [0.2, 1.3],
      [0.235, 1.22],
      [0.225, 1.1],
      [0.2, 0.98],
      [0.001, 0.97],
    ],
    hijab,
  );
  drape.scale.set(1.0, 1, 0.78);
  chest.add(drape);
  // arms (sleeves + hands), softly clasped in front
  const arm = (side: 1 | -1) => {
    const sh = new THREE.Group();
    sh.position.set(0.2 * side, 1.29, 0);
    chest.add(sh);
    sh.add(capsule(0.05, 0.2, kameez, -0.14));
    const el = new THREE.Group();
    el.rotation.order = "YXZ";
    el.position.y = -0.27;
    sh.add(el);
    el.add(capsule(0.044, 0.16, kameez, -0.1));
    const hand = new THREE.Group();
    hand.position.y = -0.23;
    el.add(hand);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), skin);
    h.scale.set(0.75, 1.15, 0.55);
    h.position.y = -0.025;
    hand.add(h);
    return { sh, el, hand };
  };
  const L = arm(1);
  const R = arm(-1);
  return { root, body, chest, head, L, R };
}

/* ───────────── Component ───────────── */
export function CharacterScene() {
  const flowerTex = useTexture(A("/images/bakul-flower.png"));

  const { boy, girl, inHand, heroInHand } = useMemo(() => {
    const boyMats: Mats = {
      skin: rimMaterial("#3b2519", "#ffc070", 1.5, 2.2),
      top: rimMaterial("#0d0c0e", "#ffbd6b", 1.3, 2.2),
      pants: rimMaterial("#0b0b0d", "#ffb562", 1.0, 2.4),
      hair: rimMaterial("#070505", "#ffcf8a", 1.7, 2.0),
      shoe: rimMaterial("#8d877d", "#ffd7a0", 0.7),
    };
    const boy = buildBoy(boyMats);
    const skinG = rimMaterial("#4a3024", "#ffc070", 1.4, 2.2);
    const kameez = rimMaterial("#5a2a31", "#ffc07a", 1.4, 2.2);
    kameez.side = THREE.DoubleSide;
    const hijab = rimMaterial("#6e4f4c", "#ffd08f", 1.6, 2.0);
    hijab.side = THREE.DoubleSide;
    const pantsG = rimMaterial("#0d0b0c", "#ffb562", 0.9);
    const shoeG = rimMaterial("#141012", "#ffb562", 0.6);
    const girl = buildGirl(skinG, kameez, hijab, pantsG, shoeG);
    girl.root.position.set(...GIRL_POS);

    // flowers gathered in his left hand
    const fm = new THREE.MeshStandardMaterial({ map: flowerTex, alphaTest: 0.3, side: THREE.DoubleSide, emissive: "#fff2cc", emissiveIntensity: 0.35, emissiveMap: flowerTex });
    const fg = new THREE.PlaneGeometry(0.06, 0.06);
    const inHand: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(fg, fm);
      f.position.set((Math.random() - 0.5) * 0.05, -0.06 + (Math.random() - 0.5) * 0.03, 0.03 + (Math.random() - 0.5) * 0.03);
      f.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      f.visible = false;
      boy.lHand.add(f);
      inHand.push(f);
    }
    const heroInHand = new THREE.Mesh(fg, fm);
    heroInHand.position.set(0, -0.08, 0.02);
    boy.rHand.add(heroInHand);
    return { boy, girl, inHand, heroInHand };
  }, [flowerTex]);

  const look = useRef({ yaw: 0, pitch: 0 });
  const tmp = useRef(new THREE.Vector3());
  const tmp2 = useRef(new THREE.Vector3());
  const inv = useRef(new THREE.Matrix4());

  useFrame(() => {
    const inStory = xp.ui.phase === "story";
    const t = xp.t;
    const { pose, yaw, picked, holding } = boyPoseAt(t, inStory);
    applyBoyPose(boy, pose, yaw);
    // breathing
    boy.torso.scale.setScalar(1 + Math.sin(xp.at * 1.6) * 0.006);
    const inLeft = holding ? picked - 1 : picked;
    for (let i = 0; i < inHand.length; i++) inHand[i].visible = i < Math.min(inLeft, 6);
    heroInHand.visible = holding;
    boy.root.updateMatrixWorld(true);
    boy.rHand.getWorldPosition(xp.boyHand);
    boy.lHand.getWorldPosition(xp.boyHandL);

    // girl: quiet breathing, a gentle sway, eyes following him
    const g = girl;
    g.body.rotation.z = Math.sin(xp.at * 0.5) * 0.012;
    g.body.position.x = Math.sin(xp.at * 0.5) * 0.006;
    g.chest.scale.set(1, 1 + Math.sin(xp.at * 1.4) * 0.006, 1);
    g.root.updateMatrixWorld(true);
    boy.head.getWorldPosition(tmp.current);
    inv.current.copy(g.root.matrixWorld).invert();
    tmp2.current.copy(tmp.current).applyMatrix4(inv.current).sub(g.head.position);
    // root faces the boy's general direction
    const baseYaw = Math.atan2(BOY_POS[0] - GIRL_POS[0], BOY_POS[2] - GIRL_POS[2]) - 0.18;
    g.root.rotation.y = baseYaw;
    const wantYaw = THREE.MathUtils.clamp(Math.atan2(tmp2.current.x, tmp2.current.z), -0.7, 0.7);
    const wantPitch = THREE.MathUtils.clamp(-Math.atan2(tmp2.current.y, Math.hypot(tmp2.current.x, tmp2.current.z)), -0.2, 0.5);
    look.current.yaw = lerp(look.current.yaw, wantYaw, 0.04);
    look.current.pitch = lerp(look.current.pitch, wantPitch, 0.04);
    g.head.rotation.set(look.current.pitch, look.current.yaw, -0.09);
    // hands: softly clasped; she lifts one hand as the light reaches her
    const reach = inStory ? range(t, 31, 33.5) * (1 - range(t, 37, 39.5)) : 0;
    g.L.sh.rotation.set(-0.2, 0, 0.06);
    g.L.el.rotation.set(-1.15, -0.8, 0);
    g.R.sh.rotation.set(lerp(-0.2, -0.95, reach), 0, lerp(-0.06, -0.02, reach));
    g.R.el.rotation.set(lerp(-1.15, -0.7, reach), lerp(0.8, 0.15, reach), 0);
    g.chest.getWorldPosition(xp.girlChest);
    xp.girlChest.y += 1.18;
  });

  return (
    <group>
      <primitive object={boy.root} />
      <primitive object={girl.root} />
    </group>
  );
}
