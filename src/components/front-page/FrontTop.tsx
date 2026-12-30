"use client";

import type { ReactNode } from "react";
import { type FlagRules, type FrontStory, freshFront, restOfNow } from "@/scene/front";
import type { NowFile } from "@/scene/headlines";
import styles from "./front.module.css";
import { Hero } from "./Hero";
import { NowLead } from "./NowLead";
import { NowRows } from "./NowRows";
import { useNow, useNowFile } from "./use-now";

const LEAD = 5;

/**
 * The first screen and the list under it, which share the time and the news: a story told
 * above isn't told again below, and when the front stories are a day old the newest ones of
 * the list take their place, without 3D.
 */
export function FrontTop({
  stories,
  initial,
  builtAt,
  flags,
  header,
}: {
  stories: FrontStory[];
  initial: NowFile | undefined;
  builtAt: number;
  flags: FlagRules;
  header: ReactNode;
}) {
  const { now, live } = useNow(builtAt);
  const file = useNowFile(initial);
  const fresh = freshFront(stories, now);
  const rest = file ? restOfNow(file, now, fresh, flags, 22 + LEAD) : [];
  const lead = fresh.length ? [] : rest.slice(0, LEAD);
  return (
    <>
      {fresh.length ? (
        <Hero stories={fresh} now={now} live={live} header={header} />
      ) : (
        <NowLead rows={lead} now={now} live={live} header={header} />
      )}
      <section id="news" className={styles.section}>
        <h2>{lead.length ? "More from the last 24 hours" : "Everything else, last 24 hours"}</h2>
        <p className={styles.lead}>
          {file?.outlets.length ?? 0} outlets, read every half hour. The more of them report a
          story, the higher it stands.
        </p>
        <NowRows rows={rest.slice(lead.length, lead.length + 22)} now={now} live={live} />
      </section>
    </>
  );
}
