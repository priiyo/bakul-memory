"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useProgress } from "@react-three/drei";
import { A } from "@/lib/constants";

export function LoadingScreen({ ready }: { ready: boolean }) {
  const { progress } = useProgress();
  const shown = ready ? 100 : Math.min(96, Math.round(progress));
  return (
    <AnimatePresence>
      {!ready && (
        <motion.div
          key="loading"
          className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#07060a]"
          exit={{ opacity: 0 }}
          transition={{ duration: 1.6 }}
        >
          <motion.img
            src={A("/images/bakul-flower.png")}
            alt=""
            className="w-12 h-12 opacity-80"
            animate={{ rotate: 360 }}
            transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
          />
          <p className="font-bn-sans text-[#f3d9b1]/80 mt-6 text-sm">স্মৃতি জেগে উঠছে…</p>
          <p className="font-ui text-[0.62rem] uppercase tracking-[0.3em] text-[#f3d9b1]/40 mt-1">Gathering the memory · {shown}%</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
