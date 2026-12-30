import Link from "next/link";
import type { ReactNode } from "react";
import type { FrontRow } from "@/scene/front";
import { TOPIC_LABEL } from "@/scene/topics";
import { Flag } from "./Flag";
import styles from "./front.module.css";
import { When } from "./When";

/** The first screen when no front story is younger than a day: the top of Now, without 3D. */
export function NowLead({
  rows,
  now,
  live,
  header,
}: {
  rows: FrontRow[];
  now: number;
  live: boolean;
  header: ReactNode;
}) {
  const [top, ...next] = rows;
  return (
    <div className={`${styles.hero} ${styles.plain}`}>
      {header}
      <div className={styles.story}>
        <div className={styles.words} data-grave={top?.grave || undefined}>
          {top ? (
            <>
              <p className={styles.where}>
                {top.flag && <Flag code={top.flag} />}
                {top.place ?? TOPIC_LABEL[top.topic]}
                <span>
                  <When at={top.at} now={now} live={live} />
                </span>
              </p>
              <h1>{top.title}</h1>
              <p className={styles.say}>
                Reported by {top.outlets} {top.outlets === 1 ? "outlet" : "outlets"} in the last 24
                hours.
              </p>
              <div className={styles.do}>
                <Link className={styles.go} href={`/now?story=${top.id}`}>
                  Read the reports
                </Link>
              </div>
            </>
          ) : (
            <>
              <h1>The news, where it happened</h1>
              <div className={styles.do}>
                <Link className={styles.go} href="/today">
                  Read the latest edition
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
      {next.length > 0 && (
        <nav className={`${styles.strip} ${styles.next}`} aria-label="Next stories">
          {next.map((r) => (
            <Link key={r.id} href={`/now?story=${r.id}`} prefetch={false}>
              {r.title}
              <small>
                <When at={r.at} now={now} live={live} />
              </small>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
