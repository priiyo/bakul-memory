"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { xp } from "@/lib/store";
import { T, VOID_Y, A } from "@/lib/constants";
import { GLSL_NOISE, range, window4 } from "@/lib/animationConfig";
import { mulberry32 } from "@/lib/particleUtils";

/**
 * Scene 1 + Scene 2 — the dark void where the memory begins.
 * Particles drift in the dark (intro); after "Enter" they stream past the camera,
 * abstract clock rings turn, and the motes slowly become tiny glowing Bakul flowers.
 */
export function TimeTransition({ count }: { count: number }) {
  const flowerTex = useTexture(A("/images/bakul-flower.png"));
  const group = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);

  const { geo, mat } = useMemo(() => {
    const rnd = mulberry32(11);
    const pos = new Float32Array(count * 3);
    const rand = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 0.6 + Math.pow(rnd(), 0.7) * 7;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(a) * r * 0.75;
      pos[i * 3 + 2] = -rnd() * 70 + 10;
      rand.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aRand", new THREE.BufferAttribute(rand, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -25), 80);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTravel: { value: 0 },
        uReveal: { value: 0 },
        uFlower: { value: 0 },
        uFade: { value: 1 },
        uTex: { value: flowerTex },
        uPixel: { value: 1 },
        uRo: { value: new THREE.Vector3() },
        uRd: { value: new THREE.Vector3(0, 0, -1) },
        uPush: { value: 0 },
      },
      vertexShader: /* glsl */ `
        ${GLSL_NOISE}
        attribute vec4 aRand;
        uniform float uTime, uTravel, uReveal, uFlower, uPixel;
        uniform vec3 uRo, uRd; uniform float uPush;
        varying float vAlpha; varying float vFlower; varying float vRot; varying vec3 vCol;
        void main(){
          vec3 p = position;
          // stream toward the camera as time "passes"
          p.z = mod(p.z + uTravel * (0.7 + aRand.x * 0.6) + 60.0, 70.0) - 60.0;
          p += noiseVec(p * 0.15 + vec3(0.0, 0.0, uTime * 0.05)) * 0.6;
          vec4 world = modelMatrix * vec4(p, 1.0);
          world.xyz = pointerPush(world.xyz, uRo, uRd, 1.2, 0.6 * uPush);
          vec4 mv = viewMatrix * world;
          gl_Position = projectionMatrix * mv;
          float appear = smoothstep(aRand.y * 0.9, aRand.y * 0.9 + 0.1, uReveal);
          float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + aRand.z * 2.0) + aRand.w * 6.28);
          float near = smoothstep(0.2, 2.5, -mv.z) * (1.0 - smoothstep(30.0, 55.0, -mv.z));
          vFlower = smoothstep(aRand.z * 0.7, aRand.z * 0.7 + 0.3, uFlower);
          vAlpha = appear * twinkle * near;
          vRot = aRand.w * 6.28 + uTime * (aRand.x - 0.5);
          vCol = mix(vec3(1.0, 0.78, 0.45), vec3(1.0, 0.95, 0.82), aRand.x);
          float size = mix(0.05 + aRand.x * 0.07, 0.13 + aRand.x * 0.08, vFlower);
          gl_PointSize = size * uPixel / -mv.z;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform float uFade;
        varying float vAlpha; varying float vFlower; varying float vRot; varying vec3 vCol;
        void main(){
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          float dotA = smoothstep(0.5, 0.0, d);
          dotA = dotA * dotA;
          float c = cos(vRot), s = sin(vRot);
          vec2 ruv = mat2(c, -s, s, c) * uv + 0.5;
          vec4 f = texture2D(uTex, ruv);
          vec3 col = mix(vCol * 1.6 * dotA, f.rgb * 1.5 + vCol * 0.25 * dotA, vFlower);
          float a = mix(dotA, max(f.a, dotA * 0.35), vFlower) * vAlpha * uFade;
          if (a < 0.003) discard;
          gl_FragColor = vec4(col * a, a);
        }
      `,
    });
    return { geo, mat };
  }, [count, flowerTex]);

  useFrame((state) => {
    const phase = xp.ui.phase;
    const t = phase === "story" ? xp.t : 0;
    const visible = phase !== "story" || t < T.flashPeak + 0.2;
    if (group.current) group.current.visible = visible;
    if (!visible) return;
    const u = mat.uniforms;
    u.uTime.value = xp.wall;
    u.uPixel.value = state.size.height * state.viewport.dpr * 0.9;
    // travel: slow drift in intro, accelerating through time, easing out near the end
    const intro = phase === "story" ? 0 : xp.wall - xp.introStart;
    const travel = phase === "story" ? t * 2.2 + Math.pow(range(t, 0, 7), 1.5) * 26 : 0;
    u.uTravel.value = travel + xp.wall * 0.4;
    u.uReveal.value = phase === "story" ? 1 : range(intro, 0.3, 6.5);
    u.uFlower.value = range(t, 3.2, 7.5);
    u.uFade.value = phase === "story" ? 1 - range(t, T.flashStart + 0.3, T.flashPeak) * 0.7 : 1;
    u.uRo.value.copy(xp.rayOrigin);
    u.uRd.value.copy(xp.rayDir);
    u.uPush.value = xp.push;

    if (rings.current) {
      const ra = window4(t, 1.0, 3.0, 6.8, 8.6);
      rings.current.visible = ra > 0.001;
      rings.current.children.forEach((ch, i) => {
        ch.rotation.z = xp.wall * (i % 2 ? -0.12 : 0.08) * (1 + i * 0.3) + t * (i % 2 ? -0.4 : 0.3);
        const m = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial | THREE.PointsMaterial;
        m.opacity = ra * (i === 3 ? 0.9 : 0.32);
      });
    }
    if (glow.current) {
      const m = glow.current.material as THREE.MeshBasicMaterial;
      const g = phase === "story" ? 0.32 + range(t, 7.2, 9.3) * 0.6 : range(intro, 0.5, 7) * 0.32;
      m.opacity = g;
      glow.current.scale.setScalar(16 + (phase === "story" ? range(t, 6.5, 9.3) * 14 : 0));
      glow.current.position.z = phase === "story" ? -30 + range(t, 0, 9) * 5 : -24;
    }
  });

  const tickGeo = useMemo(() => {
    const n = 60;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = i % 5 === 0 ? 3.55 : 3.45;
      p.set([Math.cos(a) * r, Math.sin(a) * r, 0], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, []);

  return (
    <group ref={group} position={[0, VOID_Y, 0]}>
      <points geometry={geo} material={mat} frustumCulled={false} />
      <mesh ref={glow} position={[0, 0, -24]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={useTexture(A("/images/glow.png"))}
          color={"#ffcf8a"}
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {/* abstract clock: thin turning rings + minute marks, never a literal clock face */}
      <group ref={rings} position={[0, 0, -9]}>
        {[2.4, 3.0, 4.1].map((r, i) => (
          <mesh key={r} rotation={[0, 0, i]}>
            <torusGeometry args={[r, 0.006 + i * 0.002, 6, 160, Math.PI * (1.2 + i * 0.35)]} />
            <meshBasicMaterial color="#f3c98b" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        ))}
        <points geometry={tickGeo}>
          <pointsMaterial color="#ffe2b0" size={0.05} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
      </group>
    </group>
  );
}
