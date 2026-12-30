"use client";

// A film page from the first moment: the story's title, its first caption with its source and
// the whole text to read are on screen at once, while the 3D player starts behind them. When
// the player runs, this cover fades and the film is there. If the 3D never starts, the story
// is still told.
import { ArrowUpRight, Play, X } from "lucide-react";
import Link from "next/link";
import { lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { cameByClick } from "@/components/Going";
import { EarthStill } from "@/components/globe/EarthStill";
import { onGlobeFrame } from "@/globe/frames";
import { dayTime } from "@/lib/dates";
import { whenQuiet } from "@/lib/quiet";
import { loadCesium, warmUp } from "@/lib/start-globe";
import { type SceneBundle, usePlayer } from "@/player/store";
import type { FollowTarget } from "@/scene/follow";
import { outletById } from "@/scene/outlets";
import type { Beat, Evidence, Scene, Source } from "@/scene/schema";
import { ms } from "@/scene/schema";

const player = () => import("@/components/player/Player").then((m) => ({ default: m.Player }));
const Player = lazy(player);

/** The film page is there for the 3D, so it waits less for a quiet moment than a globe does. */
const CALM_MS = 250;
/**
 * How long the finished globe may keep the cover up while its pictures arrive. On a slow
 * connection a globe shown sooner is half black; the captions go on meanwhile.
 */
const TILES_MS = 10_000;
/** After this the cover says that the 3D is slow, and opens the text. */
const LATE_MS = 25_000;

export interface FilmCover {
  title: string;
  /** Kind, place, time, outlets: what is known before the film is here. */
  line?: string;
}

type Phase = "waiting" | "live" | "late" | "impossible";

function canDraw3D(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gl !== null;
}

export function FilmStage({
  cover,
  scene,
  bundle,
  back,
  follow,
  notice,
  problem,
}: {
  cover: FilmCover;
  /** The captions, which can arrive before the rest of the film. */
  scene?: Scene | undefined;
  bundle?: SceneBundle | undefined;
  back: { href: string; label: string } | undefined;
  follow?: FollowTarget | undefined;
  /** A line above the film, such as its age. */
  notice?: ReactNode;
  /** Shown in the caption's place when the film can't come. */
  problem?: ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>("waiting");
  const [mounted, setMounted] = useState(false);
  const [reading, setReading] = useState(false);
  const [uncovered, setUncovered] = useState(false);
  // A press on "Watch the film" was the wish to play it; an address opened by itself was not.
  const [wantPlay, setWantPlay] = useState(cameByClick);
  // Pressing Play here means: don't wait for a quiet moment.
  const pressed = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const story = scene ?? bundle?.scene;
  // While the 3D loads, the captions go on by themselves, so the story is told either way. The
  // player and its clock don't exist yet; when they do, the film starts at the caption on
  // screen. After the last caption it starts from the beginning.
  const [line, setLine] = useState(0);
  const beats = story?.beats.length ?? 0;
  const text = story?.beats[line]?.text;
  const told = beats > 0 && line >= beats;
  useEffect(() => {
    if (!wantPlay || uncovered || reading || text === undefined) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // A calm reader's pace: about 15 characters a second, plus a moment to find the line.
    const t = setTimeout(() => setLine((n) => n + 1), 1800 + text.length * 65);
    return () => clearTimeout(t);
  }, [wantPlay, uncovered, reading, text]);
  const lineRef = useRef(0);
  lineRef.current = told ? 0 : line;

  // One heavy step at a time, each in a quiet moment: Cesium's code, then the player.
  useEffect(() => {
    if (!bundle) return;
    let stopped = false;
    const skip = () => stopped || pressed.current;
    (async () => {
      // Two frames, so the words are painted before anything heavy begins.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await whenQuiet(CALM_MS, skip);
      if (stopped) return;
      if (!canDraw3D()) return setPhase("impossible");
      await Promise.all([loadCesium(), player()]);
      await whenQuiet(CALM_MS, skip);
      if (!stopped) setMounted(true);
    })().catch(() => stopped || setPhase("late"));
    return () => {
      stopped = true;
    };
  }, [bundle]);

  // The player says when its globe exists; its first frames are then drawn one by one.
  useEffect(() => {
    if (!mounted) return;
    let stopped = false;
    let begun = false;
    let tilesIn = false;
    const off = onGlobeFrame((_canvas, loaded) => {
      tilesIn = loaded;
    });
    const begin = async () => {
      if (begun || !usePlayer.getState().globeReady) return;
      begun = true;
      const el = stage.current?.querySelector<HTMLElement>(".earthlog-globe");
      if (el)
        await warmUp(el, {
          calmMs: CALM_MS,
          skip: () => stopped || pressed.current,
          stopped: () => stopped,
        });
      const until = performance.now() + TILES_MS;
      while (!stopped && !tilesIn && performance.now() < until)
        await new Promise((r) => setTimeout(r, 100));
      if (!stopped) setPhase("live");
    };
    const unsubscribe = usePlayer.subscribe(begin);
    begin();
    return () => {
      stopped = true;
      off();
      unsubscribe();
    };
  }, [mounted]);

  useEffect(() => {
    if (!bundle || phase !== "waiting") return;
    const t = setTimeout(() => setPhase("late"), LATE_MS);
    return () => clearTimeout(t);
  }, [bundle, phase]);

  const start = useCallback((play: boolean) => {
    setUncovered(true);
    setReading(false);
    const s = usePlayer.getState();
    const beat = s.bundle?.scene.beats[lineRef.current];
    // A shared link (?t=) has its own moment.
    if (beat && lineRef.current > 0 && !new URLSearchParams(window.location.search).has("t"))
      s.seekTo(ms(beat.t));
    if (play && !s.clock.playing) s.togglePlay();
  }, []);

  // Ready: the film takes over, unless someone is in the middle of reading.
  useEffect(() => {
    if (phase === "live" && !uncovered && !reading)
      start(wantPlay && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [phase, uncovered, reading, wantPlay, start]);

  const showText = reading || phase === "impossible";
  const shown = story?.beats[Math.min(line, beats - 1)];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-void">
      {notice}
      <div ref={stage} className="relative min-h-0 flex-1">
        {mounted && bundle && (
          <div inert={!uncovered} className="absolute inset-0 [&>main]:h-full">
            <Suspense>
              <Player bundle={bundle} {...(back ? { back } : {})} {...(follow ? { follow } : {})} />
            </Suspense>
          </div>
        )}
        {/* Kept in the page while it fades; then out of reach for keyboard and screen reader. */}
        <main
          inert={uncovered}
          className={`absolute inset-0 z-40 overflow-hidden bg-void transition-[opacity,visibility] duration-700 ${uncovered ? "invisible opacity-0" : ""}`}
        >
          <EarthStill
            className={`absolute top-1/2 left-1/2 h-[128vmin] w-auto max-w-none -translate-1/2 transition-opacity duration-300 sm:h-[104vmin] ${problem || showText ? "opacity-15" : "opacity-70"}`}
          />
          <div
            className="absolute inset-0 bg-linear-to-b from-void/80 via-void/20 to-void"
            aria-hidden
          />
          <div className="relative flex h-full flex-col p-4 sm:p-6 md:p-8">
            {/* The same place and type as the player's title, so nothing jumps when it fades. */}
            <header className="max-w-2xl shrink-0">
              <Link
                href={back?.href ?? "/"}
                className="text-xs font-medium text-dust/80 hover:text-dust"
              >
                Earthlog{back ? ` · ${back.label}` : ""}
              </Link>
              <h1 className="mt-2 font-serif text-xl leading-tight font-normal tracking-[-0.015em] text-moon sm:mt-3 sm:text-2xl md:text-4xl">
                {story?.title ?? cover.title}
              </h1>
              <p className="mt-1.5 text-sm text-dust/70 md:text-base">
                {story?.subtitle ?? cover.line}
              </p>
              {story && (
                <p className="mt-1 text-xs font-medium text-dust/70">
                  Made {dayTime(story.generatedBy.at)}
                  {story.generatedBy.method === "claude" &&
                    " · AI-written narration, every sentence checked against cited data"}
                </p>
              )}
            </header>

            {problem ? (
              <div className="panel-stack mt-6 min-h-0 flex-1 overflow-y-auto">{problem}</div>
            ) : showText && story ? (
              <FullText scene={story} bundle={bundle} />
            ) : (
              <div className="mx-auto mt-auto w-full max-w-3xl pb-6 text-center">
                {shown ? (
                  <Line key={shown.t} beat={shown} bundle={bundle} large />
                ) : (
                  <p className="text-sm text-dust/75">Getting the story…</p>
                )}
              </div>
            )}

            {!problem && (
              <div className="mx-auto w-full max-w-3xl shrink-0 pb-[4vh]">
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {phase !== "impossible" && (
                    <button
                      type="button"
                      disabled={wantPlay && phase !== "live"}
                      onClick={() => {
                        if (phase === "live") return start(true);
                        pressed.current = true;
                        setWantPlay(true);
                      }}
                      className="inline-flex h-12 items-center gap-2 rounded-full bg-moon px-6 font-medium text-void transition-colors hover:bg-white disabled:bg-moon/20 disabled:text-moon"
                    >
                      <Play size={16} fill="currentColor" aria-hidden />
                      {wantPlay && phase !== "live" ? "Starting the film…" : "Play the film"}
                    </button>
                  )}
                  {story && phase !== "impossible" && (
                    <button
                      type="button"
                      aria-expanded={reading}
                      onClick={() => setReading((r) => !r)}
                      className="inline-flex h-12 items-center gap-2 rounded-full border border-moon/30 bg-void/60 px-6 font-medium text-moon hover:border-moon/60"
                    >
                      {reading ? (
                        <>
                          <X size={16} aria-hidden /> Close the text
                        </>
                      ) : (
                        "Read it as text"
                      )}
                    </button>
                  )}
                </div>
                <p className="mt-3 text-center text-sm text-dust/75" role="status">
                  {phase === "impossible"
                    ? "The film's 3D picture can't run on this device. This is the whole story."
                    : phase === "late"
                      ? "The 3D picture is taking long. You can read the whole story now."
                      : phase === "live"
                        ? "The film is ready."
                        : "The 3D picture is loading."}
                </p>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

/** Every caption with its sources, under its chapter: the film without the picture. */
function FullText({ scene, bundle }: { scene: Scene; bundle: SceneBundle | undefined }) {
  const chapterAt = (beat: Beat) => scene.chapters.findLast((c) => ms(c.t) <= ms(beat.t))?.title;
  return (
    <section
      aria-label="The story as text"
      className="panel-stack mx-auto my-5 min-h-0 w-full max-w-2xl flex-1 overflow-y-auto"
    >
      <ol className="space-y-6">
        {scene.beats.map((beat, i) => {
          const chapter = chapterAt(beat);
          const before = scene.beats[i - 1];
          return (
            <li key={`${beat.t}${beat.text}`}>
              {chapter && chapter !== (before && chapterAt(before)) && (
                <h2 className="mb-2 text-sm font-medium text-dust/75">{chapter}</h2>
              )}
              <Line beat={beat} bundle={bundle} />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Line({
  beat,
  bundle,
  large = false,
}: {
  beat: Beat;
  bundle: SceneBundle | undefined;
  large?: boolean;
}) {
  const sources = sourcesOf(beat, bundle?.evidence, bundle?.sources);
  return (
    <>
      <p
        className={`text-moon ${large ? "caption-in" : ""} ${large ? "text-[1.4rem] leading-snug font-medium text-balance md:text-3xl" : "text-lg leading-snug"}`}
      >
        {beat.text}
      </p>
      {/* Its height is kept before the links are known, so the caption doesn't move. */}
      <p
        className={`mt-2 flex min-h-6 flex-wrap gap-x-4 text-sm text-dust/80 ${large ? "justify-center" : ""}`}
      >
        {sources.map((s) =>
          s.url ? (
            <a
              key={s.name}
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline decoration-moon/30 underline-offset-4 hover:text-moon"
            >
              {s.name}
              <ArrowUpRight size={13} aria-hidden />
            </a>
          ) : (
            <span key={s.name}>{s.name}</span>
          ),
        )}
      </p>
    </>
  );
}

/** Who says so: one link per source of a caption, at most four. */
function sourcesOf(
  beat: Beat,
  evidence: Evidence[] | undefined,
  sources: Source[] | undefined,
): { name: string; url?: string }[] {
  const out = new Map<string, { name: string; url?: string }>();
  for (const id of beat.cites) {
    const e = evidence?.find((x) => x.id === id);
    const source = sources?.find((x) => x.id === e?.source);
    // Before the evidence is here, a report's id already names its outlet.
    const name = source?.name ?? outletById(/^news:([^:]+):/.exec(id)?.[1] ?? "")?.name;
    const url = e?.url ?? source?.url;
    if (name && !out.has(name)) out.set(name, { name, ...(url ? { url } : {}) });
  }
  return [...out.values()].slice(0, 4);
}
