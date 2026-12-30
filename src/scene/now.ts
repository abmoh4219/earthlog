// The "Now" view's logic, shared by the page (server render) and its live client. Pure.
// Stories are re-ranked at the moment of viewing, not when the headlines were collected: a
// story that was breaking three hours ago is not breaking any more.
import type { Cluster, Headline, NowFile } from "./headlines.ts";
import { heatOf, normalise } from "./hot.ts";
import { outletById, type Region } from "./outlets.ts";
import type { Region as WorldRegion } from "./regions.ts";
import type { Topic } from "./topics.ts";
import { independentOutlets } from "./wire.ts";

/** What the reader narrowed the news to: topics and regions (any of each; empty = all). */
export interface NowFilter {
  topics?: readonly Topic[];
  regions?: readonly WorldRegion[];
}

/** Whether a story passes the reader's filter (a bare topic is a one-topic filter). */
export function passes(cluster: Cluster, filter?: Topic | NowFilter): boolean {
  if (!filter) return true;
  const f: NowFilter = typeof filter === "string" ? { topics: [filter] } : filter;
  if (f.topics?.length && !f.topics.includes(cluster.topic)) return false;
  if (f.regions?.length && !(cluster.region && f.regions.includes(cluster.region))) return false;
  return true;
}

export const WINDOWS = ["1h", "3h", "24h"] as const;
export type NowWindow = (typeof WINDOWS)[number];
const HOURS: Record<NowWindow, number> = { "1h": 1, "3h": 3, "24h": 24 };
const HOUR = 3_600_000;

export interface NowStory {
  cluster: Cluster;
  /** The story's headlines inside the window, newest first. */
  headlines: Headline[];
  /** Distinct outlets inside the window, in order of first report. */
  outlets: string[];
  /** 0–100 within the window, at the moment of viewing. */
  heat: number;
  breaking: boolean;
}

/**
 * Whether a story is confirmed on Now (ADR-0021): two or more outlets each reported it (one
 * agency's report carried by two counts once), or a lone report names a subject with its own
 * Wikipedia article and was filmed through it.
 */
export function worthListing(cluster: Cluster, headlines: readonly Headline[]): boolean {
  return (
    independentOutlets(headlines).length >= 2 || (cluster.nowFilm === true && !!cluster.context)
  );
}

/** Stories with at least one headline in the window, hottest first; optionally filtered. */
export function storiesIn(
  file: NowFile,
  window: NowWindow,
  now: number,
  filter?: Topic | NowFilter,
): NowStory[] {
  const byId = new Map(file.headlines.map((h) => [h.id, h]));
  const since = now - HOURS[window] * HOUR;
  const picked = file.clusters.flatMap((cluster) => {
    if (!passes(cluster, filter)) return [];
    // Earthlog lists what it can explain or what the newsrooms agree on (ADR-0021): a story
    // with a film, or one told by two or more outlets. A lone report with nothing to explain
    // (an opinion piece, a feature) stays in the data, for editions to credit, but not here;
    // hard news from one outlet is a card (cardsIn).
    const all = cluster.headlines.flatMap((id) => byId.get(id) ?? []);
    if (!worthListing(cluster, all)) return [];
    const inside = all.filter((h) => Date.parse(h.t) >= since && Date.parse(h.t) <= now);
    if (!inside.length) return [];
    const outlets = [
      ...new Set([...inside].sort((a, b) => a.t.localeCompare(b.t)).map((h) => h.outlet)),
    ];
    return [
      {
        cluster,
        headlines: inside,
        outlets,
        raw: heatOf(inside, now).raw,
        breaking: heatOf(all, now).breaking,
      },
    ];
  });
  const heats = normalise(picked.map((p) => p.raw));
  return picked
    .map(({ raw: _raw, ...p }, i) => ({ ...p, heat: heats[i] ?? 0 }))
    .sort(
      (a, b) =>
        Number(b.breaking) - Number(a.breaking) ||
        b.heat - a.heat ||
        (b.headlines[0]?.t ?? "").localeCompare(a.headlines[0]?.t ?? ""),
    );
}

