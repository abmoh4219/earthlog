// Small pure helpers. Apart from model.ts, so that using them doesn't load Zod.
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** 0 before a, 1 after b, eased in between. */
export const smoothstep = (a: number, b: number, x: number) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

/** Repeatable random numbers in 0..1, so the same place always looks the same. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Ground height at a point, between the four grid values around it. */
export function groundAt(
  { S, G, h }: { S: number; G: number; h: ArrayLike<number> },
  x: number,
  z: number,
) {
  const u = clamp((x / S + 0.5) * (G - 1), 0, G - 1.001);
  const v = clamp((z / S + 0.5) * (G - 1), 0, G - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const at = (a: number, b: number) => h[b * G + a] ?? 0;
  const north = at(i, j) + (at(i + 1, j) - at(i, j)) * (u - i);
  const south = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (u - i);
  return north + (south - north) * (v - j);
}
