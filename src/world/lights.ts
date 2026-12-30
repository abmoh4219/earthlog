// Exactly as many points of light as a source counted: in the shape of the number, as columns to
// scale, or each on a street. The shapes themselves are worked out on the graphics card
// (shaders.ts); here is what it needs to know.
import type { LightStep } from "../scene/schema.ts";
import { type CityModel, groundAt, ROAD_WIDTH, seeded } from "./model.ts";

/** The drawn digits. */
export interface Glyphs {
  /** Flat [x, y, …] of every pixel inside the digits, from left to right. */
  pixels: number[];
  width: number;
  height: number;
}

export function drawNumber(text: string, fontFamily: string): Glyphs {
  const width = 1800;
  const height = 460;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("no 2D canvas");
  g.font = `700 420px ${fontFamily}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  const fit = Math.min(1, (width - 40) / g.measureText(text).width);
  g.setTransform(fit, 0, 0, fit, width / 2, height / 2 + 10);
  g.fillText(text, 0, 0);
  const { data } = g.getImageData(0, 0, width, height);
  const pixels: number[] = [];
  for (let x = 0; x < width; x++)
    for (let y = 0; y < height; y++)
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 128) pixels.push(x, y);
  return { pixels, width, height };
}

/** Metres a light drives along its street until the first and the second point it passes. */
const DRIVE = [90, 210] as const;

/**
 * A place on an open street for each light, flat [x, y, z, …] in metres, and a random seed.
 * `drive`: two points further along the same street, [x, y, z, 0] twice, x and z in half metres
 * and y in tenths, so that half a million fit in small numbers.
 */
export function placeOnStreets(m: CityModel, count: number) {
  // Every open street, weighted by its length and width.
  const segments: { line: number[]; i: number; w: number; length: number }[] = [];
  const upTo: number[] = [];
  let total = 0;
  for (const [kind, structure, line] of m.roads) {
    const w = ROAD_WIDTH[kind] ?? 0;
    if (structure === "tunnel" || w < 4) continue;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax = 0, az = 0, bx = 0, bz = 0] = line.slice(i, i + 4);
      if (Math.max(...[ax, az, bx, bz].map(Math.abs)) > m.S) continue;
      const length = Math.hypot(ax - bx, az - bz) / 2;
      if (!length) continue;
      total += length * w;
      segments.push({ line, i, w, length });
      upTo.push(total);
    }
  }
  if (!segments.length) throw new Error("no streets");

  const random = seeded(11);
  const street = new Float32Array(count * 3);
  const drive = new Int16Array(count * 8);
  const seed = new Float32Array(count);
  let s = 0;
  for (let i = 0; i < count; i++) {
    const target = ((i + 0.5) / count) * total;
    while (s < segments.length - 1 && (upTo[s] ?? 0) < target) s++;
    const seg = segments[s];
    if (!seg) continue;
    const u = random();
    // Both directions are used, each on its own side of the road.
    const way = random() < 0.5 ? -1 : 1;
    const side = way * random() * seg.w * 0.42;
    const lift = 1.6 + random() * 1.5;
    const [x, z] = along(seg.line, seg.i, u * seg.length, 0, side);
    street[i * 3] = x;
    street[i * 3 + 1] = groundAt(m, x, z) + lift;
    street[i * 3 + 2] = z;
    DRIVE.forEach((far, k) => {
      const [px, pz] = along(seg.line, seg.i, u * seg.length, way * far, side);
      drive[i * 8 + k * 4] = Math.round(px * 2);
      drive[i * 8 + k * 4 + 1] = Math.round((groundAt(m, px, pz) + lift) * 10);
      drive[i * 8 + k * 4 + 2] = Math.round(pz * 2);
    });
    seed[i] = random();
  }
  return { street, drive, seed };
}

/**
 * The point `far` metres along a line in half metres, from `into` metres inside the piece that
 * starts at index `i`; negative goes back. Stops at the line's end. `side`: metres off its middle.
 */
export function along(
  line: readonly number[],
  i: number,
  into: number,
  far: number,
  side: number,
): [number, number] {
  let k = i;
  let at = into + far;
  const piece = (j: number) => {
    const ax = (line[j] ?? 0) / 2;
    const az = (line[j + 1] ?? 0) / 2;
    const dx = (line[j + 2] ?? 0) / 2 - ax;
    const dz = (line[j + 3] ?? 0) / 2 - az;
    return { ax, az, dx, dz, length: Math.hypot(dx, dz) };
  };
  let p = piece(k);
  while (at < 0 && k >= 2) {
    k -= 2;
    p = piece(k);
    at += p.length;
  }
  while (at > p.length && k + 5 < line.length) {
    at -= p.length;
    k += 2;
    p = piece(k);
  }
  const on = Math.min(p.length, Math.max(0, at));
  const n = p.length || 1;
  return [p.ax + (p.dx * on + p.dz * side) / n, p.az + (p.dz * on - p.dx * side) / n];
}

export interface Column {
  label: string;
  value: number;
  color: string;
  /** Middle, metres from the middle of the row; width and height, metres. */
  x: number;
  width: number;
  height: number;
  /** The lights up to this index stand in this column or an earlier one. */
  end: number;
}

export const LIGHT_COLOR = "#ffe2b0";
/** A phone has room for this many names side by side. */
const NARROW_MOST = 5;

/**
 * Columns side by side with heights to one scale, for `count` lights in a row `room` metres wide.
 * The tallest one is `tallest` metres high.
 */
export function layoutColumns(
  step: Extract<LightStep, { show: "columns" }>,
  count: number,
  room: number,
  narrow: boolean,
  tallest: number,
): Column[] {
  let list: {
    label: string;
    value: number;
    color?: string | undefined;
    rest?: boolean | undefined;
  }[] = step.columns;
  const rest = list.at(-1);
  if (narrow && rest?.rest && list.length > NARROW_MOST) {
    const joined = list.slice(NARROW_MOST - 1).reduce((n, c) => n + c.value, 0);
    list = [...list.slice(0, NARROW_MOST - 1), { ...rest, label: "Others", value: joined }];
  }
  const total = list.reduce((n, c) => n + c.value, 0);
  const most = Math.max(...list.map((c) => c.value));
  const slot = room / list.length;
  let sum = 0;
  return list.map((c, i) => {
    sum += c.value;
    return {
      label: c.label,
      value: c.value,
      color: c.color ?? LIGHT_COLOR,
      x: (i + 0.5) * slot - room / 2,
      width: Math.min(slot * 0.55, 60),
      height: (c.value / most) * tallest,
      end: Math.round((sum / total) * count),
    };
  });
}
