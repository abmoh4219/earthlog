export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before a, 1 after b, eased between. */
export const smooth = (a: number, b: number, x: number) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
/** An entry that must exist: a film's own tables are fixed, so a gap is a mistake. */
export function must<T>(value: T | undefined, what = "entry"): T {
  if (value === undefined) throw new Error(`Missing ${what}`);
  return value;
}
/** The same "random" numbers on every visit, so a film always looks the same. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
