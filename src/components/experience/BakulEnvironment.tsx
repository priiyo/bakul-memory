"use client";
import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { xp } from "@/lib/store";
import { SUN_POS, TREE_POS, A } from "@/lib/constants";
import { addWind } from "@/lib/materials";
import { mulberry32 } from "@/lib/particleUtils";
import { GLSL_NOISE } from "@/lib/animationConfig";
import type { QualitySettings } from "@/hooks/useResponsiveQuality";

const SUN_DIR = new THREE.Vector3(...SUN_POS).normalize();

/* ───────────── Sky dome ───────────── */
function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uSun: { value: SUN_DIR.clone() }, uTime: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uSun; varying vec3 vDir;
          void main(){
            float h = vDir.y;
            vec3 top = vec3(0.62, 0.74, 0.82);
            vec3 mid = vec3(0.97, 0.9, 0.74);
            vec3 hor = vec3(0.96, 0.72, 0.43);
            vec3 col = mix(hor, mid, smoothstep(-0.02, 0.18, h));
            col = mix(col, top, smoothstep(0.2, 0.85, h));
            float s = max(dot(vDir, uSun), 0.0);
            col += vec3(1.0, 0.78, 0.45) * pow(s, 8.0) * 0.55 + vec3(1.0, 0.9, 0.7) * pow(s, 90.0) * 1.6;
            col = mix(col, vec3(0.55, 0.45, 0.3), smoothstep(0.0, -0.3, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  );
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[150, 32, 16]} />
    </mesh>
  );
}

/* ───────────── Ground: grass, the real brick path, and the tree bed curb ───────────── */
function Ground({ shadows }: { shadows: boolean }) {
  const [grass, brick] = useTexture([A("/images/grass.jpg"), A("/images/ground-brick.jpg")]);
  useMemo(() => {
    grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
    grass.repeat.set(60, 60);
    grass.colorSpace = THREE.SRGBColorSpace;
    brick.wrapS = brick.wrapT = THREE.MirroredRepeatWrapping;
    brick.colorSpace = THREE.SRGBColorSpace;
    brick.anisotropy = 4;
  }, [grass, brick]);

  const pathBrick = useMemo(() => {
    const t = brick.clone();
    t.repeat.set(5, 8);
    t.needsUpdate = true;
    return t;
  }, [brick]);
  const curbBrick = useMemo(() => {
    const t = brick.clone();
    t.repeat.set(14, 0.4);
    t.needsUpdate = true;
    return t;
  }, [brick]);
  const topBrick = useMemo(() => {
    const t = brick.clone();
    t.repeat.set(3, 3);
    t.needsUpdate = true;
    return t;
  }, [brick]);

  const pathAlpha = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const g = c.getContext("2d")!;
    const gx = g.createLinearGradient(0, 0, 64, 0);
    gx.addColorStop(0, "#000");
    gx.addColorStop(0.12, "#fff");
    gx.addColorStop(0.88, "#fff");
    gx.addColorStop(1, "#000");
    g.fillStyle = gx;
    g.fillRect(0, 0, 64, 256);
    g.globalCompositeOperation = "multiply";
    const gy = g.createLinearGradient(0, 0, 0, 256);
    gy.addColorStop(0, "#000");
    gy.addColorStop(0.25, "#fff");
    gy.addColorStop(1, "#fff");
    g.fillStyle = gy;
    g.fillRect(0, 0, 64, 256);
    const t = new THREE.CanvasTexture(c);
    return t;
  }, []);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow={shadows}>
        <circleGeometry args={[120, 64]} />
        <meshStandardMaterial map={grass} color="#d8e0b0" roughness={1} />
      </mesh>
      {/* brick walkway (texture taken from the real ground that day) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, 4.4]} receiveShadow={shadows}>
        <planeGeometry args={[5.6, 11.5]} />
        <meshStandardMaterial map={pathBrick} alphaMap={pathAlpha} transparent color="#d9b8a8" roughness={0.95} depthWrite={false} />
      </mesh>
      {/* raised brick ring around the Bakul tree */}
      <group position={TREE_POS}>
        <mesh position-y={0.19} castShadow={shadows} receiveShadow={shadows}>
          <cylinderGeometry args={[1.72, 1.74, 0.38, 64, 1, true]} />
          <meshStandardMaterial map={curbBrick} color="#c9a090" roughness={0.95} />
        </mesh>
        <mesh position-y={0.381} rotation-x={-Math.PI / 2} receiveShadow={shadows}>
          <ringGeometry args={[1.28, 1.72, 64]} />
          <meshStandardMaterial map={topBrick} color="#d3ab98" roughness={0.95} />
        </mesh>
        <mesh position-y={0.3} rotation-x={-Math.PI / 2} receiveShadow={shadows}>
          <circleGeometry args={[1.3, 48]} />
          <meshStandardMaterial color="#5b4a33" roughness={1} />
        </mesh>
      </group>
    </group>
  );
}

