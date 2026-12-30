// The file of one real place, baked by scripts/bake/place.ts and drawn by src/world/place.ts.
// Shared with Node scripts, so imports use .ts extensions and no "@/" alias.
import { z } from "zod";

/** Flat [x, z, x, z, …] in half metres from the middle: x to the east, z to the south. */
const Line = z.array(z.number().int()).refine((l) => l.length % 2 === 0, "x without a z");
/** An outline and its holes. */
const Area = z.array(Line).min(1);
/** [class, "bridge" or "", line]. */
const Way = z.tuple([z.string(), z.string(), Line]);

export const PlaceModel = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    lat: z.number().min(-85).max(85),
    lon: z.number().min(-180).max(180),
    /** Side of the square, metres. */
    S: z.number().positive(),
    /** Day of the map data, YYYY-MM-DD. */
    mapDate: z.iso.date(),
    /**
     * [height, height where it starts, pieces], metres. A building has more than one piece when it
     * was cut at the edge of a map tile. Where only the floors are mapped, the map service has
     * worked the height out from them. UNKNOWN_HEIGHT: neither is mapped.
     */
    buildings: z.array(
      z.tuple([z.number().nonnegative(), z.number().nonnegative(), z.array(Area).min(1)]),
    ),
    /** How many of the buildings have UNKNOWN_HEIGHT. The page must say it when there are any. */
    estimatedHeights: z.number().int().nonnegative(),
    water: z.array(Area),
    green: z.array(Area),
    wood: z.array(Area),
    sand: z.array(Area),
    roads: z.array(Way),
    rails: z.array(Way),
    runways: z.array(Way),
    /** Ground heights in metres on a G × G grid, row 0 at the north edge. */
    G: z.number().int().min(2),
    h: z.array(z.number()),
    /** How many of those heights were holes in the source, filled from their neighbours. */
    filledGround: z.number().int().nonnegative(),
  })
  .refine((m) => m.h.length === m.G * m.G, "the ground grid has holes in it")
  .refine(
    (m) => m.estimatedHeights === m.buildings.filter(([h]) => h === UNKNOWN_HEIGHT).length,
    "the number of estimated heights is wrong",
  );
export type PlaceModel = z.infer<typeof PlaceModel>;
export type PlaceArea = z.infer<typeof Area>;
export type PlaceWay = z.infer<typeof Way>;

/** The engine draws such a building at the place's usual height, a little different each time. */
export const UNKNOWN_HEIGHT = 0;
