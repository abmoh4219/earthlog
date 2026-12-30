// The front page's stories (docs/team/design/front-page.md, ADR-0033): the hand-made or baked
// file, and what the page may show at a given moment. Pure, and every function takes `now`.
// Shared with Node scripts, so imports use .ts extensions and no "@/" alias.
import { z } from "zod";
import { isGrave } from "./flag.ts";
import type { Headline, NowFile } from "./headlines.ts";
import { type NowStory, storiesIn } from "./now.ts";
import { IsoUtc } from "./schema.ts";

const HOUR = 3_600_000;
/** A front story older than this isn't news any more, and leaves the page. */
export const FRONT_HOURS = 24;

const Hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const Point = z.tuple([z.number(), z.number(), z.number()]);

/** How the 3D engine looks at the place: PlaceShot in src/world/place.ts, without `grave`. */
export const FrontShot = z.object({
  eye: Point,
  target: Point,
  look: z.object({
    land: Hex,
    green: Hex,
    wood: Hex,
    water: Hex,
    road: Hex,
    edge: Hex,
    tints: z.array(Hex).length(4),
    roofs: z.array(Hex).length(3),
  }),
  typicalHeight: z.number().positive(),
});

export const FrontStory = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    /** The baked place in public/places/. */
    model: z.string().regex(/^[a-z0-9-]+\.json$/),
    /** A picture of the same view in public/front/, shown before and without the 3D. */
    still: z
      .string()
      .regex(/^[a-z0-9-]+\.(webp|jpg)$/)
      .optional(),
    /** Where it happened, as the report says. Never the outlet's own city. */
    place: z.string().min(1),
    spot: z.string().min(1),
    zone: z.string().refine((zone) => {
      try {
        new Intl.DateTimeFormat("en-GB", { timeZone: zone });
        return true;
      } catch {
        return false;
      }
    }, "not a time zone"),
    /** ISO alpha-2 of the ground it happened on. Null for deaths, attacks and disputed ground. */
    flag: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable(),
    grave: z.boolean(),
    headline: z.string().min(1),
    sentence: z.string().min(1),
    /** When the linked report was published or last updated (UTC). */
    at: IsoUtc,
    /** Never a bare list: the film of this story, or its report. */
    action: z.object({
      label: z.string().min(1),
      href: z
        .string()
        .regex(/^(\/[^/]|https:\/\/)/)
        .refine((h) => h !== "/now", "/now alone is not this story"),
    }),
    source: z.object({
      name: z.string().min(1),
      url: z.url(),
      /** The report's exact words. Passages that don't follow each other are split by " … ". */
      quote: z.string().min(1),
    }),
    /** The same news in the Now list (cluster ids), so it isn't told twice. */
    now: z.array(z.string()).default([]),
    shot: FrontShot,
  })
  .refine((s) => !(s.grave && s.flag), "no flag over deaths or attacks");
export type FrontStory = z.infer<typeof FrontStory>;

export const FrontFile = z.object({ version: z.literal(1), stories: z.array(FrontStory).max(5) });
export type FrontFile = z.infer<typeof FrontFile>;

/** The front stories that are still news at `now`, in the file's order. */
export function freshFront(stories: readonly FrontStory[], now: number): FrontStory[] {
  return stories.filter((s) => {
    const age = now - Date.parse(s.at);
    return age <= FRONT_HOURS * HOUR;
  });
}

/** One story of the Now list, as the front page writes it. */
export interface FrontRow {
  id: string;
  title: string;
  /** The place, only when the headlines name it; otherwise the page shows the topic. */
  place?: string;
  flag?: string;
  topic: NowStory["cluster"]["topic"];
  /** The newest report in the window. */
  at: string;
  outlets: number;
  grave: boolean;
}

/** What the page knows about flags: which pictures exist, and ground no flag may cover. */
export interface FlagRules {
  codes: readonly string[];
  /** [lon, lat] of points on disputed ground (src/scene/disputed.json). */
  disputed: readonly (readonly [number, number])[];
}

