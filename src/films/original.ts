import type { FilmSource } from "./types.ts";

/**
 * A statement or report we opened and read ourselves: only short quotations are kept
 * (test/fixtures/films/originals.json). Without a day the page has none: we say when we read it.
 */
export const original = (
  outlet: string,
  title: string,
  day: string | undefined,
  url: string,
): FilmSource => ({
  name: `${outlet}: ${title}`,
  ...(day ? { when: day } : {}),
  version: `${day ? `${day} 2026, ` : ""}read 30 December 2026`,
  url,
  license: "short quotation",
});
