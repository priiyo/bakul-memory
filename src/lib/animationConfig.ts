import * as THREE from "three";
import { VOID_Y } from "./constants";

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const smoother = (x: number) => {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
/** 0→1 between a and b, smoothed */
export const range = (t: number, a: number, b: number) => smooth((t - a) / (b - a));
/** fades in a→b, holds, fades out c→d */
export const window4 = (t: number, a: number, b: number, c: number, d: number) =>
  range(t, a, b) * (1 - range(t, c, d));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* ───────── Camera track ───────── */
type Key = { t: number; pos: [number, number, number]; look: [number, number, number] };

const V = VOID_Y;
export const VOID_TRACK: Key[] = [
  { t: -1, pos: [0, V, 8], look: [0, V, -10] },
  { t: 0, pos: [0, V, 8], look: [0, V, -10] },
  { t: 3, pos: [0, V + 0.2, 2], look: [0, V, -14] },
  { t: 6.5, pos: [0.3, V, -8], look: [0, V - 0.2, -24] },
  { t: 9.4, pos: [0, V, -17], look: [0, V, -30] },
  { t: 10, pos: [0, V, -18], look: [0, V, -30] },
];

export const WORLD_TRACK: Key[] = [
  { t: 8, pos: [7.5, 9.2, 20], look: [0, 4.4, -2] },
  { t: 9.3, pos: [7, 8.5, 19], look: [0, 4.2, -2] },
  { t: 14.5, pos: [4, 4.4, 13], look: [0, 3.2, -1.5] },
  { t: 19.5, pos: [1.7, 2.0, 8.2], look: [-0.2, 1.2, 0.4] },
  { t: 23, pos: [2.9, 1.45, 5.7], look: [0.45, 0.72, 0.8] },
  { t: 27, pos: [2.3, 1.6, 6.0], look: [0.2, 1.0, 0.6] },
  { t: 31, pos: [0.7, 1.75, 6.6], look: [-0.4, 1.3, 0.4] },
  { t: 35, pos: [-0.3, 1.9, 6.6], look: [-0.5, 1.6, 0.3] },
  { t: 39, pos: [-0.2, 2.85, 9.2], look: [-0.15, 2.75, 1.6] },
  { t: 45, pos: [0.35, 2.95, 9.6], look: [-0.1, 2.8, 1.6] },
  { t: 50, pos: [0, 3.3, 11.8], look: [-0.15, 2.8, 1] },
  { t: 58, pos: [0, 4.0, 16], look: [0, 2.7, -0.5] },
  { t: 66, pos: [0, 5.0, 21], look: [0, 3.1, -1] },
  { t: 80, pos: [0, 5.4, 22.5], look: [0, 3.2, -1] },
];

const tmpA = new THREE.Vector3();
function catmull(p0: number, p1: number, p2: number, p3: number, u: number) {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

export function sampleTrack(track: Key[], t: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  if (t <= track[0].t) {
    outPos.set(...track[0].pos);
    outLook.set(...track[0].look);
    return;
  }
  const last = track[track.length - 1];
  if (t >= last.t) {
    outPos.set(...last.pos);
    outLook.set(...last.look);
    return;
  }
  let i = 0;
  while (i < track.length - 2 && track[i + 1].t < t) i++;
  const k0 = track[Math.max(0, i - 1)];
  const k1 = track[i];
  const k2 = track[i + 1];
  const k3 = track[Math.min(track.length - 1, i + 2)];
  // ease inside each segment for a soft, cinematic glide
  const raw = (t - k1.t) / (k2.t - k1.t);
  const u = raw * raw * (3 - 2 * raw) * 0.55 + raw * 0.45;
  for (let a = 0; a < 3; a++) {
    tmpA.setComponent(a, catmull(k0.pos[a], k1.pos[a], k2.pos[a], k3.pos[a], u));
  }
  outPos.copy(tmpA);
  for (let a = 0; a < 3; a++) {
    tmpA.setComponent(a, catmull(k0.look[a], k1.look[a], k2.look[a], k3.look[a], u));
  }
  outLook.copy(tmpA);
}

/** Wind direction & strength at a given ambient time (shared by all systems). */
export function windAt(at: number, gust: number) {
  const s = 0.55 + 0.25 * Math.sin(at * 0.21) + 0.15 * Math.sin(at * 0.67 + 1.3) + gust * 1.4;
  return { x: 0.8 * s, z: 0.35 * s, strength: s };
}

/** Shared GLSL helpers */
export const GLSL_NOISE = /* glsl */ `
vec3 hash33(vec3 p){
  p = fract(p * vec3(.1031,.1030,.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0;
}
float snoise3(vec3 p){
  vec3 i = floor(p); vec3 f = fract(p);
  vec3 u = f*f*(3.0-2.0*f);
  return mix(mix(mix(dot(hash33(i+vec3(0,0,0)),f-vec3(0,0,0)),dot(hash33(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),
                 mix(dot(hash33(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(hash33(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
             mix(mix(dot(hash33(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(hash33(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),
                 mix(dot(hash33(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(hash33(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);
}
vec3 noiseVec(vec3 p){
  return vec3(snoise3(p), snoise3(p + vec3(31.4, 17.2, 9.7)), snoise3(p + vec3(-12.3, 45.1, 27.8)));
}
// push a point away from the pointer ray
vec3 pointerPush(vec3 p, vec3 ro, vec3 rd, float radius, float strength){
  vec3 op = p - ro;
  float along = dot(op, rd);
  vec3 closest = ro + rd * along;
  vec3 away = p - closest;
  float d = length(away);
  float f = smoothstep(radius, 0.0, d) * strength;
  return p + (d > 1e-4 ? away / d : vec3(0.0,1.0,0.0)) * f;
}
`;

/** Where the two photo-portraits float in Scene 6 (adapts to tall phone screens). */
export function portraitLayout(aspect: number) {
  if (aspect < 0.8) {
    return {
      girl: new THREE.Vector3(-0.3, 4.3, 2.7),
      boy: new THREE.Vector3(0.3, 2.02, 2.7),
      scale: 2.3,
    };
  }
  return {
    girl: new THREE.Vector3(-1.45, 2.85, 2.4),
    boy: new THREE.Vector3(1.25, 2.85, 2.4),
    scale: 1.9,
  };
}

export const GRAND_CENTER = new THREE.Vector3(-0.15, 3.25, 2.3);
