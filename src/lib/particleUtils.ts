import * as THREE from "three";

/** Deterministic PRNG so every replay looks the same. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface LoadedImage {
  img: HTMLImageElement | HTMLCanvasElement;
  isPlaceholder: boolean;
  aspect: number;
}

/**
 * Draws an abstract, clearly-not-a-real-person placeholder silhouette.
 * Used only when the personal photo is missing.
 */
export function placeholderPortrait(kind: "boy" | "girl"): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 600;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 600);
  grad.addColorStop(0, kind === "girl" ? "#e6b9b1" : "#cdb59a");
  grad.addColorStop(1, kind === "girl" ? "#9c5a63" : "#3a2f2a");
  g.fillStyle = grad;
  g.beginPath();
  if (kind === "girl") {
    g.ellipse(240, 210, 118, 140, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(110, 260);
    g.quadraticCurveTo(240, 330, 370, 260);
    g.lineTo(440, 600);
    g.lineTo(40, 600);
    g.closePath();
  } else {
    g.ellipse(240, 200, 92, 112, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(150, 330);
    g.quadraticCurveTo(240, 300, 330, 330);
    g.lineTo(460, 600);
    g.lineTo(20, 600);
    g.closePath();
  }
  g.fill();
  // soft bottom fade
  g.globalCompositeOperation = "destination-out";
  const fade = g.createLinearGradient(0, 430, 0, 600);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(1, "rgba(0,0,0,1)");
  g.fillStyle = fade;
  g.fillRect(0, 430, 480, 170);
  return c;
}

export function loadImageSafe(src: string, fallbackKind: "boy" | "girl"): Promise<LoadedImage> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve({ img, isPlaceholder: false, aspect: img.naturalWidth / img.naturalHeight });
    img.onerror = () => {
      const c = placeholderPortrait(fallbackKind);
      resolve({ img: c, isPlaceholder: true, aspect: c.width / c.height });
    };
    img.src = src;
  });
}

/**
 * Samples a portrait image into particle positions + colours.
 * Positions are local (centred, height = 1), z carries gentle depth from luminance
 * so the portrait reads as a layered 2.5D relief rather than a flat card.
 */
export function samplePortrait(
  source: HTMLImageElement | HTMLCanvasElement,
  count: number,
  mirror: boolean,
  seed: number,
) {
  const rnd = mulberry32(seed);
  const W = 220;
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const H = Math.round((W * srcH) / srcW);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  if (mirror) {
    g.translate(W, 0);
    g.scale(-1, 1);
  }
  g.drawImage(source, 0, 0, W, H);
  const data = g.getImageData(0, 0, W, H).data;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const aspect = W / H;
  let n = 0;
  let guard = 0;
  while (n < count && guard < count * 60) {
    guard++;
    const x = rnd() * W;
    const y = rnd() * H;
    const idx = ((y | 0) * W + (x | 0)) * 4;
    const a = data[idx + 3] / 255;
    if (a < 0.35 || rnd() > a) continue;
    const r = data[idx] / 255;
    const gg = data[idx + 1] / 255;
    const b = data[idx + 2] / 255;
    const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
    pos[n * 3] = (x / W - 0.5) * aspect;
    pos[n * 3 + 1] = 0.5 - y / H;
    pos[n * 3 + 2] = (lum - 0.45) * 0.06 + (rnd() - 0.5) * 0.015;
    col[n * 3] = r;
    col[n * 3 + 1] = gg;
    col[n * 3 + 2] = b;
    n++;
  }
  // if the image was mostly empty, fill the rest at the centre
  for (; n < count; n++) {
    pos[n * 3] = (rnd() - 0.5) * 0.3;
    pos[n * 3 + 1] = (rnd() - 0.5) * 0.5;
    pos[n * 3 + 2] = 0;
    col.set([0.9, 0.8, 0.6], n * 3);
  }
  return { pos, col, aspect };
}

/** A point on a Bakul-flower shape: ~18 narrow petals around a soft centre. */
export function bakulPoint(rnd: () => number, radius: number, petals = 18, centre = 0.16) {
  const k = rnd();
  if (k < centre) {
    // centre
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * radius * 0.2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }
  const p = Math.floor(rnd() * petals);
  const base = (p / petals) * Math.PI * 2;
  const along = 0.18 + Math.pow(rnd(), 0.8) * 0.82;
  const width = (1 - Math.pow(Math.abs(along - 0.55) / 0.45, 2)) * 0.09;
  const a = base + (rnd() - 0.5) * width * 2;
  const r = along * radius;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

export function quadBezier(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number, out: THREE.Vector3) {
  const it = 1 - t;
  out.set(
    it * it * a.x + 2 * it * t * c.x + t * t * b.x,
    it * it * a.y + 2 * it * t * c.y + t * t * b.y,
    it * it * a.z + 2 * it * t * c.z + t * t * b.z,
  );
  return out;
}
