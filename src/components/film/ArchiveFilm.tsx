"use client";

// An old edition's film (ADR-0027): the page is built with the site, the film's files come
// from the archive's own pages.
import { RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { type FilmCover, FilmStage } from "@/components/film/FilmStage";
import { type FilmResult, openRemoteFilm } from "@/lib/remote-film";
import type { FollowTarget } from "@/scene/follow";
import type { Scene } from "@/scene/schema";

export function ArchiveFilm({
  url,
  cover,
  back,
  follow,
}: {
  /** The film's folder in the archive (ends with "/"). */
  url: string;
  cover: FilmCover;
  back: { href: string; label: string };
  follow: FollowTarget;
}) {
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
              The archive didn&apos;t answer, so the film can&apos;t play right now. It is kept
              there; trying again often helps.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setTurn((t) => t + 1)}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-moon px-6 font-medium text-void hover:bg-white"
              >
                <RotateCw size={16} aria-hidden /> Try again
              </button>
              <Link
                href={back.href}
                className="inline-flex h-12 items-center rounded-full border border-moon/30 px-6 font-medium text-moon hover:border-moon/60"
              >
                That day&apos;s other stories
              </Link>
            </div>
          </div>
        )
      }
    />
  );
}
