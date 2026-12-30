import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Evidence } from "./Evidence";
import styles from "./film.module.css";
import { Key } from "./Key";
import type { FilmParts } from "./parts";
import { SourceLine } from "./SourceLine";
import type { Film } from "./types";

/** The whole story as a page to read: the same words and the same proof, without the picture. */
export function FilmText({
  script,
  list,
  top,
}: {
  script: Film;
  list?: FilmParts["list"];
  /** Why this is shown instead of the film, or the way back to it. */
  top?: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <header className={styles.pageTop}>
        <Link href="/">Earthlog</Link>
        <Link href="/films">All films</Link>
      </header>
      <article className={styles.text}>
        <p className={styles.kind}>
          {script.kind}, {script.date}
        </p>
        <h1>{script.title}</h1>
        <p className={styles.summary}>{script.summary}</p>
        <p className={styles.narration}>{script.narration}</p>
        {top}
        {script.scenes.map((s) => (
          <section key={s.id}>
            {s.chapter && <h2>{s.chapter}</h2>}
            {s.main && <p className={styles.line}>{s.main}</p>}
            {s.more && <p>{s.more}</p>}
            {s.key && <Key lines={s.key} />}
            <p className={styles.textSource}>
              <SourceLine cites={s.cites} sources={script.sources} />
            </p>
            <details>
              <summary>Exact words</summary>
              <Evidence cites={s.cites} sources={script.sources} />
            </details>
          </section>
        ))}
        {list && (
          <section>
            <h2>{list.title}</h2>
            <Suspense fallback={<p>Getting the list.</p>}>
              <list.List />
            </Suspense>
          </section>
        )}
      </article>
    </main>
  );
}
