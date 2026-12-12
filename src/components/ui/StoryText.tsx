"use client";
import { AnimatePresence, motion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { useActiveCue, useTimeAfter } from "@/hooks/useMemoryTimeline";
import { END_AT, REPLAY_TEXT } from "@/lib/constants";
import { Bilingual } from "./Bilingual";

/** Story captions (Scenes 2, 6 and 7) and the final replay button. */
export function StoryText({ onReplay }: { onReplay: () => void }) {
  const cue = useActiveCue();
  const showReplay = useTimeAfter(END_AT);
  const isFinal = cue?.id === "f3";
  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col items-center justify-end pb-[17vh] sm:pb-[14vh] px-6">
      <AnimatePresence mode="wait">
        {cue && (
          <motion.div
            key={cue.id}
            initial={{ opacity: 0, y: 16, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -8, filter: "blur(8px)" }}
            transition={{ duration: isFinal ? 2.4 : 1.5, ease: [0.25, 0.1, 0.25, 1] }}
            className={isFinal ? "mb-[14vh] sm:mb-[18vh]" : ""}
          >
            <Bilingual bn={cue.bn} en={cue.en} size={cue.size === "md" ? "md" : isFinal ? "lg" : "lg"} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showReplay && (
          <motion.button
            key="replay"
            onClick={onReplay}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.8 }}
            className="pointer-events-auto mt-2 inline-flex items-center gap-3 rounded-full px-6 py-3 border border-[#f6d7a3]/30 bg-black/10 backdrop-blur-md text-[#fbe8c8] hover:bg-white/10 transition-colors duration-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f6d7a3]/70"
          >
            <RotateCcw className="w-4 h-4 opacity-80" strokeWidth={1.5} />
            <span className="font-bn-sans text-base">{REPLAY_TEXT.bn}</span>
            <span className="font-ui text-[0.65rem] uppercase tracking-[0.28em] text-[#f3d9b1]/60 hidden sm:inline">{REPLAY_TEXT.en}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
