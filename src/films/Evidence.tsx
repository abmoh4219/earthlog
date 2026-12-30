import styles from "./film.module.css";
import type { Cite, FilmSource } from "./types";

/** The proof of one scene: the source's exact words and numbers, and a link to that version. */
export function Evidence({
  cites,
  sources,
}: {
  cites: readonly Cite[];
  sources: Readonly<Record<string, FilmSource>>;
}) {
  return cites.map((c) => {
    const source = sources[c.source];
    if (!source) return null;
    return (
      <div key={c.source} className={styles.proof}>
        <p className={styles.sourceName}>
          <a href={source.url} target="_blank" rel="noreferrer">
            {source.name}
          </a>
          <span>
            {source.version}, {source.license}
          </span>
        </p>
        {c.quotes?.map((q) => (
          <blockquote key={q} cite={source.url}>
            {q}
          </blockquote>
        ))}
        {c.figures && (
          <dl>
            {c.figures.map((f) => (
              <div key={f.key}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {c.sums?.map((s) => (
          <p key={s} className={styles.sum}>
            {s}
          </p>
        ))}
        {c.how && <p className={styles.how}>{c.how}</p>}
      </div>
    );
  });
}