/**
 * The part of the file the site shows: the stories and cards of the last 24 hours, each with all
 * its headlines (breaking looks at a story's first report). Same format, so every function here
 * gives the same answer from it, at the time of collection or later. What it leaves out: older
 * stories, and lone reports that are never listed.
 */
export function lastDay(file: NowFile): NowFile {
  const byId = new Map(file.headlines.map((h) => [h.id, h]));
  const since = Date.parse(file.generatedAt) - HOURS["24h"] * HOUR;
  const clusters = file.clusters.filter((c) => {
    const all = c.headlines.flatMap((id) => byId.get(id) ?? []);
    return all.some((h) => Date.parse(h.t) >= since) && (c.card || worthListing(c, all));
  });
  const used = new Set(clusters.flatMap((c) => c.headlines));
  return { ...file, headlines: file.headlines.filter((h) => used.has(h.id)), clusters };
}

/** Hard news one outlet has reported so far: a headline and its link, never a film. */
export interface NowCard {
  cluster: Cluster;
  /** The report shown: the newest in the window. */
  headline: Headline;
  /** The same agency report in other outlets, one headline each. */
  copies: Headline[];
}

/** The lone reports with a card in a window, newest first (ADR-0023). They have no rank. */
export function cardsIn(
  file: NowFile,
  window: NowWindow,
  now: number,
  filter?: Topic | NowFilter,
): NowCard[] {
  const byId = new Map(file.headlines.map((h) => [h.id, h]));
  const since = now - HOURS[window] * HOUR;
  return file.clusters
    .flatMap((cluster): NowCard[] => {
      if (!cluster.card || !passes(cluster, filter)) return [];
      const all = cluster.headlines
        .flatMap((id) => byId.get(id) ?? [])
        .sort((a, b) => b.t.localeCompare(a.t));
      if (worthListing(cluster, all)) return [];
      const [headline, ...rest] = all.filter(
        (h) => Date.parse(h.t) >= since && Date.parse(h.t) <= now,
      );
      if (!headline) return [];
      const copies = rest.filter(
        (h, i) =>
          h.outlet !== headline.outlet && rest.findIndex((x) => x.outlet === h.outlet) === i,
      );
      return [{ cluster, headline, copies }];
    })
    .sort((a, b) => b.headline.t.localeCompare(a.headline.t));
}

/**
 * How many stories each window holds (for the tabs). Cards aren't
 * stories yet, so they are counted apart, beside their own heading.
 */
export function windowCounts(
  file: NowFile,
  now: number,
  filter?: Topic | NowFilter,
): Record<NowWindow, number> {
  return Object.fromEntries(
    WINDOWS.map((w) => [w, storiesIn(file, w, now, filter).length]),
  ) as Record<NowWindow, number>;
}

/**
 * A blind spot: several outlets reported it, all from one part of the world. Returns that
 * region, to say "Only outlets based in Europe reported this".
 */
export function blindSpot(outlets: string[]): Region | undefined {
  if (outlets.length < 2) return undefined;
  const regions = new Set(outlets.map((o) => outletById(o)?.region));
  const [only] = [...regions];
  return regions.size === 1 && only ? only : undefined;
}

/** "just now", "12 min ago", "3 h ago", "2 days ago". */
export function ago(iso: string, now: number): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 2) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Minutes between two news collections: a timer starts the job (.github/workflows/news.yml). */
export const COLLECT_EVERY_MIN = 30;

/**
 * Whether the news is older than it should be: two collections missed. The page then says the
 * update is late instead of promising a time, because the free timers it rests on can slip.
 */
export function isLate(generatedAt: string, now: number): boolean {
  return now - Date.parse(generatedAt) > 2 * COLLECT_EVERY_MIN * 60_000;
}
