"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { FilmLink } from "@/components/FilmLink";
import { FollowButton } from "@/components/FollowButton";
import { EarthStill } from "@/components/globe/EarthStill";
import { LitCaption } from "@/components/landing/HeroGlobe";
import {
  EarthControls,
  type Layers,
  type Selection,
  SelectionCard,
} from "@/components/now/EarthPanel";
import { ForYouChooser, RegionChips, TopicChips } from "@/components/now/Filters";
import type { FrontGlobe, FrontStory, NaturePoint } from "@/globe/front";
import { type ForYou, hasPrefs, useForYou } from "@/lib/for-you";
import { fresherLive, fresherNow } from "@/lib/live-now";
import { introOf, loadNowFilm, rememberIntro } from "@/lib/now-films";
import { savesData, slowConnection, whenQuiet } from "@/lib/quiet";
import { loadCesium, startGlobe } from "@/lib/start-globe";
import { followKey } from "@/scene/follow";
import { countryAt } from "@/scene/geo";
import type { Headline, NowFile } from "@/scene/headlines";
import type { LiveFile } from "@/scene/live";
import {
  ago,
  blindSpot,
  COLLECT_EVERY_MIN,
  cardsIn,
  isLate,
  type NowCard,
  type NowFilter,
  type NowStory,
  type NowWindow,
  storiesIn,
  WINDOWS,
  windowCounts,
} from "@/scene/now";
import { OUTLETS, outletById } from "@/scene/outlets";
import { countryPulse, type PulseStory, surprise } from "@/scene/pulse";
import type { Region } from "@/scene/regions";
import { Country } from "@/scene/schema";
import { TOPIC_LABEL, type Topic } from "@/scene/topics";

const WINDOW_LABEL: Record<NowWindow, string> = {
  "1h": "Last hour",
  "3h": "3 hours",
  "24h": "24 hours",
};
const POLL_MS = 10 * 60_000;
const hhmm = (iso: string) => `${iso.slice(11, 16)} UTC`;
const name = (outlet: string) => outletById(outlet)?.name ?? outlet;

/** The headline that names the story: its outlet is credited first. */
function lead(s: NowStory): Headline | undefined {
  return s.headlines.find((h) => h.title === s.cluster.title) ?? s.headlines[0];
}

/** Country outlines, loaded on the first click on the ground (150 KB, not needed before). */
let countriesOnce: Promise<Country[]> | undefined;
const loadCountries = () => {
  countriesOnce ??= fetch("/geo/countries.json")
    .then((r) => r.json())
    .then((j) => z.array(Country).parse(j))
    .catch(() => {
      countriesOnce = undefined;
      return [];
    });
  return countriesOnce;
};

