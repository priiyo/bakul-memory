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
  /** The real fallen Bakul flowers from that day (cut out, roses removed). */
  flowerPile: A("/images/bakul-pile.png"),
  /** The real brick ground from that day. */
  ground: A("/images/ground-brick.jpg"),
} as const;

/** The two animated 3D characters (made in Blender — see scripts/blender). */
export const MODELS = {
  boy: A("/models/boy.glb"),
  girl: A("/models/girl.glb"),
} as const;

/**
 * Animation timeline for the characters, in seconds of story time.
 * Each entry starts a clip from the character's GLB file. To add a new
 * animation: export it from Blender as a new clip, then add a cue here.
 *   loop  — repeats until the next cue
 *   yaw   — small turn of the whole body (radians) while the clip plays
 */
export interface AnimCue {
  clip: string;
  at: number;
  loop?: boolean;
  yaw?: number;
}
const PICK_START = 7.7;
const PICK_EVERY = 7;
const PICK_YAWS = [0, 0.14, -0.1, 0.18, -0.06];
export const ANIMATION_CUES: Record<"boy" | "girl", AnimCue[]> = {
  boy: [
    { clip: "Idle", at: -1000, loop: true },
    ...PICK_YAWS.map((yaw, k) => ({ clip: "PickFlower", at: PICK_START + k * PICK_EVERY, yaw })),
    { clip: "HoldLook", at: PICK_START + PICK_YAWS.length * PICK_EVERY, loop: true, yaw: 0.05 },
  ],
  girl: [
    { clip: "Watch", at: -1000, loop: true },
    { clip: "Reach", at: 30.6 },
    { clip: "Watch", at: 35, loop: true },
  ],
};
/** Moment inside "PickFlower" when his fingers close on the flower. */
export const PICK_MOMENT = 3.8;

/**
 * Background music: "Bakultola", an original piano + strings piece made for this
 * memory (scripts/music/compose.py). Replace the file in /public/audio to use your own,
 * or set this to "" to fall back to the softly generated score.
 */
export const MUSIC_SRC: string = A("/audio/bakultola.mp3");

/** Show the small English line under each Bangla line. */
export const SHOW_ENGLISH = false;

export interface TextCue {
  id: string;
  from: number;
  to: number;
  bn: string;
  /** optional English line (hidden while SHOW_ENGLISH is false) */
  en?: string;
  size?: "lg" | "md";
}

/** Your own lines (rise one by one while he gives her the flowers). */
export const MY_LINES = {
  line1: { bn: "তুমি চাইলে কী না দিতে পারি আমি?" },
  line2: { bn: "কাকডাকা ভোরে উঠে, তুমি চাইলে এক বুক নদী সাঁতরে"},
  enter: { bn: "ওপারের বাগান থেকে সবচেয়ে সুন্দর ফুলগুলো নিয়ে এসে তোমার হাতে দিয়ে বলতাম"},
  title: { bn: "এই দ‍্যাখো, তুমি চাইলে কী না দিতে পারি আমি!!"},
};

export const INTRO_TEXT = {
  line1: { bn: "কিছু মুহূর্ত আসলে কখনো চলে যায় না।" },
  line2: { bn: "চলো, তার একটায় আবার ফিরে যাই।" },
  enter: { bn: "স্মৃতির ভেতরে চলো" },
  title: { bn: "বকুলতলার স্মৃতি" },
};

export const END_AT = 66;

/** Story text cues, in seconds of story time. */
export const STORY_CUES: TextCue[] = [
  { id: "s2a", from: 1.4, to: 4.9, bn: "চন্দ্রিমা উদ্যানের কোথাও..." },
  { id: "s2b", from: 5.3, to: 8.7, bn: "একটা বকুল গাছের নিচে...", en: "Under a Bakul tree..." },
  { id: "s6", from: 46, to: 51.5, bn: "একটা সাধারণ মুহূর্ত", en: "An ordinary moment became an unforgettable memory.", size: "md" },
  { id: "f1", from: 52.5, to: 57.2, bn: "হয়তো এটা ছিল খুব ছোট্ট একটা মুহূর্ত...", en: "Maybe it was just a little moment..." },
  { id: "f2", from: 57.8, to: 62.6, bn: "কিন্তু কিছু ছোট্ট মুহূর্ত চিরকাল থেকে যায়।", en: "But some little moments stay forever." },
  { id: "f3", from: 63.4, to: Infinity, bn: "বকুল গাছের নিচে।\nএকটি স্মৃতি, যা আমি সারাজীবন আগলে রাখব।", en: "Under the Bakul tree. A memory I'll always keep." },
];

/**
 * Lines that rise one by one while he gives her the flowers.
 * Replace these with your own words — one line per entry.
 */
export const FLOWER_LINES: string[] = Object.values(MY_LINES).map((l) => l.bn);
/** When the first line appears, and how long each line stays (seconds). */
export const FLOWER_LINES_START = 29.2;
export const FLOWER_LINE_EVERY = 3.1;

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
  grandStart: 39,
  grandEnd: 44,
  settleStart: 50.5,
  blurStart: 51,
};
