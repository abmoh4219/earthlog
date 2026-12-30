import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FilmPlayer } from "@/films/FilmPlayer";
import { FilmText } from "@/films/FilmText";
import { archivo } from "@/films/font";
import { FILMS, filmById } from "@/films/scripts";

export const dynamicParams = false;

export function generateStaticParams() {
  return FILMS.map((f) => ({ id: f.id }));
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const film = filmById((await params).id);
  if (!film) return {};
  // Unlisted for now: reachable by its address only.
  return { title: film.title, description: film.summary, robots: { index: false } };
}

export default async function FilmPage({ params }: Props) {
  const film = filmById((await params).id);
  if (!film) notFound();
  return (
    <div className={archivo.className}>
      {/* Without scripts there is no film, but there is a story. */}
      <noscript>
        <FilmText script={film} />
      </noscript>
      <FilmPlayer script={film} />
    </div>
  );
}
