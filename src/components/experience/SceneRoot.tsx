"use client";
import { Suspense, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, Bloom, Vignette, Noise } from "@react-three/postprocessing";
import * as THREE from "three";
import { xp, setUI } from "@/lib/store";
import { END_AT, T } from "@/lib/constants";
import { sharedUniforms } from "@/lib/materials";
import { windAt } from "@/lib/animationConfig";
import type { QualitySettings } from "@/hooks/useResponsiveQuality";
import { CameraRig } from "./CameraRig";
import { TimeTransition } from "./TimeTransition";
import { BakulEnvironment } from "./BakulEnvironment";
import { BakulTree } from "./BakulTree";
import { FallingFlowers } from "./FallingFlowers";
import { CharacterScene } from "./CharacterScene";
import { ParticleSystem } from "./ParticleSystem";
import { BurstSystem } from "./BurstSystem";
import { FlowerStream } from "./FlowerStream";

/** The story clock. Everything else reads from it, so scrubbing and replay are always consistent. */
function Clock() {
  const lastPick = useRef(-1);
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    xp.wall += dt;
    const memory = xp.ui.memoryMode;
    xp.speed += ((memory ? 0 : 1) - xp.speed) * Math.min(1, dt * 3);
    xp.ambientSpeed += ((memory ? 0.12 : 1) - xp.ambientSpeed) * Math.min(1, dt * 3);
    xp.at += dt * xp.ambientSpeed;
    if (xp.ui.phase === "story") {
      xp.t += dt * xp.speed;
      if (!memory && Math.abs(xp.scrub) > 0.0005) {
        const step = xp.scrub * Math.min(1, dt * 6);
        xp.t = Math.max(0, Math.min(END_AT + 4, xp.t + step));
        xp.scrub -= step;
      }
      // a soft chime each time he picks a flower
      const sincePick = xp.t - T.pickCycleStart - 3.8;
      const k = Math.floor(sincePick / T.pickCycle);
      if (xp.t >= T.flashPeak && xp.t < T.pickCyclesEnd && k > lastPick.current && sincePick - k * T.pickCycle < 0.3) {
        lastPick.current = k;
        xp.onPick?.();
      }
      if (k < lastPick.current - 0) lastPick.current = k;
    }
    const wantPush = xp.wall - xp.pointerTime < 1.6 ? 1 : 0;
    xp.push += (wantPush - xp.push) * Math.min(1, dt * 2.5);
    xp.gust = Math.max(0, xp.gust - dt * 0.6);
    sharedUniforms.uTime.value = xp.at;
    sharedUniforms.uGust.value = xp.gust;
    const w = windAt(xp.at, xp.gust);
    sharedUniforms.uWind.value.set(w.x, 0, w.z);
  });
  return null;
}

/** Shows the void or the world, never both, so the GPU only draws what is on screen. */
function WorldSwitch({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const { scene } = useThree();
  useFrame(() => {
    const inWorld = xp.ui.phase === "story" && xp.t >= T.flashPeak - 0.05;
    if (g.current) g.current.visible = inWorld;
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = inWorld ? 0.0085 : 0;
    scene.background = inWorld ? null : VOID_BG;
  });
  return <group ref={g}>{children}</group>;
}
const VOID_BG = new THREE.Color("#07060a");

export function SceneRoot({ q, onParticlesReady }: { q: QualitySettings; onParticlesReady: () => void }) {
  return (
    <>
      <fogExp2 attach="fog" args={["#e9d6a8", 0.0085]} />
      <Clock />
      <CameraRig />
      <Suspense fallback={null}>
        <TimeTransition count={q.tunnel} />
        <WorldSwitch>
          <BakulEnvironment q={q}>
            <BakulTree leafCards={q.leafCards} shadows={q.shadows} />
            <FallingFlowers count={q.falling} groundCount={q.groundFlowers} />
            <CharacterScene onReady={onParticlesReady} />
            <FlowerStream />
          </BakulEnvironment>
        </WorldSwitch>
        <ParticleSystem count={Math.round(q.memoryParticles * 1.3)} />
        <BurstSystem />
      </Suspense>
      {q.bloom && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <Bloom mipmapBlur intensity={0.75} luminanceThreshold={0.82} luminanceSmoothing={0.2} radius={0.7} />
          <Vignette eskil={false} offset={0.22} darkness={0.62} />
          <Noise opacity={0.028} premultiply />
        </EffectComposer>
      )}
    </>
  );
}

export function startStory() {
  xp.t = 0;
  xp.scrub = 0;
  setUI({ phase: "story" });
}
