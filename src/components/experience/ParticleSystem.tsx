"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { xp } from "@/lib/store";
import { BOY_POS, GIRL_POS } from "@/lib/constants";
import { GLSL_NOISE, GRAND_CENTER } from "@/lib/animationConfig";
import { bakulPoint, mulberry32, quadBezier } from "@/lib/particleUtils";

/**
 * Scenes 5 & 6 — the heart of the piece.
 * A single GPU particle system that morphs through the memory:
 *   emerge from the flower in his hand → swirl around him → stream toward her
 *   → bloom into small Bakul flowers → gather into one great Bakul flower
 *   with a flowing arc of flowers joining the two of them → settle like dust.
 * Every particle carries its own delay, noise and velocity, so nothing moves in lockstep.
 */

function buildGeometry(N: number): THREE.BufferGeometry {
  const rnd = mulberry32(2024);
  const aRand = new Float32Array(N * 4);
  const aU = new Float32Array(N);
  const aBridge = new Float32Array(N * 3);
  const aFlowers = new Float32Array(N * 3);
  const aGrand = new Float32Array(N * 3);

  const A = new THREE.Vector3(BOY_POS[0] - 0.15, 1.05, BOY_POS[2] + 0.05);
  const B = new THREE.Vector3(GIRL_POS[0] + 0.2, 1.22, GIRL_POS[2] + 0.12);
  const C = new THREE.Vector3((A.x + B.x) / 2, 2.35, (A.z + B.z) / 2 + 0.45);
  const lowA = new THREE.Vector3(BOY_POS[0] - 0.2, 1.0, BOY_POS[2] + 0.1);
  const lowB = new THREE.Vector3(GIRL_POS[0] + 0.25, 1.15, GIRL_POS[2] + 0.15);
  const lowC = new THREE.Vector3((lowA.x + lowB.x) / 2, 1.75, (lowA.z + lowB.z) / 2 + 0.6);
  const p = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const FLOWERS = 11;
  const ARC_FLOWERS = 26;

  for (let i = 0; i < N; i++) {
    aRand.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    // a ribbon of light from him to her
    const u = rnd();
    aU[i] = u;
    quadBezier(A, C, B, u, p);
    quadBezier(A, C, B, Math.min(1, u + 0.01), p2);
    tangent.copy(p2).sub(p).normalize();
    side.crossVectors(tangent, up).normalize();
    const ang = u * 18 + rnd() * 6.28;
    const rad = 0.03 + Math.pow(rnd(), 2) * 0.09;
    p.addScaledVector(side, Math.cos(ang) * rad).addScaledVector(up, Math.sin(ang) * rad);
    aBridge.set([p.x, p.y, p.z], i * 3);

    // delicate flowers blooming along the ribbon
    const fk = Math.min(FLOWERS - 1, Math.floor(u * FLOWERS));
    const fu = (fk + 0.5) / FLOWERS;
    quadBezier(A, C, B, fu, p);
    const fr = 0.13 + ((fk * 37) % 7) * 0.014;
    const [fx, fy] = bakulPoint(rnd, fr);
    const tilt = fk * 0.6;
    aFlowers.set([p.x + fx * Math.cos(tilt) * 0.9, p.y + fy, p.z + fx * Math.sin(tilt) * 0.5], i * 3);

    // one great Bakul flower above them + an arc of small flowers joining them
    if (rnd() < 0.62) {
      const [gx, gy] = bakulPoint(rnd, 1.15, 18, 0.24);
      aGrand.set([GRAND_CENTER.x + gx, GRAND_CENTER.y + gy, GRAND_CENTER.z + (rnd() - 0.5) * 0.06], i * 3);
    } else {
      const k = Math.floor(rnd() * ARC_FLOWERS);
      const au = (k + 0.5) / ARC_FLOWERS;
      quadBezier(lowA, lowC, lowB, au, p);
      const [ax, ay] = bakulPoint(rnd, 0.045 + (k % 3) * 0.012);
      aGrand.set([p.x + ax, p.y + ay, p.z + ax * 0.3], i * 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 4));
  geo.setAttribute("aU", new THREE.BufferAttribute(aU, 1));
  geo.setAttribute("aBridge", new THREE.BufferAttribute(aBridge, 3));
  geo.setAttribute("aFlowers", new THREE.BufferAttribute(aFlowers, 3));
  geo.setAttribute("aGrand", new THREE.BufferAttribute(aGrand, 3));
  return geo;
}

const vertex = /* glsl */ `
${GLSL_NOISE}
attribute vec4 aRand; attribute float aU; attribute vec3 aBridge; attribute vec3 aFlowers; attribute vec3 aGrand;
uniform float uT, uTime, uPixel, uPush;
uniform vec3 uHand, uBoyC, uRo, uRd, uWind;
varying vec3 vCol; varying float vA;

float st(float t, float a, float b){ return smoothstep(a, b, t); }

void main(){
  float t = uT;
  float d = aRand.x;

  // S0 — emerge from the picked flower
  vec3 dir = normalize(aRand.yzw - 0.5 + 1e-3);
  float grow = st(t, 25.5, 27.2);
  vec3 pos = uHand + dir * (0.02 + grow * (0.12 + aRand.z * 0.22));

  // S1 — swirl gently around him
  float ang = aRand.y * 6.2832 + t * (0.7 + aRand.z * 0.6);
  float rad = 0.32 + aRand.z * 0.5;
  vec3 s1 = uBoyC + vec3(cos(ang) * rad, 0.15 + aRand.w * 1.35 + sin(t * 0.7 + d * 6.0) * 0.12 - 0.6, sin(ang) * rad);
  float e1 = st(t, 26.2 + d * 0.8, 28.3 + d * 0.8);
  pos = mix(pos, s1, e1);

  // S2 — a stream of light travelling toward her
  float e2 = st(t, 29.2 + aU * 1.5 + d * 0.4, 31.2 + aU * 1.5 + d * 0.4);
  vec3 s2 = aBridge + vec3(0.0, sin(t * 1.3 + aU * 12.0) * 0.03, 0.0);
  pos = mix(pos, s2, e2);

  // S3 — blooming into small Bakul flowers along the bridge
  float e3 = st(t, 32.6 + aU * 1.0, 34.6 + aU * 1.0);
  pos = mix(pos, aFlowers, e3);

  // S4 — one great flower and a flowing arc between them
  float e5 = st(t, 38.6 + d * 1.8, 42.0 + d * 1.8);
  vec3 g = aGrand;
  float rot = (t - 40.0) * 0.04;
  vec2 rel = g.xy - vec2(${GRAND_CENTER.x.toFixed(3)}, ${GRAND_CENTER.y.toFixed(3)});
  float isGrand = step(length(rel), 1.3) * step(1.7, g.y);
  rel = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * rel;
  g.xy = mix(g.xy, vec2(${GRAND_CENTER.x.toFixed(3)}, ${GRAND_CENTER.y.toFixed(3)}) + rel, isGrand);
  pos = mix(pos, g, e5);

  // S5 — everything slows and drifts down like golden dust
  float e6 = st(t, 50.5 + d * 2.0, 55.0 + d * 2.0);
  float fall = max(0.0, t - 50.5 - d * 2.0);
  vec3 settle = vec3(uWind.x * 0.05 * fall, -fall * (0.03 + aRand.y * 0.05), uWind.z * 0.05 * fall);
  settle += noiseVec(pos * 0.6 + vec3(t * 0.03)) * 0.25 * e6;
  pos += settle * e6;
  pos.y = max(pos.y, 0.02);

  // organic in-between motion: strongest while travelling between shapes
  float travel = e1 * (1.0 - e1) + e2 * (1.0 - e2) + e3 * (1.0 - e3) + e5 * (1.0 - e5);
  float amp = 0.012 + travel * 1.1 + (1.0 - e2) * e1 * 0.06;
  pos += noiseVec(pos * 1.4 + vec3(0.0, uTime * 0.25, d * 4.0)) * amp;

  pos = pointerPush(pos, uRo, uRd, 0.32, 0.22 * uPush);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  vec3 gold = vec3(1.0, 0.8, 0.48) * 1.6;
  vec3 cream = vec3(1.0, 0.95, 0.82) * 1.12;
  vec3 col = mix(gold, cream, e3);
  col = mix(col, mix(cream, gold, step(0.6, aRand.w)), e5);
  col *= 0.85 + 0.15 * sin(uTime * 2.0 + aRand.y * 40.0);
  vCol = col;

  // only a few motes rise from the flower at first; the rest join as the stream forms
  float early = st(t, 25.45 + d * 0.5, 25.9 + d * 0.5);
  float later = st(t, 28.6 + aU * 2.2, 29.8 + aU * 2.2);
  float appear = mix(early, later, step(0.22, aRand.w));
  appear *= mix(0.55, 1.0, e2) * mix(1.0, 0.75, e3 * (1.0 - e5));
  appear *= 1.0 - st(t, 56.0, 66.0) * 0.75;
  vA = appear;

  float size = (0.016 + aRand.z * 0.016) * mix(1.0, 0.7, e3 * (1.0 - e5));
  size *= 1.0 + e6 * 0.4;
  gl_PointSize = size * uPixel / -mv.z;
}
`;

const fragment = /* glsl */ `
varying vec3 vCol; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  a = a * a * vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol, a);
}
`;

export function ParticleSystem({ count }: { count: number }) {
  const geo = useMemo(() => buildGeometry(count), [count]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          uT: { value: 0 },
          uTime: { value: 0 },
          uPixel: { value: 800 },
          uPush: { value: 0 },
          uHand: { value: new THREE.Vector3() },
          uBoyC: { value: new THREE.Vector3(BOY_POS[0], 1.0, BOY_POS[2]) },
          uRo: { value: new THREE.Vector3() },
          uRd: { value: new THREE.Vector3() },
          uWind: { value: new THREE.Vector3(0.8, 0, 0.35) },
        },
      }),
    [],
  );

  useFrame((state) => {
    const u = mat.uniforms;
    u.uT.value = xp.ui.phase === "story" ? xp.t : 0;
    u.uTime.value = xp.at;
    u.uPixel.value = state.camera.projectionMatrix.elements[5] * state.size.height * state.viewport.dpr * 0.5;
    if (xp.t < 27.3) u.uHand.value.copy(xp.boyHand);
    u.uRo.value.copy(xp.rayOrigin);
    u.uRd.value.copy(xp.rayDir);
    u.uPush.value = xp.push;
  });

  return <points geometry={geo} material={mat} frustumCulled={false} />;
}