/* ───────────── The real flowers they gathered, resting on the brick ring ───────────── */
function GatheredFlowers() {
  const tex = useTexture(A("/images/bakul-pile.png"));
  useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
  }, [tex]);
  return (
    <mesh position={[TREE_POS[0] + 1.05, 0.388, TREE_POS[2] + 1.15]} rotation={[-Math.PI / 2, 0, 0.5]}>
      <planeGeometry args={[0.38, 0.33]} />
      <meshStandardMaterial map={tex} transparent alphaTest={0.25} roughness={0.8} color="#fff6e8" />
    </mesh>
  );
}

/* ───────────── Distant park trees, hazy in the golden air ───────────── */
function DistantTrees() {
  const texs = useTexture([A("/images/far-tree-0.png"), A("/images/far-tree-1.png"), A("/images/far-tree-2.png")]);
  const items = useMemo(() => {
    const rnd = mulberry32(5);
    const arr: { p: [number, number, number]; s: number; k: number; c: string; ry: number }[] = [];
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 30 + rnd() * 34;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 4;
      const s = 8 + rnd() * 10;
      const shade = 0.75 + rnd() * 0.25;
      const c = new THREE.Color(0.1 * shade, 0.19 * shade, 0.08 * shade).getStyle();
      arr.push({ p: [x, s * 0.5 - 0.2, z], s, k: i % 3, c, ry: Math.atan2(-x, -z + 6) });
    }
    return arr;
  }, []);
  return (
    <group>
      {items.map((it, i) => (
        <mesh key={i} position={it.p} rotation-y={it.ry + Math.PI}>
          <planeGeometry args={[it.s, it.s]} />
          <meshBasicMaterial map={texs[it.k]} color={it.c} transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────── Instanced grass tufts with wind ───────────── */
function Grass({ count }: { count: number }) {
  const { geo, mat, matrices } = useMemo(() => {
    const rnd = mulberry32(21);
    const blades = 5;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    let v = 0;
    for (let b = 0; b < blades; b++) {
      const h = 0.05 + rnd() * 0.07;
      const a = rnd() * Math.PI * 2;
      const lean = 0.05 + rnd() * 0.12;
      const ox = (rnd() - 0.5) * 0.08;
      const oz = (rnd() - 0.5) * 0.08;
      const w = 0.012 + rnd() * 0.01;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const segs = 3;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const ww = w * (1 - t * 0.9);
        const y = h * t;
        const off = lean * t * t;
        const px = ox + dx * off;
        const pz = oz + dz * off;
        pos.push(px - dz * ww, y, pz + dx * ww, px + dz * ww, y, pz - dx * ww);
        const c0 = [0.14 + t * 0.2, 0.3 + t * 0.3, 0.08 + t * 0.1];
        col.push(...c0, ...c0);
        if (s < segs) {
          idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
        v += 2;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), {
      amount: 0.06,
      freq: 1.6,
      heightWeight: true,
    });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const matrices: THREE.Matrix4[] = [];
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 20) {
      guard++;
      const r = 1.6 + Math.pow(rnd(), 0.6) * 22;
      const a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r + TREE_POS[0];
      const z = Math.sin(a) * r + TREE_POS[2];
      if (Math.abs(x) < 3.0 && z > -0.6 && z < 10.5) continue; // keep the walkway clear
      if (Math.hypot(x - TREE_POS[0], z - TREE_POS[2]) < 1.85) continue;
      const s = 0.5 + rnd() * 0.5;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2);
      m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.8 + rnd() * 0.6), s));
      matrices.push(m.clone());
      placed++;
    }
    return { geo, mat, matrices };
  }, [count]);
  return (
    <instancedMesh
      ref={(r) => {
        if (r && !r.userData.init) {
          matrices.forEach((mm, i) => r.setMatrixAt(i, mm));
          r.instanceMatrix.needsUpdate = true;
          r.computeBoundingSphere();
          r.userData.init = true;
        }
      }}
      args={[geo, mat, matrices.length]}
      receiveShadow
    />
  );
}

