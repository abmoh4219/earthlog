// AllAfrica republishes other newsrooms' articles, DW's and Premium Times' among them, under
// their own headline ("Nigeria: Four Dead, One Injured As Aircraft Crashes in Imo", 29 December
// 2026). Such a pair is one report, not two outlets agreeing, so the copy is dropped. Pure.
import type { Headline } from "../../src/scene/headlines.ts";
import { outletById } from "../../src/scene/outlets.ts";
import { words } from "./text.ts";

/** Share of words two headlines must have in common to be the same one, lightly edited. */
const SAME = 0.8;
/** Shorter headlines than this can be alike by chance. */
const MIN_WORDS = 4;

const wordsOf = (title: string) => new Set(words(title));

function sameWords(a: Set<string>, b: Set<string>): boolean {
  if (Math.min(a.size, b.size) < MIN_WORDS) return false;
  const shared = [...a].filter((w) => b.has(w)).length;
  return shared / (a.size + b.size - shared) >= SAME;
}

/** The headlines without the republishers' copies of articles we also have from the source. */
export function withoutReprints(headlines: Headline[]): Headline[] {
  const republishes = (h: Headline) => outletById(h.outlet)?.republishes === true;
  const originals = headlines.filter((h) => !republishes(h)).map((h) => wordsOf(h.title));
  return headlines.filter((h) => {
    if (!republishes(h)) return true;
    // AllAfrica puts the country first ("Nigeria: …"); the original doesn't.
    const own = wordsOf(h.title.replace(/^[^:]{2,40}:\s+/, ""));
    return !originals.some((o) => sameWords(own, o));
  });
}
