// The "fountains" move: a row of measured heights, one jet of lava for each, drawn over the real
// ground. The file's schema and all the timing are here, pure; fountain-shaders.ts draws it.
// Side by side is our arrangement, not how it happened: the screen must say so.
import { z } from "zod";
import { type Fountains, ms } from "../scene/schema.ts";
import { clamp, groundAt, smoothstep } from "./model.ts";

/** public/scenes/<id>/data/<name>.json: only the ground. The heights are in the scene, cited. */
export const FountainModel = z
  .object({
    lat: z.number(),
    lon: z.number(),
    /** Side of the square, metres. */
    S: z.number().positive(),
    /** Ground heights in metres on a G × G grid, row 0 at the north edge. */
    G: z.number().int().min(2),
    h: z.array(z.number()),
    /** The row runs west to east: metres between two, and metres south of the centre. */
    row: z.object({ gap: z.number().positive(), z: z.number() }),
  })
  .refine((m) => m.h.length === m.G * m.G, "the grid of heights has holes")
  .refine((m) => Math.abs(m.row.z) < m.S / 2, "the row is off the ground");
export type FountainModel = z.infer<typeof FountainModel>;

/** The layer's steps as cues: seconds from its start, fountains by their place in the row. */
export function toCues({ row, steps }: Fountains, from: number): FountainCue[] {
  const at = (t: string) => (ms(t) - from) / 1000;
  const place = (n: number) => row.findIndex((f) => f.n === n);
  return steps.map((s): FountainCue => {
    const start = { at: at(s.t) };
    if (s.show === "play")
      return {
        ...start,
        show: s.show,
        first: place(s.first),
        last: place(s.last),
        until: at(s.until),
      };
    if (s.show === "measure")
      return { ...start, show: s.show, index: place(s.n), until: at(s.until) };
    if (s.show === "last") return { ...start, show: s.show, index: place(s.n) };
    return { ...start, show: s.show };
  });
}

// ── The row ───────────────────────────────────────────────────────────────────

/** Metres east of the centre for fountain `i`. */
export const rowX = (i: number, count: number, gap: number) => (i - (count - 1) / 2) * gap;

/**
 * Every jet starts at one level, the highest ground under the row, so that their tops compare.
 * On lower ground a jet therefore starts in the air; with a flat crater floor nobody sees it.
 */
export function rowLevel(m: FountainModel, count: number): number {
  let level = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < count; i++)
    level = Math.max(level, groundAt(m, rowX(i, count, m.row.gap), m.row.z));
  return level;
}

/** Index of the tallest; the first of them if several share the height. */
export const tallest = (row: readonly { metres: number }[]) =>
  row.reduce((best, f, i) => (f.metres > (row[best]?.metres ?? 0) ? i : best), 0);

// ── One drop of lava: thrown up and falling back, at real speed ───────────────

const GRAVITY = 9.81;
/** Metres a second it must leave the ground with to reach `metres`, without air resistance. */
export const launchSpeed = (metres: number) => Math.sqrt(2 * GRAVITY * metres);
/** Seconds until it is back on the ground. */
export const airTime = (metres: number) => (2 * launchSpeed(metres)) / GRAVITY;
export const dropHeight = (metres: number, age: number) =>
  Math.max(0, launchSpeed(metres) * age - (GRAVITY / 2) * age * age);

/** Seconds over which a fountain that ends grows lower, until nothing leaves the ground. */
export const DYING = 6;
/** Seconds after its end until the last of its lava is down again. */
export function lastLanding(metres: number): number {
  const full = airTime(metres);
  // Of all drops thrown while it dies, the one that lands last (the top of a parabola).
  const share = Math.min(1, full / (2 * DYING));
  return full * share - DYING * share * share;
}

// ── When ──────────────────────────────────────────────────────────────────────

/** What the row does, in seconds from the layer's start. Counts are indexes into `fountains`. */
export type FountainCue =
  /** Fountains `first`..`last` start one after another between `at` and `until`. */
  | { at: number; show: "play"; first: number; last: number; until: number }
  /** Everything stops; what is in the air still falls. */
  | { at: number; show: "stop" }
  /** Everything that has played so far starts again. */
  | { at: number; show: "resume" }
  /** One stands out, beside a line at a known height. */
  | { at: number; show: "measure"; index: number; until: number }
  /** The newest one, in front, with its lava spreading over the ground. */
  | { at: number; show: "last"; index: number };

