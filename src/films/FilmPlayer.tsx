"use client";

// A hand-made scene film: the picture, one line, one detail and one source at a time.
// The title is on screen at once; without 3D the whole story is there as text.
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readReadingPace, writeReadingPace } from "@/player/reading-pace";
import { READING_PACES, type ReadingPace } from "@/scene/pace";
import { Evidence } from "./Evidence";
import { type FilmEngine, startEngine } from "./engine";
import { FilmText } from "./FilmText";
import styles from "./film.module.css";
import { Key } from "./Key";
import { linkedScene, sceneLink } from "./moment-link";
import { Panel } from "./Panel";
import { PARTS } from "./parts";
import { SourceLine } from "./SourceLine";
import { timeScenes } from "./timing";
import type { Film, Tag } from "./types";

const PACE_NAMES: Record<ReadingPace, string> = { slow: "Slow", normal: "Normal", fast: "Fast" };

type Phase = "loading" | "film" | "text" | "no-3d" | "failed";
type Open = { panel: "source" } | { panel: "list"; code?: string } | undefined;

function canDraw3D(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gl !== null;
}

/** An element the engine moves: it is there as soon as the picture is. */
function useElement<T extends HTMLElement>() {
  return useRef<T>(null);
}

export function FilmPlayer({ script }: { script: Film }) {
  const scenes = useMemo(() => timeScenes(script), [script]);
  const parts = PARTS[script.id];
  const [phase, setPhase] = useState<Phase>("loading");
  const [tags, setTags] = useState<readonly Tag[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pace, setPace] = useState<ReadingPace>("normal");
  const [open, setOpen] = useState<Open>();
  /** The scene whose link was copied: moving on brings "Copy link" back. */
  const [copied, setCopied] = useState<string>();
  const engine = useRef<FilmEngine>(undefined);
  const canvas = useElement<HTMLCanvasElement>();
  const labels = useElement<HTMLDivElement>();
  const chapter = useElement<HTMLParagraphElement>();
  const count = useElement<HTMLParagraphElement>();
  const foot = useElement<HTMLDivElement>();
  const main = useElement<HTMLDivElement>();
  const detail = useElement<HTMLDivElement>();
  const bar = useElement<HTMLDivElement>();
  const reading = phase === "text" || phase === "no-3d" || phase === "failed";

  const show = useCallback((next: Open) => {
    engine.current?.pause();
    setOpen(next);
  }, []);

  useEffect(() => {
    if (reading || !parts) return;
    let stopped = false;
    let own: FilmEngine | undefined;
    const lost = () => setPhase("failed");
    const surface = canvas.current;
    surface?.addEventListener("webglcontextlost", lost);
    (async () => {
      if (!canDraw3D()) return setPhase("no-3d");
      const saved = readReadingPace() ?? "normal";
      setPace(saved);
      const { makePicture } = await parts.picture();
      await document.fonts.ready;
      if (stopped || !surface) return;
      const picture = await makePicture(surface, scenes);
      if (stopped) return picture.dispose();
      setTags(picture.tags);
      const el = {
        canvas: surface,
        labels: labels.current,
        chapter: chapter.current,
        count: count.current,
        foot: foot.current,
        main: main.current,
        detail: detail.current,
        bar: bar.current,
      };
      const { labels: l, chapter: c, count: n, foot: f, main: m, detail: d, bar: b } = el;
      if (!l || !c || !n || !f || !m || !d || !b) return picture.dispose();
      const scene = linkedScene(window.location.href, scenes);
      own = startEngine(
        { canvas: surface, labels: l, chapter: c, count: n, foot: f, main: m, detail: d, bar: b },
        picture,
        scenes,
        {
          pace: saved,
          still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          scene,
        },
        {
          onScene: setIndex,
          onPlaying: setPlaying,
          onPick: (code) => show({ panel: "list", code }),
        },
      );
      engine.current = own;
      setPhase("film");
      own.play();
    })().catch((err: unknown) => {
      if (stopped) return;
      console.error("The film's picture failed", err);
      setPhase("failed");
    });
    return () => {
      stopped = true;
      surface?.removeEventListener("webglcontextlost", lost);
      own?.stop();
      engine.current = undefined;
    };
  }, [reading, parts, scenes, show, canvas, labels, chapter, count, foot, main, detail, bar]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !engine.current) return;
      const on = e.target instanceof Element ? e.target : undefined;
      if (on?.closest("dialog, input, select, textarea")) return;
      if (e.code === "ArrowRight") engine.current.step(1);
      else if (e.code === "ArrowLeft") engine.current.step(-1);
      else if (e.code === "Space" && !on?.closest("button, a, summary")) {
        e.preventDefault();
        engine.current.toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (reading)
    return (
      <FilmText
        script={script}
        list={parts?.list}
        top={
          <p className={styles.notice}>
            {phase === "text" ? (
              <button type="button" onClick={() => setPhase("loading")}>
                Watch the film
              </button>
            ) : phase === "no-3d" ? (
              "This device can’t draw the film’s 3D picture. The whole story is here."
            ) : (
              "The film’s picture stopped working. The whole story is here."
            )}
          </p>
        }
      />
    );

  const scene = scenes[index];
  const choosePace = (p: ReadingPace) => {
    writeReadingPace(p);
    setPace(p);
    engine.current?.setPace(p);
  };
  const list = parts?.list;
  const copyLink = async () => {
    if (!scene) return;
    const url = sceneLink(window.location.href, scene.id);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(scene.id);
    } catch {
      window.prompt("Copy this link", url);
    }
  };

  return (
    <main className={styles.film} data-live={phase === "film"}>
      <h1 className={styles.hidden}>{script.title}</h1>
      <canvas ref={canvas} className={styles.canvas} aria-hidden />
      <div ref={labels} className={styles.labels}>
        {tags.map(({ id, value, text, pick }) => {
          const words = (
            <>
              {value !== undefined && <b>{typeof value === "string" ? value : ""}</b>}
              {text}
            </>
          );
          return pick ? (
            <button key={id} type="button" onClick={() => show({ panel: "list", code: pick })}>
              {words}
            </button>
          ) : (
            <span key={id}>{words}</span>
          );
        })}
      </div>
      <p ref={count} className={styles.count}>
        <b />
        <span />
      </p>
      <p ref={chapter} className={styles.chapter}>
        {scene?.chapterTitle}
      </p>

      <div ref={foot} className={styles.foot}>
        <div aria-live="polite">
          <div ref={main} className={styles.main}>
            {scene?.main}
          </div>
          <div ref={detail}>
            {scene?.key && <Key lines={scene.key} />}
            {scene?.more && <p className={styles.more}>{scene.more}</p>}
            {scene && (
              <p className={styles.source}>
                <span>
                  <SourceLine cites={scene.cites} sources={script.sources} />
                </span>{" "}
                <button type="button" onClick={() => show({ panel: "source" })}>
                  Exact words
                </button>
              </p>
            )}
          </div>
        </div>
        <p className={styles.note}>{scene?.note ?? script.note}</p>
        <p className={styles.narration}>{script.narration}</p>
        <p className={styles.links}>
          {list && (
            <button type="button" onClick={() => show({ panel: "list" })}>
              {list.title}
            </button>
          )}
          <button type="button" onClick={() => setPhase("text")}>
            Read as text
          </button>
          <button type="button" onClick={copyLink} title="Copy a link that opens at this scene">
            <span aria-live="polite">{copied === scene?.id ? "Link copied" : "Copy link"}</span>
          </button>
          <Link href="/films">All films</Link>
        </p>
      </div>

      <div className={styles.controls}>
        <div>
          <button type="button" onClick={() => engine.current?.step(-1)}>
            Back
          </button>
          <button type="button" onClick={() => engine.current?.toggle()}>
            {playing ? "Pause" : "Play"}
          </button>
          <button type="button" onClick={() => engine.current?.step(1)}>
            Next
          </button>
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own box */}
        <div role="group" aria-label="Reading pace">
          {READING_PACES.map((p) => (
            <button key={p} type="button" aria-pressed={p === pace} onClick={() => choosePace(p)}>
              {PACE_NAMES[p]}
            </button>
          ))}
        </div>
      </div>
      <div
        className={styles.bar}
        role="progressbar"
        aria-label="Scene"
        aria-valuemin={1}
        aria-valuemax={scenes.length}
        aria-valuenow={index + 1}
      >
        <div ref={bar} />
      </div>

      <div className={styles.cover} inert={phase === "film"}>
        <header className={styles.pageTop}>
          <Link href="/">Earthlog</Link>
          <Link href="/films">All films</Link>
        </header>
        <div className={styles.text}>
          <p className={styles.kind}>
            {script.kind}, {script.date}
          </p>
          <p className={styles.coverTitle} aria-hidden>
            {script.title}
          </p>
          <p className={styles.summary}>{script.summary}</p>
          <p className={styles.narration}>{script.narration}</p>
          <p className={styles.notice} role="status">
            {phase === "loading" && "The picture is loading."}{" "}
            <button type="button" onClick={() => setPhase("text")}>
              Read it as text
            </button>
          </p>
        </div>
      </div>

      {open?.panel === "source" && scene && (
        <Panel title="Where this comes from" onClose={() => setOpen(undefined)}>
          <p className={styles.claim}>
            {[scene.main, scene.more].filter(Boolean).join(" ") || scene.chapterTitle}
          </p>
          <Evidence cites={scene.cites} sources={script.sources} />
        </Panel>
      )}
      {open?.panel === "list" && list && (
        <Panel title={list.title} onClose={() => setOpen(undefined)}>
          <Suspense fallback={<p>Getting the list.</p>}>
            <list.List open={open.code} />
          </Suspense>
        </Panel>
      )}
    </main>
  );
}