const SHORT: Record<string, RegExp> = {
  "United States of America": /\b(U\.S\.|US|USA|United States|America)(?![a-z])/,
  "United Kingdom": /\b(U\.K\.|UK|Britain|United Kingdom)(?![a-z])/,
};

/** "Nigeria: Canada and Mexico…": AllAfrica files every report under the outlet's country. */
const FILED = /^[A-Z][\w' -]{2,30}: /;

/** Do the headlines themselves name the place? A guess from the outlet's own country doesn't. */
export function placeIsSaid(name: string, headlines: readonly Pick<Headline, "title">[]) {
  const said = SHORT[name];
  return headlines.some((h) => {
    const title = h.title.replace(FILED, "");
    return said ? said.test(title) : title.toLowerCase().includes(name.toLowerCase());
  });
}

/** An American voice in a title about elsewhere: news about that place, not in it. */
const FROM_US = /\b(U\.S\.|US|USA|Trump|Rubio|Washington)(?![a-z])/;

/**
 * A flag says WHERE it happened, never whom it is about: a Trump statement about Cuba gets no
 * Cuban flag. So the title itself has to name the place, and nobody speaking from America.
 */
function flagFits(name: string, title: string): boolean {
  return placeIsSaid(name, [{ title }]) && (name in SHORT || !FROM_US.test(title));
}

/** Closer than this to disputed ground, a town gets no flag. */
const DISPUTED_KM = 150;

function nearDisputed(lon: number, lat: number, points: FlagRules["disputed"]): boolean {
  const rad = Math.PI / 180;
  return points.some(([x, y]) => {
    const cos =
      Math.sin(lat * rad) * Math.sin(y * rad) +
      Math.cos(lat * rad) * Math.cos(y * rad) * Math.cos((lon - x) * rad);
    return Math.acos(Math.min(1, cos)) * 6371 < DISPUTED_KM;
  });
}

/**
 * The rows under the first screen: the hottest stories of the last 24 hours, without the ones
 * the first screen already tells.
 */
export function restOfNow(
  file: NowFile,
  now: number,
  told: readonly FrontStory[],
  flags: FlagRules,
  most = 22,
): FrontRow[] {
  const skip = new Set(told.flatMap((s) => s.now));
  return storiesIn(file, "24h", now)
    .filter((s) => !skip.has(s.cluster.id))
    .slice(0, most)
    .map((s) => row(s, flags));
}

function row({ cluster, headlines, outlets }: NowStory, flags: FlagRules): FrontRow {
  const newest = headlines[0];
  // A running story can keep a title from days ago ("kill at least 13"), beside today's time.
  // Here the title is always one of the last 24 hours.
  const title = headlines.some((h) => h.title === cluster.title)
    ? cluster.title
    : (newest?.title ?? cluster.title);
  const grave = isGrave({ title, subtitle: "", beats: [] });
  const at = cluster.place;
  const said = at && placeIsSaid(at.name, headlines) ? at : undefined;
  const flag =
    said?.country &&
    !grave &&
    flagFits(said.name, title) &&
    flags.codes.includes(said.country) &&
    (said.basis === "country" || !nearDisputed(said.lon, said.lat, flags.disputed))
      ? said.country
      : undefined;
  return {
    id: cluster.id,
    title,
    ...(said
      ? { place: said.name === "United States of America" ? "United States" : said.name }
      : {}),
    ...(flag ? { flag } : {}),
    topic: cluster.topic,
    at: newest?.t ?? cluster.last,
    outlets: outlets.length,
    grave,
  };
}

/** "20:04" in a time zone. Only for the browser: a page built hours ago can't know it. */
export function localTime(zone: string, now: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
}

/** The light in a word, from the sun's altitude in degrees. */
export function lightWord(altitude: number): string {
  if (altitude > 6) return "daylight";
  if (altitude > -0.8) return "low sun";
  return altitude > -9 ? "twilight" : "night";
}
