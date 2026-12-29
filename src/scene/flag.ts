// The flag that fills a country: which film gets one, when, and how strong it is.
// Pure rules, no Cesium here. A flag means WHERE it happened, never who did it.
// The pictures are baked by scripts/flags.ts; the ground they never cover is in disputed.json.
import { z } from "zod";
import { cameraAt, centralAngle } from "./camera.ts";
import type { LayerData, LayerRef, Scene } from "./schema.ts";
import { ms } from "./schema.ts";

const Box = z.tuple([z.number(), z.number(), z.number(), z.number()]);

/** public/geo/flags/<code>.json: the outline of one baked picture, or why there is none. */
export const FlagShape = z.object({
  code: z.string(),
  name: z.string(),
  /** Why there is no picture; `disputed` also takes the border away. */
  none: z.string().optional(),
  disputed: z.boolean().optional(),
  /** West, south, east, north of the picture. East can pass 180 (Fiji, Russia). */
  box: Box.optional(),
  /** The box of the main land, which has to fit in view; far islands don't count. */
  main: Box.optional(),
  /** Flat [lon, lat, …] outlines traced from the picture. Holes are rings too (Lesotho). */
  rings: z.array(z.array(z.number())).default([]),
  /** Points on the coast that are far from any other country's land, flat [lon, lat, …]. */
  shore: z.array(z.number()).default([]),
  /** Far parts with a picture of their own (French Guiana): its file name and box. */
  parts: z.array(z.object({ file: z.string(), box: Box })).default([]),
});
export type FlagShape = z.infer<typeof FlagShape>;

type LonLat = { lon: number; lat: number };

/** `lon` moved by whole turns until it lies within half a turn of `near`. */
const wrapNear = (lon: number, near: number) => lon + Math.round((near - lon) / 360) * 360;

