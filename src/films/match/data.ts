import { z } from "zod";

/** A ring as flat metres east, south, east, south, … from the middle of the field. */
const Ring = z.array(z.number()).min(6);

/** Centurion Park and the streets around it, from OpenStreetMap (ODbL 1.0) through OpenFreeMap. */
export const GroundData = z.object({
  /** Buildings: height in metres, outline. */
  b: z.array(z.tuple([z.number(), Ring])),
  field: z.array(Ring),
  ground: z.array(Ring),
  /** Kind of road, line. */
  roads: z.array(z.tuple([z.string(), z.array(z.number()).min(4)])),
  green: z.array(Ring),
});
export type GroundData = z.infer<typeof GroundData>;

export const GROUND_URL = "/films/the-unfinished-flag/data.json";
