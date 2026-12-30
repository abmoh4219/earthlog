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

export { clamp, groundAt, seeded, smoothstep } from "./maths.ts";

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
