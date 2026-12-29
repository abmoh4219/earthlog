// One agency report is one report, however many outlets carry it: Hong Kong Free Press and CNA
// both ran AFP's "Chinese foreign minister hails 'historic' year in US ties" (29 December 2026).
// Two outlets confirm a story only when each has a report of its own. Pure; shared by the
// scripts and the site, so explicit .ts imports and no @/ alias.
import type { Headline } from "./headlines.ts";

/** Share of the longer headline two must have in common, word for word and in order. */
const SAME = 0.8;
/** Shorter headlines than this can be alike by chance ("US strikes Cuba"). */
const MIN_WORDS = 6;

type Told = Pick<Headline, "outlet" | "title">;

const wordsOf = (title: string) =>
  title
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * Whether two headlines are one text, lightly edited. Order counts: two desks that write
 * "Helicopter crash kills four in Nepal" and "Four killed in helicopter crash in Nepal" used the
 * same words for the same facts, but each wrote its own headline.
 */
export function sameText(a: string, b: string): boolean {
  const x = wordsOf(a);
  const y = wordsOf(b);
  if (Math.min(x.length, y.length) < MIN_WORDS) return false;
  // Longest common subsequence, one row at a time.
  let row = new Array<number>(y.length + 1).fill(0);
  for (const w of x) {
    const next = [0];
    for (let j = 1; j <= y.length; j++)
      next.push(w === y[j - 1] ? (row[j - 1] ?? 0) + 1 : Math.max(row[j] ?? 0, next[j - 1] ?? 0));
    row = next;
  }
  return (row[y.length] ?? 0) / Math.max(x.length, y.length) >= SAME;
}

/**
 * The outlets that each add a report of their own to a story. An outlet whose every headline
 * repeats one already counted adds nothing. Outlets with the most headlines count first, so the
 * answer doesn't depend on the order.
 */
export function independentOutlets(headlines: readonly Told[]): string[] {
  const by = new Map<string, string[]>();
  for (const h of headlines) by.set(h.outlet, [...(by.get(h.outlet) ?? []), h.title]);
  if (by.size < 2) return [...by.keys()];
  const counted: string[] = [];
  const out: string[] = [];
  for (const [outlet, own] of [...by].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]),
  )) {
    if (own.every((t) => counted.some((c) => sameText(t, c)))) continue;
    counted.push(...own);
    out.push(outlet);
  }
  return out;
}
