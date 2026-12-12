"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getUI, subscribeUI, xp } from "@/lib/store";
import { STORY_CUES, type TextCue } from "@/lib/constants";

export function useUI() {
  return useSyncExternalStore(subscribeUI, getUI, getUI);
}

/**
 * Returns the active story text cue. Polls the story clock once per frame,
 * but only triggers a React render when the cue actually changes.
 */
export function useActiveCue(): TextCue | null {
  const [cue, setCue] = useState<TextCue | null>(null);
  const last = useRef<string | null>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      let found: TextCue | null = null;
      if (xp.ui.phase === "story") {
        for (const c of STORY_CUES) {
          if (xp.t >= c.from && xp.t < c.to) {
            found = c;
            break;
          }
        }
      }
      const id = found?.id ?? null;
      if (id !== last.current) {
        last.current = id;
        setCue(found);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return cue;
}

/** Re-renders when story time crosses a threshold (cheap boolean subscription). */
export function useTimeAfter(seconds: number) {
  const [after, setAfter] = useState(false);
  useEffect(() => {
    let raf = 0;
    let prev = false;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = xp.ui.phase === "story" && xp.t >= seconds;
      if (now !== prev) {
        prev = now;
        setAfter(now);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [seconds]);
  return after;
}
