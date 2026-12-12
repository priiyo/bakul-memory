"use client";
import { Volume2, VolumeX } from "lucide-react";
import { useUI } from "@/hooks/useMemoryTimeline";
import { setUI } from "@/lib/store";
import { audio } from "@/lib/audio";

export function AudioControl() {
  const ui = useUI();
  const toggle = () => {
    const m = !ui.muted;
    setUI({ muted: m });
    audio.setMuted(m);
    if (!m) audio.start();
  };
  return (
    <button
      onClick={toggle}
      aria-label={ui.muted ? "Unmute sound" : "Mute sound"}
      title={ui.muted ? "শব্দ চালু করো · Unmute" : "শব্দ বন্ধ করো · Mute"}
      className="ctrl-btn"
    >
      {ui.muted ? <VolumeX className="w-[18px] h-[18px]" strokeWidth={1.5} /> : <Volume2 className="w-[18px] h-[18px]" strokeWidth={1.5} />}
    </button>
  );
}
