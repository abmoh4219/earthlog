import type { z } from "zod";

/** A film's own data file, checked before anything is drawn from it. */
export async function loadData<T>(url: string, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return schema.parse(await res.json());
}
