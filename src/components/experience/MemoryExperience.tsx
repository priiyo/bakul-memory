"use client";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { xp, setUI, restartStory } from "@/lib/store";
import { T, END_AT } from "@/lib/constants";
import { range } from "@/lib/animationConfig";
import { audio } from "@/lib/audio";
import { useResponsiveQuality, hasWebGL } from "@/hooks/useResponsiveQuality";
import { useUI } from "@/hooks/useMemoryTimeline";
import { SceneRoot, startStory } from "./SceneRoot";
import { burst } from "./BurstSystem";
import { IntroOverlay } from "../ui/IntroOverlay";
import { StoryText } from "../ui/StoryText";
import { PoemLines } from "../ui/PoemLines";
import { AudioControl } from "../ui/AudioControl";
import { MemoryControls } from "../ui/MemoryControls";
import { LoadingScreen } from "../ui/LoadingScreen";
import { FallbackExperience } from "../ui/FallbackExperience";

class GLBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error("[memory] 3D scene failed, showing fallback", e);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const tmp = new THREE.Vector3();

export default function MemoryExperience() {
  const q = useResponsiveQuality();
  const ui = useUI();
  const [webgl] = useState(() => hasWebGL());
  const [particlesReady, setParticlesReady] = useState(false);
  const [dpr, setDpr] = useState(q.dpr[1]);
  const wrap = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);

  const onParticlesReady = useCallback(() => setParticlesReady(true), []);

  // become "ready" once particles are built (textures load in parallel)
  useEffect(() => {
    if (particlesReady && xp.ui.phase === "loading") {
      const id = window.setTimeout(() => {
        xp.introStart = xp.wall;
        setUI({ phase: "intro", ready: true });
      }, 500);
      return () => clearTimeout(id);
    }
  }, [particlesReady]);

  // audio hooks (+ a debug handle: add ?debug to the URL to inspect the clock in the console)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("debug")) {
      (window as unknown as Record<string, unknown>).__memory = { xp, setUI };
    }
    xp.onPick = () => audio.pick();
    xp.onBurst = () => audio.chime();
    xp.onGust = () => audio.gust();
  }, []);

  // pointer, wheel, touch and keyboard
  useEffect(() => {
    const move = (e: PointerEvent) => {
      xp.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      xp.pointerActive = true;
      xp.pointerTime = xp.wall;
    };
    const wheel = (e: WheelEvent) => {
      if (xp.ui.phase !== "story" || xp.ui.memoryMode) return;
      xp.scrub = Math.max(-8, Math.min(8, xp.scrub + e.deltaY * 0.006));
    };
    let ty = 0;
    let tStart = 0;
    const ts = (e: TouchEvent) => {
      ty = e.touches[0].clientY;
      tStart = performance.now();
    };
    const tm = (e: TouchEvent) => {
      if (xp.ui.phase !== "story" || xp.ui.memoryMode) return;
      const y = e.touches[0].clientY;
      const dy = ty - y;
      if (Math.abs(dy) > 12 && performance.now() - tStart > 60) {
        xp.scrub = Math.max(-8, Math.min(8, xp.scrub + dy * 0.02));
        ty = y;
      }
    };
    const key = (e: KeyboardEvent) => {
      if (xp.ui.phase !== "story") return;
      if (e.code === "Space") {
        e.preventDefault();
        setUI({ memoryMode: !xp.ui.memoryMode });
      } else if (e.code === "ArrowRight") xp.scrub += 3;
      else if (e.code === "ArrowLeft") xp.scrub -= 3;
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    window.addEventListener("wheel", wheel, { passive: true });
    window.addEventListener("touchstart", ts, { passive: true });
    window.addEventListener("touchmove", tm, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("touchstart", ts);
      window.removeEventListener("touchmove", tm);
      window.removeEventListener("keydown", key);
    };
  }, []);

  // DOM-side cinematic layers: the white-gold flash between scenes and the soft ending blur
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const inStory = xp.ui.phase === "story";
      const t = inStory ? xp.t : 0;
      if (flash.current) {
        const f = inStory ? range(t, T.flashStart, T.flashPeak) * (1 - range(t, T.flashPeak + 0.05, T.flashEnd)) : 0;
        flash.current.style.opacity = String(f);
      }
      const end = inStory ? range(t, T.blurStart, END_AT - 2) : 0;
      if (wrap.current) {
        wrap.current.style.filter = q.cssBlur && end > 0.01 ? `blur(${(end * 2.2).toFixed(2)}px) saturate(${1 - end * 0.1})` : "";
      }
      if (veil.current) veil.current.style.opacity = String(end * 0.55);
      audio.setEnding(end);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [q.cssBlur]);

  const enter = () => {
    audio.start().catch(() => {});
    if (xp.ui.muted) audio.setMuted(true);
    startStory();
  };

  const replay = () => {
    restartStory();
  };

  const onMissed = () => {
    if (xp.ui.phase !== "story" || xp.t < T.flashPeak) return;
    // a soft breath of wind through the tree
    xp.gust = 1;
    xp.onGust?.();
    tmp.copy(xp.rayOrigin).addScaledVector(xp.rayDir, 3.5);
    burst(tmp, 14, 0.5);
  };

  if (!webgl) {
    return (
      <main className="fixed inset-0">
        <FallbackExperience />
      </main>
    );
  }

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#07060a] select-none touch-none">
      <GLBoundary fallback={<FallbackExperience />}>
        <div ref={wrap} className="absolute inset-0">
          <Canvas
            shadows={q.shadows}
            dpr={dpr}
            gl={{ antialias: q.tier !== "low", powerPreference: "high-performance", alpha: false, stencil: false }}
            camera={{ position: [0, 500, 8], fov: 42, near: 0.05, far: 400 }}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.05;
              gl.setClearColor("#07060a");
            }}
            onPointerMissed={onMissed}
          >
            <PerformanceMonitor
              onDecline={() => setDpr((d) => Math.max(1, d - 0.25))}
              onIncline={() => setDpr((d) => Math.min(q.dpr[1], d + 0.25))}
              flipflops={3}
            />
            <SceneRoot q={q} onParticlesReady={onParticlesReady} />
          </Canvas>
        </div>
      </GLBoundary>

      <div ref={veil} className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,rgba(255,226,180,0.0)_0%,rgba(40,24,10,0.55)_100%)]" style={{ opacity: 0 }} />
      <div ref={flash} className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,#fff8ea_0%,#ffe3b3_55%,#f2c27e_100%)]" style={{ opacity: 0 }} />

      <IntroOverlay visible={ui.phase === "intro"} onEnter={enter} />
      {ui.phase === "story" && <StoryText key={ui.runId} onReplay={replay} />}
      {ui.phase === "story" && <PoemLines key={"p" + ui.runId} />}

      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30 flex gap-2.5">
        {ui.phase !== "loading" && <MemoryControls />}
        {ui.phase !== "loading" && <AudioControl />}
      </div>

      <LoadingScreen ready={ui.ready} />
    </main>
  );
}
