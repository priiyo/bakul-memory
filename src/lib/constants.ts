/**
 * ─────────────────────────────────────────────────────────────
 *  MEMORY CONFIGURATION
 *  Everything personal lives here: photos, words, and timing.
 *  To change a photo, simply replace the file in /public/images
 *  with one of the same name — no code change needed.
 * ─────────────────────────────────────────────────────────────
 */

/** Prefix for files in /public (lets the site live in a sub-folder; set NEXT_PUBLIC_BASE). */
const BASE = process.env.NEXT_PUBLIC_BASE ?? "";
export const A = (p: string) => `${BASE}${p}`;

export const PHOTOS = {
  /** Boy — transparent PNG cut-out works best (see README). */
  boy: A("/images/boy.png"),
  /** Girl — transparent PNG cut-out works best. */
  girl: A("/images/girl.png"),
  /** The real fallen Bakul flowers from that day (cut out, roses removed). */
  flowerPile: A("/images/bakul-pile.png"),
  /** The real brick ground from that day. */
  ground: A("/images/ground-brick.jpg"),
  /** Optional reference photos (used in the no-WebGL fallback if present). */
  place: A("/images/chandrima-uddan.jpg"),
  tree: A("/images/bakul-tree.jpg"),
} as const;

/**
 * The boy's photo is a mirror selfie, so it is already flipped.
 * Flipping it back restores his real face orientation (and makes him look
 * toward the girl's portrait). Set to false if you replace it with a normal photo.
 */
export const MIRROR_BOY_PHOTO = true;

/**
 * Optional music file, e.g. "/audio/ambient.mp3" (put the file in /public/audio).
 * Leave empty to use the soft generated score.
 */
export const MUSIC_SRC: string = "";

/** Show the small English line under each Bangla line. */
export const SHOW_ENGLISH = true;

export interface TextCue {
  id: string;
  from: number;
  to: number;
  bn: string;
  en: string;
  size?: "lg" | "md";
}

export const INTRO_TEXT = {
  line1: { bn: "কিছু মুহূর্ত আসলে কখনো চলে যায় না।", en: "Some moments never really leave us." },
  line2: { bn: "চলো, তার একটায় আবার ফিরে যাই।", en: "Let's go back to one of them." },
  enter: { bn: "স্মৃতির ভেতরে চলো", en: "Enter the Memory" },
  title: { bn: "বকুলতলার স্মৃতি", en: "The Memory Beneath the Bakul Tree" },
};

export const END_AT = 66;

/** Story text cues, in seconds of story time. */
export const STORY_CUES: TextCue[] = [
  { id: "s2a", from: 1.4, to: 4.9, bn: "চন্দ্রিমা উদ্যানের কোথাও...", en: "Somewhere in Chandrima Uddan..." },
  { id: "s2b", from: 5.3, to: 8.7, bn: "একটা বকুল গাছের নিচে...", en: "Under a Bakul tree..." },
  { id: "s6", from: 39.5, to: 46.5, bn: "একটা সাধারণ মুহূর্ত, যা হয়ে উঠল অবিস্মরণীয়।", en: "An ordinary moment became an unforgettable memory.", size: "md" },
  { id: "f1", from: 52.5, to: 57.2, bn: "হয়তো এটা ছিল খুব ছোট্ট একটা মুহূর্ত...", en: "Maybe it was just a little moment..." },
  { id: "f2", from: 57.8, to: 62.6, bn: "কিন্তু কিছু ছোট্ট মুহূর্ত চিরকাল থেকে যায়।", en: "But some little moments stay forever." },
  { id: "f3", from: 63.4, to: Infinity, bn: "বকুল গাছের নিচে।\nএকটি স্মৃতি, যা আমি সারাজীবন আগলে রাখব।", en: "Under the Bakul tree. A memory I'll always keep." },
];

export const REPLAY_TEXT = { bn: "স্মৃতিটা আবার ফিরে দেখো", en: "Relive this memory" };

/* ───────── Scene layout (world units ≈ metres) ───────── */
export const TREE_POS: [number, number, number] = [0, 0, -2.2];
export const BOY_POS: [number, number, number] = [0.95, 0, 0.95];
export const BOY_FACING = -1.28; // radians around Y (faces left, toward the girl)
export const GIRL_POS: [number, number, number] = [-1.55, 0, -0.05];
export const SUN_POS: [number, number, number] = [-9, 10, -13];

/** The world sits here; the dark "void" (intro + passage of time) sits far above. */
export const VOID_Y = 500;

/* ───────── Story timing (seconds) ───────── */
export const T = {
  flashStart: 8.6,
  flashPeak: 9.35,
  flashEnd: 10.4,
  pickCycleStart: 7.7,
  pickCycle: 7,
  pickCyclesEnd: 42.7,
  heroPick: 25.5,
  emergeEnd: 27,
  swirlEnd: 30,
  bridgeEnd: 33,
  flowersEnd: 36,
  portraitsStart: 36.5,
  portraitsFull: 39.5,
  photoIn: 40,
  photoOut: 45,
  grandStart: 46,
  grandEnd: 50,
  settleStart: 50.5,
  blurStart: 51,
};
