"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { xp } from "@/lib/store";

const POOL = 900;
const state = {
  pos: new Float32Array(POOL * 3),
  vel: new Float32Array(POOL * 3),
  life: new Float32Array(POOL), // remaining life, seconds
  max: new Float32Array(POOL),
  cursor: 0,
};

/** Dissolve something into tiny golden particles at a world position. */
export function burst(at: THREE.Vector3, n = 40, spread = 1) {
  for (let k = 0; k < n; k++) {
    const i = state.cursor;
    state.cursor = (state.cursor + 1) % POOL;
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const sp = (0.25 + Math.random() * 0.75) * spread;
    state.pos.set([at.x, at.y, at.z], i * 3);
    state.vel.set([Math.cos(a) * s * sp, Math.abs(u) * sp * 0.8 + 0.25, Math.sin(a) * s * sp], i * 3);
    const l = 1.2 + Math.random() * 1.4;
    state.life[i] = l;
    state.max[i] = l;
  }
}

export function BurstSystem() {
  const { geo, mat, lifeAttr } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(state.pos, 3).setUsage(THREE.DynamicDrawUsage));
    const lifeAttr = new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aLife", lifeAttr);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uPixel: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute float aLife; uniform float uPixel; varying float vL;
        void main(){
          vL = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aLife > 0.0 ? (0.03 + 0.03 * aLife) * uPixel / -mv.z : 0.0;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vL;
        void main(){
          if (vL <= 0.0) discard;
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d); a = a * a * min(1.0, vL * 1.5);
          gl_FragColor = vec4(vec3(1.0, 0.85, 0.55) * 1.8 * a, a);
        }
      `,
    });
    return { geo, mat, lifeAttr };
  }, []);

  useFrame((s, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05) * Math.max(0.15, xp.ambientSpeed);
    mat.uniforms.uPixel.value = s.size.height * s.viewport.dpr * 0.9;
    const L = lifeAttr.array as Float32Array;
    let any = false;
    for (let i = 0; i < POOL; i++) {
      if (state.life[i] <= 0) {
        L[i] = 0;
        continue;
      }
      any = true;
      state.life[i] -= dt;
      const j = i * 3;
      state.vel[j] *= 0.985;
      state.vel[j + 2] *= 0.985;
      state.vel[j + 1] = state.vel[j + 1] * 0.985 + 0.05 * dt; // light rises
      state.pos[j] += state.vel[j] * dt;
      state.pos[j + 1] += state.vel[j + 1] * dt;
      state.pos[j + 2] += state.vel[j + 2] * dt;
      L[i] = Math.max(0, state.life[i] / state.max[i]);
    }
    if (any) {
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      lifeAttr.needsUpdate = true;
    }
  });

  return <points geometry={geo} material={mat} frustumCulled={false} />;
}
