import { Fragment } from "react";
import { afterName, beforeName } from "@/player/source-line";
import { filmSourceLine } from "./source-line";
import type { Cite, FilmSource } from "./types";

/** "Al Jazeera, 28 December; RTVE, 28 December and 1 more": each name opens that exact page. */
export function SourceLine({
  cites,
  sources,
}: {
  cites: readonly Cite[];
  sources: Readonly<Record<string, FilmSource>>;
}) {
  const { shown, more } = filmSourceLine(cites, sources);
  return (
    <>
      {shown.map((s, i) => (
        <Fragment key={s.name}>
          {beforeName(shown, i)}
          <a href={s.url} target="_blank" rel="noreferrer">
            {s.name}
          </a>
          {afterName(shown, i)}
        </Fragment>
      ))}
      {more > 0 && ` and ${more} more`}
    </>
  );
}
