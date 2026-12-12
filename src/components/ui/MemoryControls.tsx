"use client";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play } from "lucide-react";
import { useUI } from "@/hooks/useMemoryTimeline";
import { setUI, xp } from "@/lib/store";
import { END_AT } from "@/lib/constants";

/** Memory Mode: freeze the moment and walk around inside it. */
export function MemoryControls() {
  const ui = useUI();
  const bar = useRef<HTMLDivElement>(null);
  const toggle = () => setUI({ memoryMode: !ui.memoryMode });

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, xp.t / END_AT)})`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (ui.phase !== "story") return null;
  return (
    <>
      <button
        onClick={toggle}
        aria-pressed={ui.memoryMode}
        aria-label={ui.memoryMode ? "Resume the memory" : "Pause and explore (Memory Mode)"}
        title={ui.memoryMode ? "আবার চলুক · Resume" : "থামিয়ে ঘুরে দেখো · Memory Mode"}
        className="ctrl-btn"
      >
        {ui.memoryMode ? <Play className="w-[18px] h-[18px]" strokeWidth={1.5} /> : <Pause className="w-[18px] h-[18px]" strokeWidth={1.5} />}
      </button>
      <AnimatePresence>
        {ui.memoryMode && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed left-1/2 -translate-x-1/2 top-6 z-30 px-5 py-2.5 rounded-full bg-black/25 backdrop-blur-md border border-white/10 text-center pointer-events-none"
          >
            <p className="font-bn-sans text-sm text-[#fbe8c8]">মুহূর্তটা থেমে আছে — ঘুরিয়ে দেখো, ফুলে ছুঁয়ে দেখো</p>
            <p className="font-ui text-[0.62rem] uppercase tracking-[0.25em] text-[#f3d9b1]/60 mt-0.5">Drag to look around · tap a flower</p>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="fixed bottom-0 left-0 right-0 h-[2px] z-30 bg-white/5 pointer-events-none">
        <div ref={bar} className="h-full origin-left bg-gradient-to-r from-[#f6d7a3]/30 via-[#f6d7a3]/70 to-[#fff1d6]" style={{ transform: "scaleX(0)" }} />
      </div>
    </>
  );
}
