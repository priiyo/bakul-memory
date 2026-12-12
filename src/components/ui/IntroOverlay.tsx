"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { INTRO_TEXT } from "@/lib/constants";
import { Bilingual } from "./Bilingual";

/** Scene 1 — "Some moments never really leave us." */
export function IntroOverlay({ visible, onEnter }: { visible: boolean; onEnter: () => void }) {
  return <AnimatePresence>{visible && <IntroInner key="intro" onEnter={onEnter} />}</AnimatePresence>;
}

function IntroInner({ onEnter }: { onEnter: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const a = window.setTimeout(() => setStep(1), 1200);
    const b = window.setTimeout(() => setStep(2), 4600);
    const c = window.setTimeout(() => setStep(3), 6600);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      clearTimeout(c);
    };
  }, []);

  return (
        <motion.div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 pointer-events-none"
          exit={{ opacity: 0, filter: "blur(8px)" }}
          transition={{ duration: 1.4, ease: [0.4, 0, 0.2, 1] }}
        >
          <div className="min-h-[9rem] flex items-end">
            <AnimatePresence mode="wait">
              {step >= 1 && step < 2 && (
                <motion.div
                  key="l1"
                  initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
                  transition={{ duration: 1.6, ease: "easeOut" }}
                >
                  <Bilingual {...INTRO_TEXT.line1} />
                </motion.div>
              )}
              {step >= 2 && (
                <motion.div
                  key="l2"
                  initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 1.6, ease: "easeOut" }}
                >
                  <Bilingual {...INTRO_TEXT.line2} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="h-28 mt-10 flex items-start">
            <AnimatePresence>
              {step >= 3 && (
                <motion.button
                  key="enter"
                  onClick={onEnter}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 1.2, ease: "easeOut" }}
                  className="pointer-events-auto group relative rounded-full px-8 py-3.5 border border-[#f6d7a3]/35 bg-white/[0.04] backdrop-blur-md text-[#fbe8c8] hover:bg-white/[0.09] hover:border-[#f6d7a3]/60 transition-colors duration-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f6d7a3]/70"
                >
                  <span className="absolute inset-0 rounded-full shadow-[0_0_40px_rgba(255,200,120,0.18)] group-hover:shadow-[0_0_60px_rgba(255,200,120,0.35)] transition-shadow duration-700" />
                  <span className="relative font-bn-sans text-lg tracking-wide">{INTRO_TEXT.enter.bn}</span>
                  <span className="relative block font-ui text-[0.68rem] uppercase tracking-[0.32em] text-[#f3d9b1]/60 mt-0.5">
                    {INTRO_TEXT.enter.en}
                  </span>
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
  );
}
