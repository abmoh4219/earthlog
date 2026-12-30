// One story told by several outlets: headlines grouped by what they say. Pure.
// One story is one event (what led to it and what followed it included), so groups are always
// compared as wholes: the two most alike groups join, their words are pooled, and the search
// starts again. Linking single headlines instead let one shared word chain six events into one
// story ("Russian strikes" → "Israeli strikes" → "Gaza" → "Eisenkot"; 62 headlines, 25 December
// 2026). When unsure, headlines stay apart: two small true stories beat one false one.
// Thresholds were set by reading the stories of six recorded days, 8 November to 25 December
// 2026; two of them are the fixtures of test/news.test.ts and test/cluster.test.ts.

import type { Headline } from "../../src/scene/headlines.ts";
import { isLoaded } from "../lenses/neutral.ts";
import { DEMONYMS } from "./demonyms.ts";
import type { Placer } from "./place.ts";
import { idfOf, isTitleCase, similarity, words } from "./text.ts";

/** How alike two groups must be (cosine of their pooled, IDF-weighted words) to be one story. */
export const LINK_THRESHOLD = 0.34;
/**
 * The bar for two groups about the same city or region that also share a word telling of it:
 * one event is often told in different words ("Krakow gun attack", "Kraków gunman").
 */
export const SAME_PLACE_THRESHOLD = 0.26;
const MAX_GAP_MS = 36 * 3_600_000;
/** Cities and regions further apart than this are two scenes, so two events. */
const FAR_KM = 200;
/** A word tells of a place when at least this share of the headlines using it name the place. */
const TELLING_SHARE = 0.6;

type Place = ReturnType<Placer["mentions"]>[number];

/**
 * A headline's tokens. A named place becomes one canonical token and its words are removed,
 * so "Yemen" counts once (not as "yemen", "@yemen" and "@ye"); a city also adds its country,
 * which is how "Krakow gunman" meets "Poland mourns".
 */
export function tokensOf(title: string, placer?: Placer): Set<string> {
  return withPlaces(title, placer?.mentions(title) ?? []);
}

function withPlaces(title: string, places: Place[]): Set<string> {
  const set = new Set(words(title));
  for (const e of places) {
    for (const w of words(e.name)) set.delete(w);
    if (e.kind === "country") set.add(`@${(e.country ?? e.name).toLowerCase()}`);
    else {
      set.add(`@${e.name.toLowerCase()}`);
      if (e.country) set.add(`@${e.country.toLowerCase()}`);
    }
  }
  return set;
}

/**
 * The places a headline names. The placer reads whole words, so the pairs headlines write with
 * a hyphen ("Russia-Ukraine ceasefire") are read half by half when both halves are places.
 */
function placesIn(title: string, placer: Placer): Place[] {
  const found = placer.mentions(title);
  for (const word of title.split(/\s+/)) {
    if (!word.includes("-") || placer.mentions(word).length) continue;
    const halves = word.split("-").map((w) => placer.mentions(w));
    if (!halves.every((h) => h.length)) continue;
    for (const e of halves.flat())
      if (!found.some((f) => f.name === e.name && f.kind === e.kind)) found.push(e);
  }
  return found;
}

const DEMONYM_WORDS = Object.entries(DEMONYMS).map(([name, code]) => ({
  re: new RegExp(`\\b${name}s?\\b`),
  words: words(name),
  code,
}));

/**
 * The tokens that say what happened, for comparing stories. Demonyms go too: "Israeli" is
 * where, not what, and as a word it made every story of a country look alike.
 */
function eventTokens(title: string, places: Place[]): Set<string> {
  const set = withPlaces(title, places);
  for (const d of DEMONYM_WORDS)
    if (places.some((e) => e.country === d.code) && d.re.test(title))
      for (const w of d.words) set.delete(w);
  return set;
}

const isPlace = (t: string) => t.startsWith("@");

/** The keys counted at least `min` times. */
const atLeast = <K>(counts: Map<K, number>, min: number): K[] =>
  [...counts].filter(([, n]) => n >= min).map(([k]) => k);

function count<K>(lists: K[][]): Map<K, number> {
  const counts = new Map<K, number>();
  for (const list of lists) for (const k of list) counts.set(k, (counts.get(k) ?? 0) + 1);
  return counts;
}

