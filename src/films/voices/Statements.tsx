"use client";

// What each of the 102 countries said, in the page's own words, under the group Earthlog put it
// in: so anyone can check the sorting.
import { useEffect, useRef, useState } from "react";
import styles from "../film.module.css";
import { loadData } from "../load";
import { must } from "../math";
import { type Statement, VOICES_URL, VoicesData } from "./data";
import { voices } from "./script";

const key = must(voices.scenes.find((s) => s.key)?.key, "the map's key");
const source = must(voices.sources.reactions, "the reactions page");

export default function Statements({ open }: { open?: string | undefined }) {
  const [said, setSaid] = useState<readonly Statement[] | "failed">();
  const chosen = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    loadData(VOICES_URL, VoicesData).then(
      (d) => setSaid(d.said),
      () => setSaid("failed"),
    );
  }, []);
  useEffect(() => {
    if (said && open) chosen.current?.scrollIntoView({ block: "center" });
  }, [said, open]);

  const link = (
    <a href={source.url} target="_blank" rel="noreferrer">
      {source.name}
    </a>
  );
  if (said === "failed") return <p>The list did not load. Every statement is on {link}.</p>;
  if (!said) return <p>Getting the list.</p>;
  return (
    <>
      <p className={styles.how}>
        Sorted by Earthlog from the words the source uses. The statements are quoted from {link},{" "}
        {source.version}, {source.license}.
      </p>
      {key.map((k, i) => (
        <section key={k.text} className={styles.group}>
          <h3>
            <i style={{ background: k.color }} aria-hidden />
            {k.count} {k.text}
          </h3>
          {said
            .filter((s) => s.group === i + 1)
            .map((s) => (
              <details
                key={s.code}
                open={s.code === open}
                {...(s.code === open ? { ref: chosen } : {})}
              >
                <summary>{s.name}</summary>
                <blockquote cite={source.url}>{s.text}</blockquote>
              </details>
            ))}
        </section>
      ))}
    </>
  );
}
