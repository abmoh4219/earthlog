// Who says it, and when, under every line of a hand-made film: the same line as in the player
// (src/player/source-line.ts), from the film's own sources.
import type { NamedSource } from "../player/source-line.ts";
import type { Cite, FilmSource } from "./types.ts";

const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December";

/** One source as the line names it: "Al Jazeera", "28 December", and the exact page. */
export function filmSource(source: FilmSource): NamedSource {
  // Names are written "who: what"; the line says who.
  const name = source.name.split(":")[0] ?? source.name;
  // A page without a day of its own (Wikipedia, a scorecard) says when we read it.
  const read = new RegExp(`^(?:version of|read) (\\d{1,2} (?:${MONTHS}))\\b`).exec(
    source.version,
  )?.[1];
  const when = source.when ?? (read && `read ${read}`);
  return {
    name,
    url: source.url,
    ...(when ? { when } : {}),
    ...(name === "Wikipedia" ? { background: true as const } : {}),
  };
}

/** At most two names on the line, background last; the rest is in the panel one tap away. */
export function filmSourceLine(
  cites: readonly Cite[],
  sources: Readonly<Record<string, FilmSource>>,
): { shown: NamedSource[]; more: number } {
  const all = cites
    .flatMap((c) => sources[c.source] ?? [])
    .map(filmSource)
    .sort((a, b) => Number(a.background ?? false) - Number(b.background ?? false));
  const shown = all.filter((s, i) => all.findIndex((x) => x.name === s.name) === i).slice(0, 2);
  return { shown, more: all.length - shown.length };
}
