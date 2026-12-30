"use client";

// A film whose page is built with the site, but whose files the browser fetches: from the site
// itself (the last two weeks), or from the archive's own pages (older: ADR-0027). Written into
// the page instead, every film would be stored six times in each deployment.
import { RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { preload } from "react-dom";
import { type FilmCover, FilmStage } from "@/components/film/FilmStage";
import { type FilmResult, openRemoteFilm } from "@/lib/remote-film";
import { FILM_FILES } from "@/scene/embed";
import type { FollowTarget } from "@/scene/follow";
import type { Scene } from "@/scene/schema";

const NO_LAYERS: string[] = [];

export function LoadedFilm({
  url,
  layers = NO_LAYERS,
  archived = false,
  cover,
  back,
  follow,
}: {
  /** The film's folder (ends with "/"). */
  url: string;
  /** Its map and chart files, when known: then they needn't wait for the scene to name them. */
  layers?: string[];
  archived?: boolean;
  cover: FilmCover;
  back?: { href: string; label: string };
  follow?: FollowTarget;
}) {
  // In the page's head, so the download starts before any script runs. The options are those
  // of a plain fetch(), or the browser would download the files twice.
  for (const file of [...FILM_FILES, ...layers])
    preload(`${url}${file}`, { as: "fetch", crossOrigin: "anonymous" });

  const [turn, setTurn] = useState(0);
  const [scene, setScene] = useState<Scene>();
  const [result, setResult] = useState<FilmResult>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `turn` is the "Try again" button
  useEffect(() => {
    let stopped = false;
    setResult(undefined);
    openRemoteFilm([url], (s) => stopped || setScene(s)).then((r) => stopped || setResult(r));
    return () => {
      stopped = true;
    };
  }, [url, turn]);
  const failed = result && "failed" in result;
  return (
    <FilmStage
      cover={cover}
      scene={scene}
      bundle={result && "bundle" in result ? result.bundle : undefined}
      back={back}
      follow={follow}
      problem={
        failed && (
          <div className="max-w-2xl">
            <p className="text-lg leading-snug text-moon" role="status">
              {archived
                ? "The archive didn't answer, so the film can't play right now. It is kept there; trying again often helps."
                : "The film didn't arrive. The connection may be slow or cut; trying again often helps."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setTurn((t) => t + 1)}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-moon px-6 font-medium text-void hover:bg-white"
              >
                <RotateCw size={16} aria-hidden /> Try again
              </button>
              {back && (
                <Link
                  href={back.href}
                  className="inline-flex h-12 items-center rounded-full border border-moon/30 px-6 font-medium text-moon hover:border-moon/60"
                >
                  That day&apos;s other stories
                </Link>
              )}
            </div>
          </div>
        )
      }
    />
  );
}
