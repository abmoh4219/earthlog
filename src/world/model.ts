// The city model file: a real district from map data, baked by scripts/bake/place.ts.
// Shared with Node scripts, so imports use .ts extensions and no "@/" alias.
import { z } from "zod";

/** Flat [x, z, x, z, …] in half metres from the model's centre: x to the east, z to the south. */
const Ring = z.array(z.number().int());
/** An outline and its holes. */
const Area = z.array(Ring).min(1);

export const CityModel = z.object({
  lat: z.number(),
  lon: z.number(),
  /** Side of the square, metres. */
  S: z.number().positive(),
  /** [height, height where it starts, rings]. A building without a mapped height is 5 m. */
  buildings: z.array(z.tuple([z.number(), z.number(), Area])),
  water: z.array(Area),
  green: z.array(Area),
  wood: z.array(Area),
  piers: z.array(Area),
  /** [class, "bridge" | "tunnel" | "", line]. */
  roads: z.array(z.tuple([z.string(), z.string(), Ring])),
  /** Ground heights in metres on a G × G grid, row 0 at the north edge. */
  G: z.number().int().min(2),
  h: z.array(z.number()),
  /** How many of those heights were holes in the source and are filled from their neighbours. */
  estimated: z.number().int().nonnegative(),
  /** The flight, [x, y, z] in metres, checked to touch no building. */
  path: z.array(z.tuple([z.number(), z.number(), z.number()])).min(4),
});
export type CityModel = z.infer<typeof CityModel>;
export type Area = z.infer<typeof Area>;

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** 0 before a, 1 after b, eased in between. */
export const smoothstep = (a: number, b: number, x: number) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

/** Repeatable random numbers in 0..1, so the same place always looks the same. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Ground height at a point, between the four grid values around it. */
export function groundAt({ S, G, h }: Pick<CityModel, "S" | "G" | "h">, x: number, z: number) {
  const u = clamp((x / S + 0.5) * (G - 1), 0, G - 1.001);
  const v = clamp((z / S + 0.5) * (G - 1), 0, G - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const at = (a: number, b: number) => h[b * G + a] ?? 0;
  const north = at(i, j) + (at(i + 1, j) - at(i, j)) * (u - i);
  const south = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (u - i);
  return north + (south - north) * (v - j);
}

/** Road widths in metres, by OpenMapTiles class. Drawn widths, not surveyed ones. */
export const ROAD_WIDTH: Record<string, number> = {
  motorway: 15,
  trunk: 14,
  primary: 13,
  secondary: 11,
  tertiary: 9,
  minor: 7,
  service: 4,
  path: 2,
  transit: 3,
  rail: 3,
};