export interface Lit {
  /** Drops leave the ground from here… */
  from: number;
  /** …until here. */
  until: number;
}

/** The spans in which each fountain throws lava. Empty when no cue starts it. */
export function litSpans(cues: readonly FountainCue[], count: number): Lit[][] {
  const spans: Lit[][] = Array.from({ length: count }, () => []);
  const start = (i: number, at: number) => {
    const own = spans[i];
    if (own && own.at(-1)?.until !== Number.POSITIVE_INFINITY)
      own.push({ from: at, until: Number.POSITIVE_INFINITY });
  };
  for (const cue of cues) {
    if (cue.show === "play") {
      const n = cue.last - cue.first;
      for (let i = cue.first; i <= cue.last; i++) {
        // The first few take their time, so the eye learns the rhythm; then they hurry.
        const u = n > 0 ? ((i - cue.first) / n) ** 0.85 : 0;
        start(i, cue.at + (cue.until - cue.at) * u);
      }
    } else if (cue.show === "last") start(cue.index, cue.at);
    else if (cue.show === "stop") {
      for (const own of spans) {
        const open = own.at(-1);
        if (open?.until === Number.POSITIVE_INFINITY) open.until = Math.max(open.from, cue.at);
      }
    } else if (cue.show === "resume")
      spans.forEach((own, i) => {
        if (own.length) start(i, cue.at);
      });
  }
  return spans;
}

/** Does fountain throw at time `t`? */
export const throws = (spans: readonly Lit[], t: number) =>
  spans.some((s) => t >= s.from && t < s.until);

/** Is any of its lava still in the air at `t`? */
export const inAir = (spans: readonly Lit[], t: number, metres: number) =>
  spans.some((s) => t > s.from && t < s.until + lastLanding(metres));

export interface FountainMoment {
  /** The one whose number and day are on screen; -1 for none. */
  current: number;
  /** 0..1: one stands out beside the measuring line. */
  measure: number;
  measured: number;
  /** 0..1: how far the newest one's lava has spread. */
  spread: number;
  /** 0..1: how brightly it still glows. */
  hot: number;
  /** The first and last jet that light the ground, and how strongly. */
  glow: { first: number; last: number; strength: number };
}

/**
 * Everything about the row at one moment; depends on nothing but `t`. `still` (reduced motion)
 * is the finished row: all of them standing, none singled out.
 */
export function momentAt(
  t: number,
  cues: readonly FountainCue[],
  count: number,
  still = false,
): FountainMoment {
  if (still)
    return {
      current: -1,
      measure: 0,
      measured: -1,
      spread: 0,
      hot: 0,
      glow: { first: 0, last: count - 1, strength: 1 },
    };
  const spans = litSpans(cues, count);
  let started = -1;
  let first = -1;
  let last = -1;
  let strength = 0;
  spans.forEach((own, i) => {
    const from = own.findLast((s) => s.from <= t);
    if (!from) return;
    // Named after its first start: one that merely starts again doesn't take the screen back.
    if ((own[0]?.from ?? 0) >= (spans[started]?.[0]?.from ?? 0)) started = i;
    // Dies away in 1.6 s by choice. The last drops fall for longer (airTime), but dim and few.
    const s = smoothstep(0, 1.4, t - from.from) * (1 - smoothstep(0, 1.6, t - from.until));
    if (s <= 0) return;
    if (first < 0) first = i;
    last = i;
    strength = Math.max(strength, s);
  });
  let measure = 0;
  let measured = -1;
  let spread = 0;
  let hot = 0;
  let quiet = false;
  for (const cue of cues) {
    if (cue.at > t) break;
    quiet = cue.show === "stop";
    if (cue.show === "measure") {
      const on = smoothstep(0, 1.4, t - cue.at) * (1 - smoothstep(-0.8, 0, t - cue.until));
      if (on > 0) {
        measure = on;
        measured = cue.index;
      }
    } else if (cue.show === "last") {
      spread = smoothstep(0, 4.9, t - cue.at);
      hot = spread;
    } else if (cue.show === "stop") hot *= 1 - 0.75 * smoothstep(0, 6, t - cue.at);
  }
  return {
    current: quiet ? -1 : measure > 0.5 ? measured : started,
    measure,
    measured,
    spread: clamp(spread, 0, 1),
    hot: clamp(hot, 0, 1),
    glow: { first, last, strength },
  };
}
