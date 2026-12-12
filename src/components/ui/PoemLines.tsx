"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { xp } from "@/lib/store";
import { FLOWER_LINES, FLOWER_LINES_START, FLOWER_LINE_EVERY } from "@/lib/constants";

/**
 * While he gives her the flowers, the lines in FLOWER_LINES rise up one by one:
 * each one floats up from below, rests for a moment, and drifts away upward.
 */
export function PoemLines() {
  const [idx, setIdx] = useState(-1);
  const last = useRef(-1);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      let i = -1;
      if (xp.ui.phase === "story" && FLOWER_LINES.length) {
        const k = Math.floor((xp.t - FLOWER_LINES_START) / FLOWER_LINE_EVERY);
        if (k >= 0 && k < FLOWER_LINES.length) i = k;
      }
      if (i !== last.current) {
        last.current = i;
        setIdx(i);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="absolute inset-x-0 bottom-[20vh] sm:bottom-[17vh] z-10 flex justify-center px-6 pointer-events-none">
      <AnimatePresence>
        {idx >= 0 && (
          <motion.p
            key={idx}
            initial={{ opacity: 0, y: 46, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -60, filter: "blur(6px)" }}
            transition={{ duration: 1.1, ease: [0.25, 0.1, 0.25, 1] }}
            className="absolute font-bn-serif text-[1.35rem] sm:text-3xl md:text-[2.3rem] leading-[1.6] text-center text-[#fff6e6] text-glow"
          >
            {FLOWER_LINES[idx]}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
