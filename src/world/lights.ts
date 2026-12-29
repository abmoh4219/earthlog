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

/** A place on an open street for each light, flat [x, y, z, …] in metres, and a random seed. */
export function placeOnStreets(m: CityModel, count: number) {
  // Every open street, weighted by its length and width.
  const segments: { a: [number, number]; b: [number, number]; w: number; length: number }[] = [];
  const upTo: number[] = [];
  let total = 0;
  for (const [kind, structure, line] of m.roads) {
    const w = ROAD_WIDTH[kind] ?? 0;
    if (structure === "tunnel" || w < 4) continue;
    for (let i = 2; i + 1 < line.length; i += 2) {
      const a: [number, number] = [(line[i - 2] ?? 0) / 2, (line[i - 1] ?? 0) / 2];
      const b: [number, number] = [(line[i] ?? 0) / 2, (line[i + 1] ?? 0) / 2];
      if (Math.max(...a.map(Math.abs), ...b.map(Math.abs)) > m.S / 2) continue;
      const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (!length) continue;
      total += length * w;
      segments.push({ a, b, w, length });
      upTo.push(total);
    }
  }
  if (!segments.length) throw new Error("no streets");

  const random = seeded(11);
  const street = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  let s = 0;
  for (let i = 0; i < count; i++) {
    const target = ((i + 0.5) / count) * total;
    while (s < segments.length - 1 && (upTo[s] ?? 0) < target) s++;
    const seg = segments[s];
    if (!seg) continue;
    const { a, b, w, length } = seg;
    const u = random();
    const side = (random() - 0.5) * w * 0.8;
    const x = a[0] + (b[0] - a[0]) * u + ((b[1] - a[1]) / length) * side;
    const z = a[1] + (b[1] - a[1]) * u - ((b[0] - a[0]) / length) * side;
    street[i * 3] = x;
    street[i * 3 + 1] = groundAt(m, x, z) + 1.6 + random() * 1.5;
    street[i * 3 + 2] = z;
    seed[i] = random();
  }
  return { street, seed };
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

/** Columns side by side with heights to one scale, for `count` lights in a row `room` wide. */
export function layoutColumns(
  step: Extract<LightStep, { show: "columns" }>,
  count: number,
  room: number,
  narrow: boolean,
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
      height: (c.value / most) * (narrow ? 205 : 185),
      end: Math.round((sum / total) * count),
    };
  });
}
