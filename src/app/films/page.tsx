import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import styles from "@/films/film.module.css";
import { archivo } from "@/films/font";
import { FILMS } from "@/films/scripts";

export const metadata: Metadata = {
  title: "Films",
  description: "Short films built from real data. Every line shows where it comes from.",
  // Unlisted for now: reachable by its address only.
  robots: { index: false },
};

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
        </ul>
      </div>
    </main>
  );
}
