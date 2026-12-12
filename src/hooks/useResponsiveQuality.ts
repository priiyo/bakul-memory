"use client";
import { useState } from "react";
import type { QualityTier } from "@/lib/store";

export interface QualitySettings {
  tier: QualityTier;
  dpr: [number, number];
  memoryParticles: number; // per portrait
  leafCards: number;
  grass: number;
  dust: number;
  tunnel: number;
  falling: number;
  groundFlowers: number;
  shadows: boolean;
  shadowSize: number;
  bloom: boolean;
  cssBlur: boolean;
}

const PRESETS: Record<QualityTier, QualitySettings> = {
  high: {
    tier: "high",
    dpr: [1, 1.75],
    memoryParticles: 11000,
    leafCards: 2600,
    grass: 5200,
    dust: 1300,
    tunnel: 2600,
    falling: 130,
    groundFlowers: 520,
    shadows: true,
    shadowSize: 2048,
    bloom: true,
    cssBlur: true,
  },
  mid: {
    tier: "mid",
    dpr: [1, 1.5],
    memoryParticles: 7500,
    leafCards: 1700,
    grass: 2200,
    dust: 800,
    tunnel: 1700,
    falling: 90,
    groundFlowers: 360,
    shadows: true,
    shadowSize: 1024,
    bloom: true,
    cssBlur: true,
  },
  low: {
    tier: "low",
    dpr: [1, 1.25],
    memoryParticles: 4500,
    leafCards: 1100,
    grass: 700,
    dust: 450,
    tunnel: 1000,
    falling: 60,
    groundFlowers: 240,
    shadows: false,
    shadowSize: 1024,
    bloom: false,
    cssBlur: false,
  },
};

export function detectTier(): QualityTier {
  if (typeof window === "undefined") return "mid";
  const q = new URLSearchParams(window.location.search).get("q");
  if (q === "low" || q === "mid" || q === "high") return q;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const w = Math.min(window.innerWidth, window.innerHeight);
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "low";
  if (coarse || w < 700) {
    if (mem <= 3 || cores <= 4) return "low";
    return "mid";
  }
  if (mem <= 4 && cores <= 4) return "mid";
  return "high";
}

export function useResponsiveQuality(): QualitySettings {
  const [settings] = useState<QualitySettings>(() => PRESETS[detectTier()]);
  return settings;
}

export function hasWebGL(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
