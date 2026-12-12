"use client";
import { SHOW_ENGLISH } from "@/lib/constants";

/** Bangla line in an elegant serif, with an optional quiet English echo beneath. */
export function Bilingual({
  bn,
  en,
  size = "lg",
  className = "",
}: {
  bn: string;
  en?: string;
  size?: "xl" | "lg" | "md" | "sm";
  className?: string;
}) {
  const bnSize = {
    xl: "text-[1.75rem] sm:text-4xl md:text-5xl",
    lg: "text-[1.45rem] sm:text-3xl md:text-[2.6rem]",
    md: "text-xl sm:text-2xl md:text-3xl",
    sm: "text-base sm:text-lg",
  }[size];
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <p className={`font-bn-serif ${bnSize} leading-[1.6] text-[#fff4e2] text-glow whitespace-pre-line`}>{bn}</p>
      {SHOW_ENGLISH && en && (
        <p className="font-en-serif italic mt-2 text-[0.95rem] sm:text-lg tracking-wide text-[#f3d9b1]/70">{en}</p>
      )}
    </div>
  );
}
