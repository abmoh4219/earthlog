"use client";

import { useEffect, useState } from "react";
import { latestNow } from "@/lib/live-now";
import type { NowFile } from "@/scene/headlines";

/** The time, kept up to date. Before the page runs it is when the page was built. */
export function useNow(builtAt: number) {
  const [now, setNow] = useState(builtAt);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    setLive(true);
    const timer = setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return { now, live };
}

const EVERY_MS = 10 * 60_000;

/** The newest Now list: the page's own first, the hourly file when it has arrived. */
export function useNowFile(initial: NowFile | undefined) {
  const [file, setFile] = useState(initial);
  useEffect(() => {
    const load = () => {
      if (document.hidden) return;
      latestNow().then((next) => {
        if (next) setFile((f) => (!f || next.generatedAt > f.generatedAt ? next : f));
      });
    };
    load();
    const timer = setInterval(load, EVERY_MS);
    return () => clearInterval(timer);
  }, []);
  return file;
}
