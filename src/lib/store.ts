"use client";
import * as THREE from "three";

export type Phase = "loading" | "intro" | "story";
export type QualityTier = "low" | "mid" | "high";

/**
 * A tiny mutable store. Per-frame values (time, pointer) are read directly
 * inside useFrame so React never re-renders for them. Discrete UI state
 * (phase, muted, memory mode) notifies subscribers.
 */
interface UIState {
  phase: Phase;
  muted: boolean;
  memoryMode: boolean;
  ready: boolean;
  runId: number;
}

const listeners = new Set<() => void>();

export const xp = {
  ui: { phase: "loading", muted: false, memoryMode: false, ready: false, runId: 0 } as UIState,
  /** story time in seconds */
  t: 0,
  /** ambient time (wind, falling flowers) — slows in memory mode */
  at: 0,
  /** time since page load */
  wall: 0,
  speed: 1,
  ambientSpeed: 1,
  scrub: 0,
  /** pointer in NDC */
  pointer: new THREE.Vector2(0, 0),
  pointerActive: false,
  pointerTime: -10,
  /** 0..1 — fades out when the pointer rests, so particles return to their shapes */
  push: 0,
  rayOrigin: new THREE.Vector3(),
  rayDir: new THREE.Vector3(0, 0, -1),
  gust: 0,
  /** world position of the boy's right hand (updated by the character rig) */
  boyHand: new THREE.Vector3(),
  boyHandL: new THREE.Vector3(),
  girlChest: new THREE.Vector3(),
  aspect: 1,
  /** time when intro started (for the intro reveal) */
  introStart: 0,
  /** debug camera override: { pos:[x,y,z], look:[x,y,z] } */
  debugCam: null as null | { pos: [number, number, number]; look: [number, number, number] },
  /** signals for audio */
  onPick: null as null | (() => void),
  onBurst: null as null | (() => void),
  onGust: null as null | (() => void),
};

export function getUI() {
  return xp.ui;
}

export function setUI(patch: Partial<UIState>) {
  xp.ui = { ...xp.ui, ...patch };
  listeners.forEach((l) => l());
}

export function subscribeUI(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function restartStory() {
  xp.t = 0;
  xp.scrub = 0;
  setUI({ phase: "intro", memoryMode: false, runId: xp.ui.runId + 1 });
  xp.introStart = xp.wall;
}