/* ───────────── Volumetric light shafts through the canopy ───────────── */
function LightRays() {
  const group = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const rays = useMemo(() => {
    const rnd = mulberry32(8);
    return Array.from({ length: 7 }, (_, i) => ({
      x: TREE_POS[0] + (rnd() - 0.35) * 5.5,
      z: TREE_POS[2] + 0.6 + rnd() * 3.6,
      w: 0.35 + rnd() * 0.9,
      seed: rnd() * 10,
      i,
    }));
  }, []);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uIntensity: { value: 1 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv; varying float vSeed;
          attribute float aSeed;
          void main(){ vUv = uv; vSeed = 0.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
        `,
        fragmentShader: /* glsl */ `
          ${GLSL_NOISE}
          uniform float uTime, uIntensity; varying vec2 vUv;
          void main(){
            float edge = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
            edge = pow(edge, 1.6);
            float along = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
            float n = 0.6 + 0.4 * snoise3(vec3(vUv.x * 3.0, vUv.y * 1.5 - uTime * 0.05, uTime * 0.15));
            float a = edge * along * n * 0.3 * uIntensity;
            gl_FragColor = vec4(vec3(1.0, 0.82, 0.52) * a, a);
          }
        `,
      }),
    [],
  );
  useFrame(() => {
    mat.uniforms.uTime.value = xp.at;
    if (!group.current) return;
    const toCam = new THREE.Vector3();
    const xAxis = new THREE.Vector3();
    const zAxis = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    group.current.children.forEach((ch, i) => {
      const r = rays[i];
      toCam.copy(camera.position).sub(ch.position).normalize();
      xAxis.crossVectors(SUN_DIR, toCam).normalize();
      zAxis.crossVectors(xAxis, SUN_DIR).normalize();
      basis.makeBasis(xAxis, SUN_DIR, zAxis);
      ch.quaternion.setFromRotationMatrix(basis);
      const flick = 0.7 + 0.3 * Math.sin(xp.at * 0.4 + r.seed);
      ch.scale.set(r.w * (0.9 + 0.1 * flick), 1, 1);
    });
  });
  return (
    <group ref={group}>
      {rays.map((r) => {
        // position: centre of a shaft that starts in the canopy and lands on the ground
        const ground = new THREE.Vector3(r.x, 0, r.z);
        const center = ground.clone().addScaledVector(SUN_DIR, 3.2);
        return (
          <mesh key={r.i} position={center} material={mat} frustumCulled={false}>
            <planeGeometry args={[1, 6.8]} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ───────────── Floating golden dust ───────────── */
function Dust({ count }: { count: number }) {
  const { geo, mat } = useMemo(() => {
    const rnd = mulberry32(31);
    const p = new Float32Array(count * 3);
    const r = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      p.set([(rnd() - 0.5) * 16, rnd() * 7, (rnd() - 0.5) * 14 + 1], i * 3);
      r.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    geo.setAttribute("aRand", new THREE.BufferAttribute(r, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: 800 },
        uRo: { value: new THREE.Vector3() },
        uRd: { value: new THREE.Vector3() },
        uWind: { value: new THREE.Vector3() },
        uPush: { value: 0 },
      },
      vertexShader: /* glsl */ `
        ${GLSL_NOISE}
        attribute vec4 aRand; uniform float uTime, uPixel, uPush; uniform vec3 uRo, uRd, uWind;
        varying float vA;
        void main(){
          vec3 p = position;
          p += noiseVec(p * 0.25 + vec3(0.0, uTime * 0.05, aRand.x * 10.0)) * 0.9;
          p.xz += uWind.xz * sin(uTime * 0.2 + aRand.y * 6.0) * 0.4;
          p.y += sin(uTime * 0.3 + aRand.z * 6.28) * 0.25;
          p = pointerPush(p, uRo, uRd, 0.9, 0.5 * uPush);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.6 + aRand.w) + aRand.x * 30.0), 3.0)) * smoothstep(0.3, 1.5, -mv.z);
          gl_PointSize = (0.025 + aRand.y * 0.035) * uPixel / -mv.z;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d); a *= a * vA;
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a * 1.4, a);
        }
      `,
    });
    return { geo, mat };
  }, [count]);
  useFrame((state) => {
    const u = mat.uniforms;
    u.uTime.value = xp.at;
    u.uPixel.value = state.size.height * state.viewport.dpr * 0.9;
    u.uRo.value.copy(xp.rayOrigin);
    u.uRd.value.copy(xp.rayDir);
    u.uPush.value = xp.push;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

/* ───────────── Lights ───────────── */
function Lights({ q }: { q: QualitySettings }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0, 0.5);
    return o;
  }, []);
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={sun}
        position={[SUN_POS[0] * 1.6, SUN_POS[1] * 1.6, SUN_POS[2] * 1.6]}
        target={target}
        intensity={2.6}
        color="#ffd08f"
        castShadow={q.shadows}
        shadow-mapSize={[q.shadowSize, q.shadowSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-6}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-radius={4}
      />
      <hemisphereLight args={["#ffe9c7", "#4c5a33", 0.6]} />
      <directionalLight position={[3, 4, 12]} intensity={0.22} color="#ffd9b0" />
      <ambientLight intensity={0.12} color="#ffe2b8" />
    </>
  );
}

export function BakulEnvironment({ q, children }: { q: QualitySettings; children?: React.ReactNode }) {
  return (
    <>
      <Sky />
      <Lights q={q} />
      <Ground shadows={q.shadows} />
      <GatheredFlowers />
      <DistantTrees />
      {q.grass > 0 && <Grass count={Math.round(q.grass * 0.35)} />}
      <LightRays />
      <Dust count={q.dust} />
      {children}
    </>
  );
}
