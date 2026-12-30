import { z } from "zod";

/** Where Earthlog put a statement: the key's lines, in the same order, from 1. */
export const Group = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);

export const Statement = z.object({
  /** ISO 3166-1 alpha-2, as in public/geo/countries.json. */
  code: z.string().length(2),
  name: z.string().min(1),
  group: Group,
  /** Where its label stands: longitude, latitude. */
  at: z.tuple([z.number(), z.number()]),
  /** The page's own words. */
  text: z.string().min(1),
});
export type Statement = z.infer<typeof Statement>;

export const VoicesData = z.object({
  /** Points on the whole sphere (a Fibonacci spiral), and how many of them are land. */
  N: z.number().int().positive(),
  n: z.number().int().positive(),
  /** Index 0 is nobody; 255 in `owners` is ground no flag covers (disputed). */
  codes: z.array(z.string()).max(255),
  /** Base64: steps along the spiral from one land point to the next, 255 meaning "and more". */
  gaps: z.string(),
  /** Base64: one index into codes per land point. */
  owners: z.string(),
  /** Base64: the flag's colour there, 5-6-5 bits. */
  colors: z.string(),
  said: z.array(Statement).min(1),
});
export type VoicesData = z.infer<typeof VoicesData>;

export const VOICES_URL = "/films/the-world-answers/data.json";
