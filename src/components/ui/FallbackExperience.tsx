"use client";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { INTRO_TEXT, PHOTOS, STORY_CUES, REPLAY_TEXT, MIRROR_BOY_PHOTO, A } from "@/lib/constants";
import { Bilingual } from "./Bilingual";

/**
 * Shown only when the device cannot run WebGL.
 * The same story, told with layered images, light and falling flowers.
 */
export function FallbackExperience() {
  const lines = useMemo(
    () => [INTRO_TEXT.line1, INTRO_TEXT.line2, ...STORY_CUES.map((c) => ({ bn: c.bn, en: c.en }))],
    [],
  );
  const [i, setI] = useState(-1);
  const [run, setRun] = useState(0);
  useEffect(() => {
    const ts: number[] = [window.setTimeout(() => setI(-1), 0)];
    lines.forEach((_, k) => ts.push(window.setTimeout(() => setI(k), 1200 + k * 5200)));
    return () => ts.forEach(clearTimeout);
  }, [lines, run]);
  const showPeople = i >= 4;
  const done = i >= lines.length - 1;

  const petals = useMemo(
    () => Array.from({ length: 22 }, (_, k) => ({ left: (k * 37) % 100, delay: (k * 1.7) % 12, dur: 10 + ((k * 13) % 9), size: 14 + ((k * 7) % 12) })),
    [],
  );

  return (
    <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_20%,#f7d9a6_0%,#c98f4f_35%,#3b2a1c_80%,#120c08_100%)]">
      {petals.map((p, k) => (
        <img
          key={k}
          src={A("/images/bakul-flower.png")}
          alt=""
          className="absolute top-[-40px] fallback-petal"
          style={{ left: `${p.left}%`, width: p.size, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}
        />
      ))}
      <AnimatePresence>
        {showPeople && (
          <motion.div
            className="absolute inset-x-0 top-[8vh] flex justify-center gap-[6vw] px-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 3 }}
          >
            <img src={PHOTOS.girl} alt="" className="h-[38vh] w-auto object-contain portrait-mask drop-shadow-[0_0_30px_rgba(255,200,120,0.35)]" />
            <img
              src={PHOTOS.boy}
              alt=""
              className="h-[38vh] w-auto object-contain portrait-mask drop-shadow-[0_0_30px_rgba(255,200,120,0.35)]"
              style={{ transform: MIRROR_BOY_PHOTO ? "scaleX(-1)" : undefined }}
            />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="absolute inset-x-0 bottom-[16vh] px-6 flex justify-center">
        <AnimatePresence mode="wait">
          {i >= 0 && (
            <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 1.4 }}>
              <Bilingual {...lines[i]} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {done && (
        <button onClick={() => setRun((r) => r + 1)} className="absolute bottom-8 left-1/2 -translate-x-1/2 ctrl-pill">
          <span className="font-bn-sans">{REPLAY_TEXT.bn}</span>
        </button>
      )}
    </div>
  );
}
