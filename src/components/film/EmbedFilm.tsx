"use client";

// A story film inside another site's page (ADR-0026). The same player, every claim still cited;
// the way to Earthlog opens a new tab.
import { useEffect, useState } from "react";
import { Player } from "@/components/player/Player";
import { SITE_URL } from "@/config";
import { openEmbedFilm } from "@/lib/embed-film";
import type { FilmResult } from "@/lib/remote-film";
import { embedFromPath, type FilmId } from "@/scene/embed";

const BUTTON =
  "inline-flex h-11 items-center rounded-full bg-moon px-5 text-sm font-medium text-void hover:bg-white";

export function EmbedFilm() {
  const [film, setFilm] = useState<FilmId>();
  const [result, setResult] = useState<FilmResult>();
  const [turn, setTurn] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `turn` is the "Try again" button
  useEffect(() => {
    let stopped = false;
    // The page is the same file for every film: only the address says which one.
    const asked = embedFromPath(window.location.pathname);
    setFilm(asked);
    setResult(asked ? undefined : { failed: "gone" });
    if (asked)
      openEmbedFilm(asked).then((r) => {
        if (stopped) return;
        if ("bundle" in r) document.title = `${r.bundle.scene.title} · Earthlog`;
        setResult(r);
      });
    return () => {
      stopped = true;
    };
  }, [turn]);

  if (film && result && "bundle" in result)
    return (
      <Player
        bundle={result.bundle}
        back={{
          href: `${SITE_URL}/story/${film.date}/${film.slug}`,
          label: "Watch on Earthlog",
          external: true,
        }}
      />
    );
  const failed = result && "failed" in result ? result.failed : undefined;
  return (
    <main className="grid h-dvh place-items-center bg-void px-6 text-center">
      {failed ? (
        <div className="max-w-sm" role="status">
          <h1 className="font-serif text-2xl text-moon">
            {failed === "gone" ? "This film isn't here" : "The film didn't arrive"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-dust/75">
            {failed === "gone"
              ? "The link may be mistyped, or the story left its edition when later news came in."
              : "The connection may be slow or cut. Trying again often helps."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {failed === "network" && (
              <button type="button" onClick={() => setTurn((t) => t + 1)} className={BUTTON}>
                Try again
              </button>
            )}
            {failed === "gone" && (
              <a
                href={film ? `${SITE_URL}/edition/${film.date}` : SITE_URL}
                target="_blank"
                rel="noreferrer"
                className={BUTTON}
              >
                {film ? "That day's stories on Earthlog" : "Open Earthlog"}
              </a>
            )}
          </div>
        </div>
      ) : (
        <p className="text-sm text-dust/75" role="status">
          Loading the film…
        </p>
      )}
    </main>
  );
}