export function NowView({
  initial,
  initialLive,
  recent = [],
}: {
  initial: NowFile;
  initialLive?: LiveFile | undefined;
  recent?: PulseStory[];
}) {
  const router = useRouter();
  const [file, setFile] = useState(initial);
  const [live, setLive] = useState(initialLive);
  const liveRef = useRef(live);
  liveRef.current = live;
  const [layers, setLayers] = useState<Layers>({ news: true, quakes: true, nature: true });
  const [selection, setSelection] = useState<Selection>();
  const fileRef = useRef(file);
  fileRef.current = file;
  // The first render uses the collection time as "now", so the server and the browser agree;
  // the real clock takes over after mount and ticks every minute (re-ranking, "3 h ago").
  const [now, setNow] = useState(() => Date.parse(initial.generatedAt));
  const [win, setWin] = useState<NowWindow>(() =>
    storiesIn(initial, "3h", Date.parse(initial.generatedAt)).length >= 6 ? "3h" : "24h",
  );
  const [topic, setTopicOnly] = useState<Topic | undefined>();
  const [region, setRegion] = useState<Region | undefined>();
  const [prefs, savePrefs] = useForYou();
  const [forYouOn, setForYouOn] = useState(false);
  const [choosing, setChoosing] = useState<ForYou>();
  const setTopic = useCallback((t: Topic | undefined) => {
    setTopicOnly(t);
    setForYouOn(false);
  }, []);
  // "For you" with nothing chosen yet opens the chooser; chosen, it toggles.
  const onForYou = useCallback(() => {
    if (!hasPrefs(prefs) || forYouOn) {
      if (!hasPrefs(prefs)) setChoosing(prefs);
      else setForYouOn(false);
      return;
    }
    setTopicOnly(undefined);
    setForYouOn(true);
  }, [prefs, forYouOn]);
  const [open, setOpen] = useState<string>();
  const globeEl = useRef<HTMLDivElement>(null);
  const credits = useRef<HTMLDivElement>(null);
  const globe = useRef<FrontGlobe | undefined>(undefined);
  const listRef = useRef<HTMLDivElement>(null);

  // /now?story=<id> (from search, the ticker or a shared link): open that story as soon as a
  // list that has it is here. It may be newer than the page, or asked for while on this page.
  const [asked, setAsked] = useState<string>();
  const [checked, setChecked] = useState(false);
  const pending = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!asked || !file.clusters.some((c) => c.id === asked)) return;
    pending.current = asked;
    setAsked(undefined);
    setTopicOnly(undefined);
    setRegion(undefined);
    setForYouOn(false);
    setSelection(undefined);
    setWin("24h");
    setOpen(asked);
    globe.current?.focus(asked);
    requestAnimationFrame(() =>
      listRef.current
        ?.querySelector(`[data-id="${asked}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  }, [asked, file]);

  useEffect(() => {
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    // Fresh headlines while the page is open: the hourly file, read at once and every 10 min.
    let stopped = false;
    const poll = async () => {
      const [next, nextLive] = await Promise.all([
        fresherNow(fileRef.current),
        fresherLive(liveRef.current),
      ]);
      if (next) setFile(next);
      if (stopped) return;
      if (nextLive) setLive(nextLive);
      setChecked(true);
    };
    // Drawing a new list takes a moment: not while the visitor is opening something.
    whenQuiet(400).then(() => (stopped ? undefined : poll()));
    const every = setInterval(poll, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(tick);
      clearInterval(every);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // The reader's filter: a topic chip or the followed topics; a region chip or the followed
  // regions (ADR-0023).
  const filter = useMemo<NowFilter>(
    () => ({
      topics: forYouOn ? prefs.topics : topic ? [topic] : [],
      regions: region ? [region] : forYouOn ? prefs.regions : [],
    }),
    [forYouOn, prefs, topic, region],
  );
  const counts = useMemo(() => windowCounts(file, now, filter), [file, now, filter]);
  const stories = useMemo(() => storiesIn(file, win, now, filter), [file, win, now, filter]);
  const cards = useMemo(() => cardsIn(file, win, now, filter), [file, win, now, filter]);
  // Chip counts: each row counts within the other row's choice. Like the tabs they count
  // stories; a topic or region that only has cards still gets its chip, with a 0.
  const topics = useMemo(() => {
    const f = { regions: filter.regions ?? [] };
    const n = new Map<Topic, number>();
    for (const s of storiesIn(file, win, now, f))
      n.set(s.cluster.topic, (n.get(s.cluster.topic) ?? 0) + 1);
    for (const c of cardsIn(file, win, now, f)) n.set(c.cluster.topic, n.get(c.cluster.topic) ?? 0);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [file, win, now, filter.regions]);
  const regionCounts = useMemo(() => {
    const f = { topics: filter.topics ?? [] };
    const n = new Map<Region, number>();
    for (const s of storiesIn(file, win, now, f))
      if (s.cluster.region) n.set(s.cluster.region, (n.get(s.cluster.region) ?? 0) + 1);
    for (const { cluster } of cardsIn(file, win, now, f))
      if (cluster.region) n.set(cluster.region, n.get(cluster.region) ?? 0);
    return n;
  }, [file, win, now, filter.topics]);
  const failed = file.outlets.filter((o) => !o.ok).map((o) => name(o.id));

  const placed = useMemo<FrontStory[]>(
    () =>
      [
        ...stories.map((s) => ({
          cluster: s.cluster,
          title: s.cluster.title,
          heat: Math.max(8, s.heat),
        })),
        // A card's point is the smallest on the globe: quieter than any confirmed story's.
        ...cards.map((c) => ({ cluster: c.cluster, title: c.headline.title, heat: 1 })),
      ].flatMap(({ cluster, title, heat }) =>
        cluster.place
          ? [
              {
                slug: cluster.id,
                title,
                color: "#ffb547",
                heat,
                lon: cluster.place.lon,
                lat: cluster.place.lat,
              },
            ]
          : [],
      ),
    [stories, cards],
  );
  const shown = useMemo(() => (layers.news ? placed : []), [placed, layers.news]);
  const nature = useMemo<NaturePoint[]>(
    () => [
      ...(layers.quakes
        ? (live?.quakes ?? []).map((q) => ({
            id: `q:${q.id}`,
            kind: "quake" as const,
            lon: q.lon,
            lat: q.lat,
            mag: q.mag,
          }))
        : []),
      ...(layers.nature
        ? (live?.events ?? []).map((e) => ({
            id: `e:${e.id}`,
            kind: e.kind,
            lon: e.lon,
            lat: e.lat,
          }))
        : []),
    ],
    [live, layers.quakes, layers.nature],
  );
  const natureRef = useRef(nature);
  natureRef.current = nature;
  // A country's pulse reads the whole day, whatever window the list shows.
  const day = useMemo(() => storiesIn(file, "24h", now), [file, now]);
  const storiesRef = useRef(day);
  storiesRef.current = day;
  const recentRef = useRef(recent);
  recentRef.current = recent;
  const placedRef = useRef(shown);
  placedRef.current = shown;

  const choose = useCallback((id: string | undefined, fromGlobe = false) => {
    setSelection(undefined);
    setOpen((cur) => (cur === id && !fromGlobe ? undefined : id));
    globe.current?.focus(id);
    if (fromGlobe && id)
      requestAnimationFrame(() =>
        listRef.current
          ?.querySelector(`[data-id="${id}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
  }, []);

  // A click on the globe: an earthquake or an event opens its card; a story opens in the list.
  const pick = useCallback(
    (id: string) => {
      const l = liveRef.current;
      if (id.startsWith("q:")) {
        const quake = l?.quakes.find((q) => `q:${q.id}` === id);
        if (quake) {
          setSelection({ kind: "quake", quake });
          globe.current?.look(quake.lon, quake.lat, 8e6);
        }
        return;
      }
      if (id.startsWith("e:")) {
        const event = l?.events.find((e) => `e:${e.id}` === id);
        if (event) {
          setSelection({ kind: "event", event });
          globe.current?.look(event.lon, event.lat, 8e6);
        }
        return;
      }
      choose(id, true);
    },
    [choose],
  );
  // A click on the ground: that country's pulse.
  const ground = useCallback(async (lon: number, lat: number) => {
    const countries = await loadCountries();
    const country = countryAt(lon, lat, countries);
    if (!country) return setSelection(undefined);
    setOpen(undefined);
    setSelection({
      kind: "country",
      pulse: countryPulse(
        country,
        storiesRef.current,
        liveRef.current,
        recentRef.current,
        countries,
      ),
    });
    globe.current?.look(country.label[0], country.label[1], 6e6);
  }, []);
  const groundRef = useRef(ground);
  groundRef.current = ground;
  const filmed = useMemo(
    () => stories.filter((s) => s.cluster.nowFilm).map((s) => ({ id: s.cluster.id, heat: s.heat })),
    [stories],
  );
  const onSurprise = useCallback(() => {
    const next = surprise(filmed, Math.random(), open);
    if (next) choose(next.id, true);
  }, [filmed, open, choose]);

  // The globe is built once; story changes go through update().
  const [globeState, setGlobeState] = useState<"starting" | "slow" | "live" | "failed">("starting");
  const [globeAsked, setGlobeAsked] = useState(false);
  useEffect(() => {
    const el = globeEl.current;
    const cr = credits.current;
    if (!el || !cr) return;
    if (!globeAsked && slowConnection()) {
      setGlobeState("slow");
      return;
    }
    setGlobeState("starting");
    const stop = startGlobe<FrontGlobe>(
      el,
      async () => {
        const { createFrontGlobe } = await import("@/globe/front");
        return createFrontGlobe(el, cr, placedRef.current, (id) => pick(id), {
          zoom: true,
          night: true,
          face: "stories",
          onGround: (lon, lat) => groundRef.current(lon, lat),
        });
      },
      {
        made: (g) => {
          globe.current = g;
          g.update(placedRef.current);
          g.setNature(natureRef.current);
          if (pending.current) g.focus(pending.current);
        },
        ready: () => setGlobeState("live"),
        failed: () => setGlobeState("failed"),
      },
      globeAsked ? 150 : 700,
    );
    return () => {
      stop();
      globe.current = undefined;
    };
  }, [pick, globeAsked]);
  useEffect(() => {
    globe.current?.update(shown);
  }, [shown]);
  useEffect(() => {
    globe.current?.setNature(nature);
  }, [nature]);

  // The film page opens on what the list already knows; the film itself is fetched when its
  // story is opened, so "Watch the film" has it at hand.
  useEffect(() => {
    for (const s of day) if (s.cluster.nowFilm) rememberIntro(introOf(s));
  }, [day]);
  useEffect(() => {
    if (!open || !day.some((s) => s.cluster.id === open && s.cluster.nowFilm)) return;
    loadNowFilm(open);
    // Next.js fetches a page when its link is on screen; on a phone the link is still below.
    router.prefetch(`/now/film?id=${open}`);
    // Someone reading a story with a film may watch it: the 3D code is what they'd wait for.
    let stopped = false;
    if (!savesData()) whenQuiet(1500).then(() => (stopped ? undefined : loadCesium()));
    return () => {
      stopped = true;
    };
  }, [open, day, router]);

  return (
    <main className="grid min-h-0 flex-1 grid-rows-[40vh_1fr] lg:grid-cols-[minmax(380px,460px)_1fr] lg:grid-rows-1">
      <Suspense>
        <AskedStory onAsk={setAsked} />
      </Suspense>
      <aside
        data-page
        className="panel-stack order-2 min-h-0 overflow-y-auto border-moon/8 lg:order-1 lg:border-r"
      >
        <div className="px-5 pt-5 pb-4 sm:px-6 sm:pt-8">
          <h1 className="font-serif text-3xl font-light tracking-[-0.02em] text-moon sm:text-4xl">
            Now
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-dust/60 sm:text-sm">
            The news of the last hours from {file.outlets.length} outlets, grouped into stories.
            Every headline opens the outlet&apos;s own article.
          </p>
          <p className="mt-3 text-xs text-dust/45">
            Collected {ago(file.generatedAt, now)} ·{" "}
            {isLate(file.generatedAt, now)
              ? "the next update is late"
              : `updated about every ${COLLECT_EVERY_MIN} minutes`}
            {failed.length > 0 && ` · not reached this time: ${failed.join(", ")}`}
          </p>

          {asked && checked && (
            <p className="mt-3 text-sm text-dust/75">
              The story you opened has left the last 24 hours. These are the newest.
            </p>
          )}

          <div
            className="mt-5 grid grid-cols-3 rounded-full border border-moon/10 p-1 text-sm"
            role="tablist"
          >
            {WINDOWS.map((w) => (
              <button
                key={w}
                type="button"
                role="tab"
                aria-selected={w === win}
                onClick={() => setWin(w)}
                className={`rounded-full px-3 py-1.5 transition-colors ${w === win ? "bg-moon/12 text-moon" : "text-dust/55 hover:text-moon"}`}
              >
                {WINDOW_LABEL[w]} <span className="text-dust/40 tabular-nums">{counts[w]}</span>
              </button>
            ))}
          </div>

          <RegionChips counts={regionCounts} region={region} setRegion={setRegion} />
          <TopicChips
            topics={topics}
            topic={topic}
            setTopic={setTopic}
            forYou={prefs}
            forYouOn={forYouOn}
            onForYou={onForYou}
          />
          {forYouOn && !choosing && (
            <p className="mt-2 text-xs text-dust/45">
              Following {[...prefs.topics.map((t) => TOPIC_LABEL[t]), ...prefs.regions].join(", ")}{" "}
              ·{" "}
              <button
                type="button"
                onClick={() => setChoosing(prefs)}
                className="text-dust/70 underline decoration-moon/30 underline-offset-4 hover:text-moon"
              >
                Edit
              </button>
            </p>
          )}
          {choosing && (
            <ForYouChooser
              value={choosing}
              onChange={setChoosing}
              onDone={() => {
                savePrefs(choosing);
                setChoosing(undefined);
                setTopicOnly(undefined);
                setForYouOn(hasPrefs(choosing));
              }}
            />
          )}
        </div>

        <div ref={listRef}>
          {stories.length === 0 && cards.length > 0 ? (
            <p className="px-5 py-6 text-sm leading-relaxed text-dust/55 sm:px-6">
              No story here that two outlets have reported yet.
            </p>
          ) : stories.length === 0 ? (
            <div className="px-5 py-10 text-sm leading-relaxed text-dust/55 sm:px-6">
              {isLate(file.generatedAt, now)
                ? `No headlines in this window: the news was last collected ${ago(file.generatedAt, now)}, and the next update is late.`
                : `No headlines in this window yet. Headlines are collected about every ${COLLECT_EVERY_MIN} minutes.`}
              {win !== "24h" && (
                <button
                  type="button"
                  onClick={() => setWin("24h")}
                  className="ml-1 text-moon underline decoration-moon/30 underline-offset-4"
                >
                  Show 24 hours
                </button>
              )}
            </div>
          ) : (
            <ol className="divide-y divide-moon/8 border-t border-moon/8">
              {stories.map((s) => {
                const first = lead(s);
                const others = s.outlets.filter((o) => o !== first?.outlet);
                const spot = blindSpot(s.outlets);
                const isOpen = open === s.cluster.id;
                return (
                  <li key={s.cluster.id} data-id={s.cluster.id}>
                    <button
                      type="button"
                      onClick={() => choose(s.cluster.id)}
                      aria-expanded={isOpen}
                      className={`block w-full px-5 py-4 text-left transition-colors sm:px-6 ${isOpen ? "bg-moon/[0.04]" : "hover:bg-moon/[0.03]"}`}
                    >
                      <span className="flex flex-wrap items-center gap-x-2 text-xs text-dust/50">
                        {s.breaking && <span className="font-medium text-sodium">Breaking</span>}
                        <span>{TOPIC_LABEL[s.cluster.topic]}</span>
                        {s.cluster.place && <span>· {s.cluster.place.name}</span>}
                        <span>· {ago(s.headlines[0]?.t ?? file.generatedAt, now)}</span>
                      </span>
                      <span className="mt-1.5 block font-serif text-[1.15rem] leading-snug text-moon">
                        {s.cluster.title}
                      </span>
                      <span className="mt-1.5 block text-xs text-dust/45">
                        {first && <span className="text-dust/70">{name(first.outlet)}</span>}
                        {others.length > 0 && ` · also ${others.map(name).join(", ")}`}
                        {spot && <span> · only outlets based in {spot}</span>}
                        {(s.cluster.nowFilm || s.cluster.film) && (
                          <span className="font-medium text-sodium"> · Film</span>
                        )}
                      </span>
                    </button>
                    {isOpen &&
                      (s.cluster.context ||
                        s.cluster.film ||
                        s.cluster.nowFilm ||
                        s.cluster.why) && (
                        <div className="space-y-3 px-5 pb-4 sm:px-6">
                          <FollowButton
                            target={{
                              key: followKey(
                                s.cluster.context?.title,
                                `/now?story=${s.cluster.id}`,
                              ),
                              title: s.cluster.title,
                              href: `/now?story=${s.cluster.id}`,
                            }}
                          />
                          {/* Why it is news, measured (ADR-0021). */}
                          {s.cluster.why && s.cluster.why.length > 0 && (
                            <p className="text-xs text-dust/55">
                              <span className="text-dust/75">Why it's here:</span>{" "}
                              {s.cluster.why.join(" · ")}
                            </p>
                          )}
                          {/* This hour's film first; an edition's earlier film of the story after it. */}
                          {s.cluster.nowFilm && (
                            <Link
                              href={`/now/film?id=${s.cluster.id}`}
                              onPointerEnter={() => loadNowFilm(s.cluster.id)}
                              className="inline-flex items-center gap-2 rounded-full bg-sodium px-4 py-1.5 text-sm font-medium text-[#1a1206] transition-colors hover:bg-[#ffc46e] active:scale-[0.98]"
                            >
                              Watch the film
                            </Link>
                          )}
                          {s.cluster.film && (
                            <FilmLink
                              href={`/story/${s.cluster.film.date}/${s.cluster.film.slug}`}
                              className="group flex items-center gap-2 text-sm text-dust/70 hover:text-moon"
                            >
                              {s.cluster.nowFilm ? "Earlier on Earthlog" : "Watch Earthlog's film"}
                              <span className="truncate text-dust/50 group-hover:text-dust/70">
                                · {s.cluster.film.title}
                              </span>
                            </FilmLink>
                          )}
                          {s.cluster.context && (
                            <div className="rounded-xl border border-moon/8 bg-moon/[0.03] p-3.5">
                              <p className="text-xs text-dust/45">
                                Background from{" "}
                                <a
                                  href={s.cluster.context.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-dust/70 underline decoration-moon/20 underline-offset-4 hover:text-moon"
                                >
                                  Wikipedia: {s.cluster.context.title}
                                </a>{" "}
                                · CC BY-SA
                              </p>
                              <p className="mt-1.5 text-sm leading-relaxed text-dust/75">
                                {s.cluster.context.text}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    {isOpen && (
                      <ul className="space-y-3 px-5 pb-5 sm:px-6">
                        {s.headlines.map((h) => (
                          <li key={h.id}>
                            <a
                              href={h.url}
                              target="_blank"
                              rel="noreferrer"
                              className="group block text-sm"
                            >
                              <span className="text-xs text-dust/45">
                                {name(h.outlet)} · {hhmm(h.t)}
                              </span>
                              <span className="mt-0.5 flex items-start gap-1.5 leading-snug text-dust/80 group-hover:text-moon">
                                {h.title}
                                <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-dust/40" />
                              </span>
                            </a>
                          </li>
                        ))}
                        {s.cluster.place && (
                          <li className="text-xs text-dust/40">
                            Placed at {s.cluster.place.name} because the headlines name{" "}
                            {s.cluster.place.basis === "country" ? "the country" : "the place"}.
                          </li>
                        )}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {cards.length > 0 && <LoneReports cards={cards} now={now} open={open} />}
        </div>

        <p className="px-5 py-6 text-xs leading-relaxed text-dust/40 sm:px-6">
          Headlines and links from{" "}
          {OUTLETS.map((o, k) => (
            <span key={o.id}>
              {k > 0 && (k === OUTLETS.length - 1 ? " and " : ", ")}
              <a href={o.homepage} target="_blank" rel="noreferrer" className="hover:text-moon">
                {o.name}
              </a>
            </span>
          ))}
          . Earthlog keeps only each headline, its link and its time, for three days.
        </p>
      </aside>

      <div className="relative order-1 min-h-0 lg:order-2">
        <div className="absolute inset-0 overflow-hidden" aria-hidden>
          {/* As large as the 3D globe, which is measured by the height of this panel. */}
          <EarthStill
            className={`absolute top-1/2 left-1/2 h-[135%] w-auto max-w-none -translate-1/2 transition-opacity duration-1000 lg:h-[104%] ${globeState === "live" ? "opacity-0" : "opacity-80"}`}
          />
        </div>
        <div className="globe-in absolute inset-0" data-ready={globeState === "live" || undefined}>
          <div ref={globeEl} className="earthlog-globe absolute inset-0" />
        </div>
        <div ref={credits} className="hidden" aria-hidden />
        <EarthControls
          live={live}
          layers={layers}
          setLayers={setLayers}
          onSurprise={onSurprise}
          canSurprise={filmed.length > 1}
        />
        {selection ? (
          <SelectionCard
            selection={selection}
            now={now}
            onClose={() => setSelection(undefined)}
            onStory={(id) => choose(id, true)}
          />
        ) : (
          <GlobeNote state={globeState} onLoad={() => setGlobeAsked(true)} />
        )}
        <LitCaption className="pointer-events-none absolute right-4 bottom-3 hidden text-right sm:block" />
      </div>
    </main>
  );
}

/** Reads ?story= from the address, also when it changes while this page is open. */
function AskedStory({ onAsk }: { onAsk: (id: string) => void }) {
  const id = useSearchParams().get("story");
  useEffect(() => {
    if (id) onAsk(id);
  }, [id, onAsk]);
  return null;
}

/** What the globe can do now, or why it is a still picture. */
function GlobeNote({
  state,
  onLoad,
}: {
  state: "starting" | "slow" | "live" | "failed";
  onLoad: () => void;
}) {
  const place = "absolute bottom-3 left-4 text-xs text-dust/70";
  if (state === "live")
    return (
      <p className={`${place} pointer-events-none hidden sm:block`}>
        Click a country to see its news
      </p>
    );
  if (state === "slow")
    return (
      <p className={place}>
        Still picture: slow connection.{" "}
        <button
          type="button"
          onClick={onLoad}
          className="py-2 text-moon underline decoration-moon/40 underline-offset-4"
        >
          Load the 3D globe
        </button>
      </p>
    );
  return (
    <p className={`${place} pointer-events-none`}>
      {state === "starting" ? "The 3D globe is loading…" : "The 3D globe can't run on this device."}
    </p>
  );
}

/**
 * Hard news only one outlet has reported so far (ADR-0023). The outlet's headline as published,
 * linking straight to its article: no film, no background, nothing that makes it look confirmed.
 */
function LoneReports({
  cards,
  now,
  open,
}: {
  cards: NowCard[];
  now: number;
  open: string | undefined;
}) {
  return (
    <section aria-labelledby="lone-reports" className="border-t border-moon/8">
      <div className="px-5 pt-6 pb-3 sm:px-6">
        <h2 id="lone-reports" className="text-sm text-dust/70">
          Waiting for a second outlet{" "}
          <span className="text-dust/40 tabular-nums">{cards.length}</span>
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-dust/45">
          Headlines as published. When another outlet reports the same event, it becomes a story.
          The numbers above count stories only.
        </p>
      </div>
      <ul className="divide-y divide-moon/8 border-t border-moon/8">
        {cards.map(({ cluster, headline, copies }) => (
          <li
            key={cluster.id}
            data-id={cluster.id}
            className={`px-5 py-3 sm:px-6 ${open === cluster.id ? "bg-moon/[0.04]" : ""}`}
          >
            <a href={headline.url} target="_blank" rel="noreferrer" className="group block">
              <span className="block text-sm leading-snug text-dust/80 group-hover:text-moon">
                {headline.title}
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-dust/45">
                <span className="inline-flex items-center gap-0.5 text-dust/70 underline decoration-moon/20 underline-offset-4 group-hover:text-moon">
                  {name(headline.outlet)}
                  <ArrowUpRight size={12} className="shrink-0" aria-hidden />
                </span>
                <span>· {ago(headline.t, now)}</span>
                {cluster.place && <span>· {cluster.place.name}</span>}
              </span>
            </a>
            <p className="mt-1 text-[13px] text-dust/70">
              {copies.length === 0 ? (
                "Reported by one outlet so far"
              ) : (
                <>
                  One report, also carried by{" "}
                  {copies.map((c, i) => (
                    <span key={c.id}>
                      {i > 0 && ", "}
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-dust/70 underline decoration-moon/20 underline-offset-4 hover:text-moon"
                      >
                        {name(c.outlet)}
                      </a>
                    </span>
                  ))}
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