/** Even-odd test over every ring at once, so a hole counts as outside. */
export function insideRings({ lon, lat }: LonLat, rings: readonly number[][]): boolean {
  let inside = false;
  for (const ring of rings) {
    const x = wrapNear(lon, ring[0] ?? 0);
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [xi = 0, yi = 0, xj = 0, yj = 0] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
      if (yi > lat !== yj > lat && x < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/**
 * How far off an open coast a place still counts as the country. Harbours sit outside a traced
 * outline, and small islands are too small to have one. Never used near other countries' land.
 */
const SHORE_KM = 30;

/** Is the place on ground this picture covers? Disputed ground is outside every outline. */
export function placeInShape(place: LonLat, shape: Pick<FlagShape, "rings" | "shore">): boolean {
  if (insideRings(place, shape.rings)) return true;
  for (let i = 0; i + 1 < shape.shore.length; i += 2) {
    const km =
      centralAngle(place.lon, place.lat, shape.shore[i] ?? 0, shape.shore[i + 1] ?? 0) * 6371;
    if (km < SHORE_KM) return true;
  }
  return false;
}

/** The far part whose box holds the place, if any. */
export function partFor(place: LonLat, shape: FlagShape): string | undefined {
  return shape.parts.find(({ box: [w, s, e, n] }) => {
    const x = wrapNear(place.lon, (w + e) / 2);
    return x > w - 0.5 && x < e + 0.5 && place.lat > s - 0.5 && place.lat < n + 0.5;
  })?.file;
}

// ── People died: border only ───────────────────────────────────────────────────

/** Words that say somebody died. */
const DEATH =
  /\b(kill(?:s|ed|ing|ings)?|dead|deaths?|die[ds]?|dying|deadl(?:y|ier|iest)|fatal(?:ly|ity|ities)?|murder(?:s|ed|er|ers|ing)?|manslaughter|homicides?|femicides?|massacre[ds]?|genocide|slain|execut(?:es|ed|ions?)|assassinat\w+|suicide|corpses?|casualt(?:y|ies)|funerals?|mourn\w*|drown(?:s|ed|ing)?|perish(?:es|ed)?|behead\w+|lynch\w*|stampedes?|crowd crush|obituar(?:y|ies)|passe[ds] away|lost (?:his|her|their) (?:life|lives)|bodies)\b/i;
/** "(9 July 1995 – 28 December 2026)": often the only sign that a film's person has died. */
const LIFE_DATES =
  /\(\s*(?:born )?(?:\d{1,2} )?\w* ?(?:\d{1,2}, )?\d{4}\s*[–—-]\s*(?:\d{1,2} )?\w* ?(?:\d{1,2}, )?\d{4}\s*\)/;
/** Events that often kill before anyone has counted: when in doubt, no flag. */
const DOUBT =
  /\b(accidents?|survivors?|air ?strikes?|bomb(?:s|ed|ing|ings|er|ardment)|shell(?:ed|ing)|gun(?:man|men|fire)|shoot(?:s|ing|ings)?|shot (?:at|by|in)|stabb(?:ed|ing|ings)|explosions?|blasts?|crash(?:es|ed)?|collaps(?:e|es|ed)|capsiz\w+|shipwrecks?|derail\w*|earthquakes?|tsunami|mudslides?|landslides?|wildfires?|trapped|hostages?|famine|people (?:are |were |still )*missing|missing people)\b/i;
/** The same words where nobody died. */
const HARMLESS =
  /\b(sudden[- ]death|dead heat|dead sea|dead end|walking dead|(?:governing|sporting|sports|regulatory|public|professional|heavenly|celestial) bodies|(?:market|stock|share|price|crypto|currency|bitcoin)s?[- ](?:crash|collapse)\w*|box office bombs?|photo ?shoot\w*|(?:film|movie|principal photography) shoot\w*|shooting (?:guard|star|schedule)s?)\b/gi;

/**
 * True when the film's own words say or suggest that people died. Films carry no such field yet,
 * so this reads the title and every caption (each one cites its evidence). A wrong "yes" costs
 * a flag; a wrong "no" puts a bright flag over a death. So one death word anywhere is enough,
 * and in the title or first two captions so is an event that often kills.
 */
export function isGrave(scene: Pick<Scene, "title" | "subtitle" | "beats">): boolean {
  const clean = (s: string) => s.replace(HARMLESS, " ");
  const all = [scene.title, scene.subtitle, ...scene.beats.map((b) => b.text)].map(clean);
  return (
    all.some((s) => DEATH.test(s) || LIFE_DATES.test(s)) ||
    all.slice(0, 4).some((s) => DOUBT.test(s))
  );
}

// ── Living with the film's other layers ────────────────────────────────────────

/**
 * A film's "here it is" tint: one faint region that is the story's own country. The flag and
 * border say the same thing better, so this fill gives way to them.
 */
export function isLocator(layer: LayerData, countryNames: readonly string[]): boolean {
  const only = layer.kind === "regions" && layer.regions.length === 1 && layer.regions[0];
  return only ? only.opacity <= 0.2 && countryNames.includes(only.name) : false;
}

export interface Span {
  from: number;
  until: number;
}

/**
 * When the film colours the ground as data (results, shaking, prices, outages), the flag is
 * away: the same colours would mean two things. Routes and pins lie on top of it instead.
 */
export function dataSpans(
  layers: readonly LayerData[],
  refs: readonly LayerRef[],
  countryNames: readonly string[],
): Span[] {
  return layers.flatMap((l, i) => {
    if (!["regions", "columns", "lines", "outages"].includes(l.kind)) return [];
    if (isLocator(l, countryNames)) return [];
    const { from, until } = refs[i] ?? {};
    return [
      {
        from: from ? ms(from) : Number.NEGATIVE_INFINITY,
        until: until ? ms(until) : Number.POSITIVE_INFINITY,
      },
    ];
  });
}

// ── When, and how strong ───────────────────────────────────────────────────────

const FLAG_IN_MS = 600;
const FLAG_OUT_MS = 250;
const POINT_IN_MS = 300;
/** Below this share of the fitting distance the flag is gone and the real place is left. */
const GONE_AT = 0.4;
const EARTH_M = 6_371_000;
/** Farther than this no country needs: Russia is allowed to run off the edges. */
const MAX_FIT_M = 9_000_000;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 2;
const smooth = (x: number) => clamp01(x) ** 2 * (3 - 2 * clamp01(x));

/**
 * Distance (metres) from which a box of land just fits in view. `fov` is the angle across the
 * wider side of the screen, as Cesium counts it.
 */
export function fitDistance(
  [w, s, e, n]: readonly [number, number, number, number],
  aspect: number,
  fov = Math.PI / 3,
): number {
  const rad = Math.PI / 180;
  // The box is widest where it is nearest the equator.
  const lat = s < 0 && n > 0 ? 0 : Math.min(Math.abs(s), Math.abs(n));
  const across = (e - w) * rad * EARTH_M * Math.cos(lat * rad);
  const down = (n - s) * rad * EARTH_M;
  const half = Math.tan(fov / 2);
  const [tanX, tanY] = aspect >= 1 ? [half, half / aspect] : [half * aspect, half];
  return Math.min(MAX_FIT_M, Math.max(across / 2 / tanX, down / 2 / tanY));
}

/**
 * The moment the film arrives: the camera is within 15% of its first landing, or of the
 * distance where the country fits, whichever it reaches first. A big country is seen whole
 * only on the way down, so waiting for the landing would miss it.
 */
export function arrivalTime(scene: Pick<Scene, "camera" | "window">, fit: number): number {
  const [first, second] = scene.camera;
  if (!first || !second) return ms(scene.window.start);
  const near = 1.15 * Math.max(fit, second.range);
  const end = ms(second.t);
  for (let t = ms(first.t); t < end; t += 50) {
    const pose = cameraAt(t, scene.camera);
    const off = centralAngle(pose.lon, pose.lat, second.lon, second.lat) * EARTH_M;
    if (pose.range <= near && off < pose.range * 0.25) return t;
  }
  return end;
}

// ── The opening: a line of light draws the border, then the flag pours in ──────

const DRAW_MS = 1200;
const POUR_MS = 900;
const OPENING_MS = DRAW_MS + POUR_MS;
/** However early the camera leaves, less than this would only be a flicker. */
const SHORTEST_OPENING_MS = 500;

/**
 * How long the border and the flag may take together. The camera must not dive, and no data
 * may colour the ground, before the flag is full: then the opening is shortened, never the film.
 */
export function openingTime(
  scene: Pick<Scene, "camera">,
  arrival: number,
  fit: number,
  busy: readonly Span[],
): number {
  let leaves = arrival + OPENING_MS;
  for (const { from } of busy) if (from > arrival) leaves = Math.min(leaves, from - FLAG_OUT_MS);
  for (let t = arrival; t < leaves; t += 50)
    if (cameraAt(t, scene.camera).range < 0.8 * fit) leaves = t;
  return Math.max(SHORTEST_OPENING_MS, leaves - arrival);
}

export interface BorderPath {
  /** The ring, opened opposite the place, so the point nearest to it lies halfway. */
  points: number[];
  /** Length up to each point, 0..1. */
  along: number[];
  /** Where on the line, 0..1, the drawing starts. */
  middle: number;
  /** When this ring starts, as a share of the drawing: islands farther away start later. */
  start: number;
}

/** The outlines, ready to be drawn from the point nearest to the place, both ways round. */
export function borderPaths(rings: readonly number[][], place: LonLat): BorderPath[] {
  const cos = Math.cos((place.lat * Math.PI) / 180);
  const paths = rings.map((ring) => {
    const pts: [number, number][] = [];
    for (let i = 0; i + 1 < ring.length; i += 2) pts.push([ring[i] ?? 0, ring[i + 1] ?? 0]);
    const [first, last] = [pts[0], pts.at(-1)];
    if (first && last && pts.length > 1 && first[0] === last[0] && first[1] === last[1]) pts.pop();
    const x = wrapNear(place.lon, first?.[0] ?? 0);
    const off = pts.map(([lon, lat]) => Math.hypot((lon - x) * cos, lat - place.lat));
    const distance = Math.min(...off);
    const step = (i: number) => {
      const [a = [0, 0], b = [0, 0]] = [pts[i % pts.length], pts[(i + 1) % pts.length]];
      return Math.hypot((b[0] - a[0]) * cos, b[1] - a[1]);
    };
    const total = pts.reduce((sum, _, i) => sum + step(i), 0) || 1;
    // Walk half the ring on from the nearest point: the line opens there.
    const nearest = off.indexOf(distance);
    let open = nearest;
    for (let walked = 0; walked < total / 2 && open < nearest + pts.length; open++)
      walked += step(open);
    const points: number[] = [];
    const along: number[] = [];
    let length = 0;
    for (let k = 0; k <= pts.length; k++) {
      const i = (open + k) % pts.length;
      points.push(...(pts[i] ?? [0, 0]));
      along.push(length / total);
      length += step(i);
    }
    const at = (nearest - (open % pts.length) + pts.length) % pts.length;
    return { points, along, middle: along[at] ?? 0.5, distance };
  });
  const near = Math.min(...paths.map((p) => p.distance));
  const far = Math.max(...paths.map((p) => p.distance));
  return paths.map(({ distance, ...p }) => ({
    ...p,
    start: far > near ? (0.6 * (distance - near)) / (far - near) : 0,
  }));
}

/** The part of a border drawn so far, flat [lon, lat, …]; `u` runs 0..1 over the drawing. */
export function drawnBorder(path: BorderPath, u: number): number[] {
  const { points, along, middle, start } = path;
  if (u >= 1) return points;
  const done = smooth((u - start) / (1 - start));
  if (done <= 0) return [];
  const [from, to] = [middle * (1 - done), middle + (1 - middle) * done];
  const at = (d: number) => {
    const i = Math.max(
      1,
      along.findIndex((a) => a >= d),
    );
    const [a, b] = [along[i - 1] ?? 0, along[i] ?? 1];
    const f = b > a ? clamp01((d - a) / (b - a)) : 0;
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = points.slice(2 * i - 2, 2 * i + 2);
    return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
  };
  const between = along.flatMap((a, i) =>
    a > from && a < to ? points.slice(2 * i, 2 * i + 2) : [],
  );
  return [...at(from), ...between, ...at(to)];
}

/** Degrees (of latitude) from the place to the farthest land: how far the flag has to pour. */
export function pourReach(rings: readonly number[][], { lon, lat }: LonLat): number {
  const cos = Math.cos((lat * Math.PI) / 180);
  let reach = 0;
  for (const r of rings)
    for (let i = 0; i + 1 < r.length; i += 2)
      reach = Math.max(
        reach,
        Math.hypot((wrapNear(r[i] ?? 0, lon) - lon) * cos, (r[i + 1] ?? 0) - lat),
      );
  return reach;
}

/** Width of the pouring flag's soft edge, and how far past the last land it runs to be full. */
export const POUR_EDGE = 0.18;
export const POUR_OVERRUN = 1.25;

/**
 * How much of the flag has reached a spot, 0..1. `far` is its distance from the place as a share
 * of `pourReach`. The shader in src/globe/flag.ts does the same sum for every pixel.
 */
export function poured(far: number, pour: number): number {
  return 1 - smooth((far - pour * POUR_OVERRUN + POUR_EDGE) / POUR_EDGE);
}

export interface FlagMoment {
  /** Player clock, ms. */
  t: number;
  arrival: number;
  /** How long the border and flag take to appear, ms (openingTime). */
  opening?: number;
  /** Camera to the story's place, metres. */
  distance: number;
  fit: number;
  /** When the ground is coloured by data. */
  busy: readonly Span[];
  grave: boolean;
  /** Reduced motion: things are there or not, nothing fades. */
  still: boolean;
}

export interface FlagLook {
  /** Strength of the flag, and how far it has poured out from the place. */
  flag: number;
  pour: number;
  /** Strength of the border, and how much of it is drawn. */
  border: number;
  draw: number;
  /** Strength of the place's point and name, which come last. */
  point: number;
}

/** Everything 0..1, from the clock and the camera alone. */
export function flagLook(m: FlagMoment): FlagLook {
  const since = m.t - m.arrival;
  if (since < 0) return { flag: 0, pour: 0, border: 0, draw: 0, point: 0 };
  // People died: no drawing and no pouring, the border is simply there.
  if (m.grave || m.still) {
    const shown = m.still ? 1 : clamp01(since / POINT_IN_MS);
    if (m.grave) return { flag: 0, pour: 0, border: shown, draw: 1, point: shown };
  }
  const pace = (m.opening ?? OPENING_MS) / OPENING_MS;
  const draw = m.still ? 1 : clamp01(since / (DRAW_MS * pace));
  const pour = m.still ? 1 : easeOut((since - DRAW_MS * pace) / (POUR_MS * pace));
  const point = m.still ? 1 : clamp01((since - OPENING_MS * pace) / POINT_IN_MS);
  let flag = smooth((m.distance / m.fit - GONE_AT) / (1 - GONE_AT));
  if (m.still) flag = flag >= 0.5 ? 1 : 0;
  for (const { from, until } of m.busy) {
    // Gone just before the data arrives, and back after it has left.
    if (m.t >= from && m.t < until) flag = 0;
    else if (!m.still && m.t < from) flag *= clamp01((from - m.t) / FLAG_OUT_MS);
    else if (!m.still) flag *= clamp01((m.t - until) / FLAG_IN_MS);
  }
  return { flag: pour > 0 ? flag : 0, pour, border: 1, draw, point };
}

// ── The ground under the paint ─────────────────────────────────────────────────

export interface TileGrid {
  z: number;
  /** Column of each tile, already wrapped to 0..2^z - 1, west to east. */
  xs: number[];
  /** Rows, north to south. */
  ys: number[];
  /** The mosaic's west, north, east and south edges as fractions of the web map square. */
  rect: [number, number, number, number];
}

/** Longitude and latitude to 0..1 on the web map square (0 is the north edge). */
export function mercator(lon: number, lat: number): [number, number] {
  const s = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}

/** The sharpest set of at most `most` web map tiles that covers a box. */
export function tilesFor(
  [w, s, e, n]: readonly [number, number, number, number],
  most = 16,
  maxLevel = 8,
): TileGrid {
  const [x0, y0] = mercator(w, n);
  const [x1, y1] = mercator(e, s);
  for (let z = maxLevel; ; z--) {
    const size = 2 ** z;
    const [a, b, c, d] = [x0, x1, y0, y1].map((v) => Math.floor(v * size)) as [
      number,
      number,
      number,
      number,
    ];
    const bottom = Math.min(d, size - 1);
    if ((b - a + 1) * (bottom - c + 1) > most && z > 0) continue;
    return {
      z,
      xs: Array.from({ length: b - a + 1 }, (_, i) => (((a + i) % size) + size) % size),
      ys: Array.from({ length: bottom - c + 1 }, (_, i) => c + i),
      rect: [a / size, c / size, (b + 1) / size, (bottom + 1) / size],
    };
  }
}
