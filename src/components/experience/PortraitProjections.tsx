"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { xp } from "@/lib/store";
import { MIRROR_BOY_PHOTO, T } from "@/lib/constants";
import { GLSL_NOISE, range, portraitLayout } from "@/lib/animationConfig";
import type { LoadedImage } from "@/lib/particleUtils";

/**
 * 2.5D layered portraits. Each photo is split into three depth layers
 * (soft back glow, the person, and a light front haze) and materialises
 * out of the particles with a golden dissolve edge — never a flat photo
 * simply placed on screen.
 */
function makeMat(tex: THREE.Texture, mirror: boolean, layer: 0 | 1 | 2, seed: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTex: { value: tex },
      uP: { value: 0 },
      uTime: { value: 0 },
      uSeed: { value: seed },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE}
      uniform sampler2D uTex; uniform float uP, uTime, uSeed; varying vec2 vUv;
      void main(){
        vec2 uv = vUv;
        ${mirror ? "uv.x = 1.0 - uv.x;" : ""}
        
        vec4 tx = texture2D(uTex, uv);
        ${layer === 0 ? `
        float blurA = 0.0;
        for (int k = 0; k < 8; k++) {
          float ang = float(k) * 0.785;
          blurA += texture2D(uTex, uv + vec2(cos(ang), sin(ang)) * 0.035).a;
        }
        tx.a = blurA / 8.0;` : ""}
        float edgeV = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x) * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.97, vUv.y);
        tx.a *= edgeV;
        float n = snoise3(vec3(vUv * 5.0, uSeed + uTime * 0.05)) * 0.5 + 0.5;
        n = n * 0.75 + (1.0 - vUv.y) * 0.25;
        float th = uP * 1.25 - 0.12;
        float vis = smoothstep(th, th - 0.08, n);
        float edge = smoothstep(0.07, 0.0, abs(n - th)) * step(0.02, uP) * step(uP, 0.98);
        vec3 col;
        float a;
        ${
          layer === 0
            ? `col = vec3(1.0, 0.8, 0.5) * 1.1; a = tx.a * 0.16 * vis;`
            : layer === 1
              ? `col = tx.rgb * vec3(1.05, 1.0, 0.92) + vec3(0.06, 0.04, 0.0);
                 col = mix(col, vec3(1.0, 0.85, 0.6), 0.08);
                 a = tx.a * vis;`
              : `col = vec3(1.0, 0.9, 0.7); a = tx.a * 0.10 * vis * (0.6 + 0.4 * sin(uTime * 0.7 + vUv.y * 6.0));`
        }
        col += vec3(1.0, 0.75, 0.4) * edge * 2.2 * tx.a;
        a = max(a, edge * tx.a * 0.9);
        if (a < 0.003) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

function usePortraitTexture(img: LoadedImage) {
  return useMemo(() => {
    const t = img.img instanceof HTMLImageElement ? new THREE.Texture(img.img) : new THREE.CanvasTexture(img.img);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }, [img]);
}

export function PortraitProjections({
  boyImg,
  girlImg,
  particleMat,
}: {
  boyImg: LoadedImage;
  girlImg: LoadedImage;
  particleMat: THREE.ShaderMaterial;
}) {
  const boyTex = usePortraitTexture(boyImg);
  const girlTex = usePortraitTexture(girlImg);
  const mirrorBoy = MIRROR_BOY_PHOTO && !boyImg.isPlaceholder;

  const mats = useMemo(
    () => ({
      girl: [0, 1, 2].map((l) => makeMat(girlTex, false, l as 0 | 1 | 2, 1.7)),
      boy: [0, 1, 2].map((l) => makeMat(boyTex, mirrorBoy, l as 0 | 1 | 2, 4.3)),
    }),
    [girlTex, boyTex, mirrorBoy],
  );

  const girlG = useRef<THREE.Group>(null);
  const boyG = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = xp.ui.phase === "story" ? xp.t : 0;
    const L = portraitLayout(xp.aspect);
    // girl first, he follows a moment later
    const pg = range(t, T.photoIn, T.photoIn + 2.6) * (1 - range(t, T.photoOut, T.photoOut + 1.8));
    const pb = range(t, T.photoIn + 0.7, T.photoIn + 3.3) * (1 - range(t, T.photoOut + 0.3, T.photoOut + 2.1));
    particleMat.uniforms.uPhoto0.value = pg;
    particleMat.uniforms.uPhoto1.value = pb;
    const cam = state.camera;
    const apply = (g: THREE.Group | null, ms: THREE.ShaderMaterial[], p: number, pos: THREE.Vector3, aspect: number) => {
      if (!g) return;
      g.visible = p > 0.001 && !(xp as unknown as { hidePhotos?: boolean }).hidePhotos;
      if (!g.visible) return;
      g.position.copy(pos);
      g.scale.set(L.scale * aspect, L.scale, 1);
      // turn slightly toward the camera for a gentle 3D parallax between layers
      const yaw = Math.atan2(cam.position.x - pos.x, cam.position.z - pos.z) * 0.6;
      g.rotation.set(0, yaw, 0);
      ms.forEach((m) => {
        m.uniforms.uP.value = p;
        m.uniforms.uTime.value = xp.at;
      });
    };
    apply(girlG.current, mats.girl, pg, L.girl, girlImg.aspect);
    apply(boyG.current, mats.boy, pb, L.boy, boyImg.aspect);
  });

  const plane = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const layers = (ms: THREE.ShaderMaterial[]) => (
    <>
      <mesh geometry={plane} material={ms[0]} position-z={-0.12} scale={1.04} renderOrder={2} />
      <mesh geometry={plane} material={ms[1]} position-z={0} renderOrder={3} />
      <mesh geometry={plane} material={ms[2]} position-z={0.1} scale={1.02} renderOrder={4} />
    </>
  );

  return (
    <>
      <group ref={girlG} visible={false}>
        {layers(mats.girl)}
      </group>
      <group ref={boyG} visible={false}>
        {layers(mats.boy)}
      </group>
    </>
  );
}
