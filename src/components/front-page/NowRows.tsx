import Link from "next/link";
import type { FrontRow } from "@/scene/front";
import { TOPIC_LABEL } from "@/scene/topics";
import { Flag } from "./Flag";
import styles from "./front.module.css";
import { When } from "./When";

/** The Now list, as rows. The whole row opens the story, with all its reports. */
export function NowRows({ rows, now, live }: { rows: FrontRow[]; now: number; live: boolean }) {
  if (!rows.length)
    return (
      <p className={styles.lead}>
        No news has reached us in the last 24 hours. That is our delay, not a quiet world.{" "}
        <Link href="/today">Read the latest edition</Link>
      </p>
    );
  return (
    <>
      <ol className={styles.rows}>
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/now?story=${r.id}`} prefetch={false}>
              <When at={r.at} now={now} live={live} />
              <strong>
                {r.flag && <Flag code={r.flag} />}
                {r.place ?? TOPIC_LABEL[r.topic]}
              </strong>
              <h3>{r.title}</h3>
              <em>
                {r.outlets} {r.outlets === 1 ? "outlet" : "outlets"}
              </em>
            </Link>
          </li>
        ))}
      </ol>
      <Link href="/now" className={styles.more}>
        All stories
      </Link>
    </>
  );
}