/** Distance on a flat map: good enough to tell one city from the next. */
function km(a: Place, b: Place): number {
  const rad = Math.PI / 180;
  const x = (a.lon - b.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return 6371 * Math.hypot(x, (a.lat - b.lat) * rad);
}

/** A group as it grows: its headlines and what they say together. */
interface Profile {
  members: number[];
  /** Every token, weighted by IDF, each headline counting the same. */
  weights: Map<string, number>;
  norm: number;
  /** Place tokens (countries included) in a third or more of the headlines that name a place. */
  areas: string[];
  /** Cities and regions in at least half of all its headlines: where it happens. */
  scenes: Place[];
  first: number;
  last: number;
}

/** Joins the two most alike groups, again and again, until no two are alike enough. */
function groups(
  items: Headline[],
  tokens: Set<string>[],
  idf: Map<string, number>,
  places: Place[][],
): number[][] {
  const scenesOf = places.map((p) => p.filter((e) => e.kind !== "country"));
  const profile = (
    members: number[],
    weights: Map<string, number>,
    first: number,
    last: number,
  ): Profile => {
    const placed = members.map((m) => [...(tokens[m] ?? [])].filter(isPlace));
    const naming = placed.filter((p) => p.length).length;
    return {
      members,
      weights,
      norm: Math.hypot(...weights.values()) || 1,
      areas: atLeast(count(placed), naming / 3),
      scenes: atLeast(count(members.map((m) => scenesOf[m] ?? [])), members.length / 2),
      first,
      last,
    };
  };
  const single = (h: Headline, i: number): Profile => {
    const own = [...(tokens[i] ?? [])].map((t) => [t, idf.get(t) ?? 1] as const);
    const norm = Math.hypot(...own.map(([, w]) => w)) || 1;
    const t = Date.parse(h.t);
    return profile([i], new Map(own.map(([k, w]) => [k, w / norm])), t, t);
  };
  const join = (a: Profile, b: Profile): Profile => {
    const weights = new Map(a.weights);
    for (const [t, w] of b.weights) weights.set(t, (weights.get(t) ?? 0) + w);
    return profile(
      [...a.members, ...b.members],
      weights,
      Math.min(a.first, b.first),
      Math.max(a.last, b.last),
    );
  };

  /** "gunman" is only ever Krakow's; "strike", "ceasefire" or "Christmas" are everyone's. */
  const telling = (word: string, scenes: Place[]): boolean => {
    let uses = 0;
    let here = 0;
    tokens.forEach((set, i) => {
      if (!set.has(word)) return;
      uses++;
      if (scenesOf[i]?.some((e) => scenes.includes(e))) here++;
    });
    return here >= uses * TELLING_SHARE;
  };

  /** How alike two groups are, or 0 when they can't be one story. */
  const alike = (a: Profile, b: Profile): number => {
    if (a.first - b.last > MAX_GAP_MS || b.first - a.last > MAX_GAP_MS) return 0;
    // Two countries, two events, however alike the words ("death toll rises" in Peru, in Serbia).
    if (a.areas.length && b.areas.length && !a.areas.some((p) => b.areas.includes(p))) return 0;
    // One country, two far cities: two events (Crimea's bridge, the strikes on Zaporizhzhia).
    if (
      a.scenes.length &&
      b.scenes.length &&
      !a.scenes.some((p) => b.scenes.some((q) => km(p, q) < FAR_KM))
    )
      return 0;
    // At least two shared tokens, one of them a word: a place alone is not a story.
    const shared: string[] = [];
    let dot = 0;
    for (const [t, w] of a.weights) {
      const other = b.weights.get(t);
      if (other === undefined) continue;
      shared.push(t);
      dot += w * other;
    }
    const said = shared.filter((t) => !isPlace(t));
    if (shared.length < 2 || !said.length) return 0;
    const score = dot / (a.norm * b.norm);
    if (score >= LINK_THRESHOLD) return score;
    if (score < SAME_PLACE_THRESHOLD) return 0;
    const same = a.scenes.filter((p) => b.scenes.includes(p));
    return same.length && said.some((w) => telling(w, same)) ? score : 0;
  };

  // Every pair that could join, kept up to date as groups grow; a joined group keeps the
  // first one's slot and empties the second's.
  const slots: (Profile | undefined)[] = items.map(single);
  const scores = items.map(() => new Map<number, number>());
  const compare = (i: number, j: number) => {
    const a = slots[i];
    const b = slots[j];
    const score = a && b ? alike(a, b) : 0;
    const row = scores[Math.min(i, j)];
    if (score) row?.set(Math.max(i, j), score);
    else row?.delete(Math.max(i, j));
  };
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) compare(i, j);
  for (;;) {
    let best = { score: 0, i: -1, j: -1 };
    scores.forEach((row, i) => {
      for (const [j, score] of row) if (score > best.score) best = { score, i, j };
    });
    const a = slots[best.i];
    const b = slots[best.j];
    if (!a || !b) break;
    slots[best.i] = join(a, b);
    slots[best.j] = undefined;
    for (let k = 0; k < items.length; k++) {
      if (k !== best.j) compare(best.j, k);
      if (k !== best.i) compare(best.i, k);
    }
  }
  return slots.flatMap((p) => (p ? [p.members] : []));
}

export interface HeadlineGroup {
  headlines: Headline[];
  /** The headline most like the others: the group's name. */
  title: string;
}

export function clusterHeadlines(items: Headline[], placer?: Placer): HeadlineGroup[] {
  const places = items.map((h) => (placer ? placesIn(h.title, placer) : []));
  const tokens = items.map((h, i) => eventTokens(h.title, places[i] ?? []));
  const idf = idfOf(tokens);
  const group = (idx: number[]): HeadlineGroup => {
    let best = idx[0] ?? 0;
    let bestScore = -1;
    for (const i of idx) {
      let s = 0;
      for (const j of idx)
        if (i !== j) s += similarity(tokens[i] as Set<string>, tokens[j] as Set<string>, idf);
      // A headline that reads well names the story: not a question, not Title Case, not
      // prefixed with a label ("Egypt: Egypt Train Crash…"), unless nothing else is there.
      const title = (items[i] as Headline).title;
      if (/\?\s*$/.test(title) || isTitleCase(title) || /^[^:]{2,32}:\s/.test(title)) s *= 0.5;
      // A headline that passes a judgement names a story only when no other does.
      if (isLoaded(title)) s *= 0.01;
      if (s > bestScore) {
        bestScore = s;
        best = i;
      }
    }
    const headlines = idx.map((i) => items[i] as Headline).sort((a, b) => b.t.localeCompare(a.t));
    return { headlines, title: (items[best] as Headline).title };
  };
  return groups(items, tokens, idf, places).map(group);
}
