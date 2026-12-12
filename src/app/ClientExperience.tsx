"use client";
import dynamic from "next/dynamic";

// The 3D experience only runs in the browser.
const MemoryExperience = dynamic(() => import("@/components/experience/MemoryExperience"), {
  ssr: false,
  loading: () => <div className="fixed inset-0 bg-[#07060a]" />,
});

export default function ClientExperience() {
  return <MemoryExperience />;
}
