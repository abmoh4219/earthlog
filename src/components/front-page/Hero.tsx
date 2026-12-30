"use client";

import Image from "next/image";
import Link from "next/link";
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { savesData, whenQuiet } from "@/lib/quiet";
import { type FrontStory, lightWord, localTime } from "@/scene/front";
import { Flag } from "./Flag";
import styles from "./front.module.css";
import type { PlaceNews, PlaceScene } from "./place-scene";
import { When } from "./When";

const DWELL_MS = 13_000;
/** Where the arrow keys already mean something. */
const KEYS_TAKEN = "a, input, textarea, select, [contenteditable], [role=dialog], [role=slider]";

/**
 * On a slow connection the buttons are there seconds before the page's script. This runs with
 * the page itself and remembers the place that was tapped, so the tap isn't lost. Once the
 * page listens for itself, the empty text switches it off.
 */
const EARLY_TAP =
  "addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-place]');if(b&&window.earlyPlace!=='')window.earlyPlace=b.dataset.place})";
declare global {
  interface Window {
    earlyPlace?: string;
  }
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Go({ href, children }: { href: string; children: ReactNode }) {
  return href.startsWith("/") ? (
    <Link className={styles.go} href={href}>
      {children}
    </Link>
  ) : (
    <a className={styles.go} href={href}>
      {children}
    </a>
  );
}

/** The first screen: a story, standing where it happened. */
export function Hero({
  stories,
  now,
  live,
  header,
}: {
  stories: FrontStory[];
  now: number;
  live: boolean;
  header: ReactNode;
}) {
  const [id, setId] = useState(stories[0]?.id);
  // Moves on by itself until the visitor does anything at all; then never again.
  const [auto, setAuto] = useState(false);
  const [shown, setShown] = useState<PlaceNews>();
  const [scene, setScene] = useState<PlaceScene>();
  const box = useRef<HTMLDivElement>(null);
  const place = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLElement>(null);
  const story = stories.find((s) => s.id === id) ?? stories[0];
  const index = story ? stories.indexOf(story) : 0;
  const ahead = stories[(index + 1) % stories.length];

  const step = useCallback(
    (by: number) => setId(stories[(index + by + stories.length) % stories.length]?.id),
    [stories, index],
  );

  // The 3D comes last: after the page is readable, still, and nobody is about to click.
  useEffect(() => {
    if (savesData()) return;
    let gone = false;
    let running: PlaceScene | undefined;
    (async () => {
      await whenQuiet(500);
      if (gone || !place.current || !veil.current) return;
      try {
        const { PlaceScene } = await import("./place-scene");
        const made = await PlaceScene.start({
          box: place.current,
          veil: veil.current,
          still: reducedMotion(),
          now: () => Date.now(),
          onShown: setShown,
        });
        if (gone) return made.dispose();
        running = made;
        setScene(made);
      } catch (error) {
        console.warn("Earthlog: the 3D can't start here, so the pictures stay still.", error);
      }
    })();
    return () => {
      gone = true;
      running?.dispose();
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the ids say it all; the list is a new array every tick
  useEffect(() => {
    if (story) scene?.show(story, ahead);
  }, [scene, story?.id, ahead?.id]);

  useEffect(() => {
    const tapped = window.earlyPlace;
    window.earlyPlace = "";
    if (tapped) setId(tapped);
    else setAuto(!reducedMotion());
  }, []);

  // The time on the way to the next place. It only runs while the first screen is being seen.
  const moves = auto && stories.length > 1;
  // biome-ignore lint/correctness/useExhaustiveDependencies: starts again for every story
  useEffect(() => {
    const bar = strip.current?.querySelector<HTMLElement>("[aria-current=true] i");
    if (!moves || !bar || !box.current) {
      if (bar) bar.style.transform = "";
      return;
    }
    let inSight = true;
    const seen = new IntersectionObserver(([e]) => {
      inSight = e?.isIntersecting ?? true;
    });
    seen.observe(box.current);
    let spent = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      // Not under a pointer that is on its way to the button.
      const reading = box.current?.querySelector("[data-story] a:hover") != null;
      if (inSight && !scene?.busy && !reading) spent += Math.min(100, Math.max(0, t - last));
      last = t;
      bar.style.transform = `scaleX(${Math.min(1, spent / DWELL_MS)})`;
      if (spent >= DWELL_MS) return step(1);
      raf = requestAnimationFrame(tick);
    };
    bar.style.transform = "scaleX(0)";
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      bar.style.transform = "";
    };
  }, [moves, story?.id, scene]);

  useEffect(() => {
    const stop = () => setAuto(false);
    const onKey = (e: KeyboardEvent) => {
      stop();
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!by || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest(KEYS_TAKEN) || document.querySelector("[role=dialog]")) return;
      const view = box.current?.getBoundingClientRect();
      if (!view || view.bottom < window.innerHeight / 3) return;
      e.preventDefault();
      step(by);
      // The focus goes along when it was on one of the five.
      if (el && strip.current?.contains(el)) {
        const all = [...strip.current.querySelectorAll("button")];
        all[(index + by + all.length) % all.length]?.focus();
      }
    };
    const el = box.current;
    window.addEventListener("keydown", onKey);
    el?.addEventListener("click", stop);
    return () => {
      window.removeEventListener("keydown", onKey);
      el?.removeEventListener("click", stop);
    };
  }, [step, index]);

  // On a phone the strip scrolls sideways: the current place stays in it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the place changes
  useEffect(() => {
    const row = strip.current;
    const on = row?.querySelector<HTMLElement>("[aria-current=true]");
    if (row && on && row.scrollWidth > row.clientWidth)
      row.scrollTo({
        left: on.offsetLeft - row.offsetLeft - 20,
        behavior: reducedMotion() ? "auto" : "smooth",
      });
  }, [story?.id]);

  if (!story) return null;
  const in3d = shown?.id === story.id;

  const drag = {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      setAuto(false);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.buttons && e.currentTarget.hasPointerCapture(e.pointerId))
        scene?.turnBy(-e.movementX * 0.004);
    },
  };

  return (
    <>
      <div ref={box} className={styles.hero}>
        <div ref={place} className={styles.place} data-3d={shown ? "" : undefined} {...drag}>
          {story.still && (
            <Image
              key={story.id}
              src={`/front/${story.still}`}
              alt={`${story.place}, drawn in 3D from map data`}
              fill
              sizes="100vw"
              preload={index === 0}
              draggable={false}
            />
          )}
        </div>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed text of ours, see above */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_TAP }} />
        <div ref={veil} className={styles.veil} />
        <div className={styles.shade} />
        {header}
        {/* The outer box stays, so a screen reader hears the words that change inside it. */}
        <div data-story className={styles.story} aria-live={auto || !live ? "off" : "polite"}>
          <div key={story.id} className={styles.words} data-grave={story.grave || undefined}>
            <p className={styles.where}>
              {story.flag && <Flag code={story.flag} />}
              {story.place}
              <span>
                {[
                  story.spot,
                  live && localTime(story.zone, now),
                  in3d && lightWord(shown.sunAltitude),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </p>
            <h1>{story.headline}</h1>
            <p className={styles.say}>{story.sentence}</p>
            <div className={styles.do}>
              <Go href={story.action.href}>{story.action.label}</Go>
              <span className={styles.proof}>
                <a className={styles.src} href={story.source.url}>
                  Source: {story.source.name}
                </a>
                , <When at={story.at} now={now} live={live} />
              </span>
            </div>
          </div>
        </div>
        {/* Without the page's script the buttons can't do anything: the stories are written out
            below instead (NoScriptStories). */}
        <section
          ref={strip}
          className={styles.strip}
          aria-label="Places in the news"
          style={{ "--n": stories.length } as CSSProperties}
        >
          {stories.map((s) => (
            <button
              key={s.id}
              type="button"
              data-place={s.id}
              aria-current={s.id === story.id}
              onClick={() => setId(s.id)}
            >
              <i />
              {s.place}
              <small>{live ? localTime(s.zone, now) : "\u00a0"}</small>
            </button>
          ))}
          <a className={styles.all} href="#news">
            All stories
          </a>
        </section>
      </div>
      <p className={styles.note}>
        The buildings are a 3D model made from{" "}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>, through{" "}
        <a href="https://protomaps.com">Protomaps</a>.{" "}
        {in3d && shown.estimated > 0.5
          ? "Most heights here are estimated: the map doesn't have them."
          : "Where the map has no height for a building, we estimate it."}{" "}
        {in3d
          ? "The light is the sun as it stands there now. The weather is drawn, not measured."
          : story.still &&
            "This is a still picture: its light and weather are not the ones there now."}
      </p>
    </>
  );
}
