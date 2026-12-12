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
