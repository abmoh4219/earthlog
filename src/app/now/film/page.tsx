import type { Metadata } from "next";
import { Suspense } from "react";
import { FilmStage } from "@/components/film/FilmStage";
import { type EditionFilm, NowFilm } from "@/components/film/NowFilm";
import { listEditions, listLocalFilms, loadEdition, loadNow } from "@/lib/bundles";
import type { FilmIntro } from "@/lib/now-films";
import { LENS_INFO } from "@/scene/edition";
import { storiesIn } from "@/scene/now";

export const metadata: Metadata = {
  title: "Now · film",
  description: "A short film of a story the outlets are reporting now, every caption cited.",
};

/** The latest edition's first films: what to watch when a film of Now is gone. */
async function editionFilms(): Promise<EditionFilm[]> {
  const date = (await listEditions())[0];
  if (!date) return [];
  const here = new Set(await listLocalFilms(date));
  return (await loadEdition(date)).stories
    .filter((s) => here.has(s.slug))
    .slice(0, 4)
    .map((s) => ({
      href: `/story/${date}/${s.slug}`,
      title: s.title,
      detail: [LENS_INFO[s.lens].label, s.place?.name].filter(Boolean).join(" · "),
    }));
}

/** Titles of the films that existed at build time, for a link opened from outside. */
async function knownFilms(): Promise<FilmIntro[]> {
  const file = await loadNow();
  if (!file) return [];
  return storiesIn(file, "24h", Date.parse(file.generatedAt))
    .filter((s) => s.cluster.nowFilm)
    .map((s) => ({
      id: s.cluster.id,
      title: s.cluster.title,
      ...(s.cluster.place ? { place: s.cluster.place.name } : {}),
      outlets: s.outlets,
      t: s.headlines[0]?.t ?? s.cluster.last,
    }));
}

// /now/film?id=<story>: the films of "Now" change every hour, so they are loaded in the
// browser from the hourly data (ADR-0020) rather than built into the site.
export default async function NowFilmPage() {
  const [known, edition] = await Promise.all([knownFilms(), editionFilms()]);
  return (
    <Suspense
      fallback={
        <FilmStage cover={{ title: "Opening the film" }} back={{ href: "/now", label: "Now" }} />
      }
    >
      <NowFilm known={known} edition={edition} />
    </Suspense>
  );
}
