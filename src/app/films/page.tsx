import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import styles from "@/films/film.module.css";
import { archivo } from "@/films/font";
import { FILMS } from "@/films/scripts";

export const metadata: Metadata = {
  title: "Films",
  description: "Short films built from real data. Every line shows where it comes from.",
};

/** The films made in the globe's player, beside those of src/films. */
const PLACES = [
  {
    href: "/replay/kilauea-59",
    picture: "/front/film-kilauea.webp",
    title: "Kīlauea, number 59",
    summary:
      "The volcano's lava fountains, drawn at their measured height beside the Eiffel Tower.",
    kind: "Volcano, Hawaii",
  },
  {
    href: "/replay/hong-kong-visitors",
    picture: "/front/film-hong-kong.webp",
    title: "Hong Kong at Christmas",
    summary: "541,312 visitor arrivals in three days, counted at the border and shown as lights.",
    kind: "Travel, Hong Kong",
  },
];

export default function FilmsPage() {
  return (
    <main className={`${archivo.className} ${styles.page}`}>
      <header className={styles.pageTop}>
        <Link href="/">Earthlog</Link>
      </header>
      <div className={styles.films}>
        <h1>Watch the story behind the news</h1>
        <p>Short films built from real data. Every line shows where it comes from.</p>
        <ul>
          {FILMS.map((f, i) => (
            <li key={f.id}>
              <Link href={`/film/${f.id}`}>
                <Image
                  src={`/films/${f.id}/poster.jpg`}
                  alt=""
                  width={1440}
                  height={612}
                  loading={i === 0 ? "eager" : "lazy"}
                />
                <strong>{f.title}</strong>
              </Link>
              <p>{f.summary}</p>
              <p>
                {f.kind}, {f.date}
              </p>
            </li>
          ))}
          {PLACES.map((f) => (
            <li key={f.href}>
              <Link href={f.href}>
                <Image src={f.picture} alt="" width={1200} height={675} loading="lazy" />
                <strong>{f.title}</strong>
              </Link>
              <p>{f.summary}</p>
              <p>{f.kind}</p>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
