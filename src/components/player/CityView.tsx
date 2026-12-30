"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { publishGlobeFrame } from "@/globe/frames";
import { usePlayer } from "@/player/store";
import { type CityLayer, type FountainsLayer, type LayerRef, ms } from "@/scene/schema";
import type { Hand, World, WorldLabel } from "@/world/stage";
import { coverAt, type Plan } from "@/world/timeline";

/**
 * A 3D world over the globe: a city or a row of lava fountains (ADR-0032). three.js and the model are fetched only when a
 * film has a world, and only after the globe is up. If anything fails, the film stays on the
 * globe: its captions and sources don't depend on this.
 */
export default function CityView({
  layer,
  spanRef,
  globe,
  onCover,
}: {
  layer: CityLayer | FountainsLayer;
  spanRef: LayerRef;
  /** The globe's container, hidden while the city covers it completely. */
  globe: RefObject<HTMLDivElement | null>;
  onCover: (covered: boolean) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  // One more try when the world can't be made: a graphics card often refuses only once.
  const [tries, setTries] = useState(0);
  const globeReady = usePlayer((s) => s.globeReady);
  const [shown, setShown] = useState(false);
  const [labels, setLabels] = useState<WorldLabel[]>([]);
  const [step, setStep] = useState(-1);
  const labelsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const globeEl = globe.current;
    if (!host || !globeEl || !globeReady || !spanRef.from || !spanRef.until) return;
    // A new canvas for every run: closing a world gives its graphics context up for good, and the
    // same canvas could never have another.
    const canvas = document.createElement("canvas");
    // Above the player's general dark edges (made for a bright globe), so the harbour's mirror
    // stays visible; below the captions' own shade, which is enough by itself.
    canvas.className = "absolute inset-0 z-[6] size-full cursor-grab touch-none";
    canvas.style.visibility = "hidden";
    host.append(canvas);
    const from = ms(spanRef.from);
    const until = ms(spanRef.until);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const length = (until - from) / 1000;
    let cancelled = false;
    let city: World | undefined;
    let raf = 0;
    /** What the canvas shows now; empty means it must be drawn again. */
    let drawn = "";
    /** Which picture's words React has written. */
    let named = "";
    let unsubscribe = () => {};
    // If the city is ready only after its span began, its cloud comes then, not in mid-air.
    let start = from;
    // Dragging the picture turns the camera; the film waits, and takes it back when let go.
    const hand: Hand = { x: 0, y: 0 };
    let held = false;

    const at = () => coverAt(usePlayer.getState().clock.t, start, until, still);

    // Runs inside every clock change, so the globe and the city never both draw a moment that
    // belongs to only one of them (a clip export takes the first frame it gets).
    const apply = () => {
      const { t } = usePlayer.getState().clock;
      if (t < start) start = from;
      const cover = at();
      canvas.style.visibility = cover.city ? "visible" : "hidden";
      // Cesium's own loop skips drawing when its canvas has no size (CesiumWidget._canRender),
      // so hiding the container rests it without a change to the engine.
      globeEl.style.display = cover.globe ? "" : "none";
      setShown(cover.city);
      onCover(cover.city);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      unsubscribe();
      globeEl.style.display = "";
      canvas.style.visibility = "hidden";
      setShown(false);
      onCover(false);
      city?.destroy();
      city = undefined;
    };

    const giveUp = (why: string, err?: unknown) => {
      if (!city) return;
      console.warn(`Earthlog: ${why}; the film goes on over the globe.`, err ?? "");
      stop();
    };

    const show = (
      world: World,
      seconds: number,
      playing: boolean,
      cover: ReturnType<typeof coverAt>,
    ) => {
      world.draw(seconds, cover, playing, hand);
      const words = world.words(seconds);
      const now = cover.globe ? [] : words.labels;
      // React writes the words when the picture changes; every frame only moves them.
      const key = `${words.key}|${now.length}`;
      if (key !== named) {
        named = key;
        setLabels(now);
        setStep(words.step);
      }
      const box = labelsRef.current;
      if (!box) return;
      box.style.opacity = `${words.opacity}`;
      placeLabels(box, now, canvas.clientWidth, canvas.clientHeight);
    };

    const run = () => {
      let last = performance.now();
      let slow = 0;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const gap = now - last;
        last = now;
        // While Cesium rests, nobody else moves the player's clock.
        if (!at().globe && !held) usePlayer.getState().tick(gap);
        if (!held && (hand.x || hand.y)) {
          const left = 0.12 ** Math.min(0.1, gap / 1000);
          hand.x = Math.abs(hand.x) < 0.002 ? 0 : hand.x * left;
          hand.y = Math.abs(hand.y) < 0.002 ? 0 : hand.y * left;
        }
        const cover = at();
        if (!city || !cover.city) return;
        const { t, playing } = usePlayer.getState().clock;
        // Never a dead picture under running captions: a lost graphics context, an error or a
        // computer that needs seconds for a frame all end on the globe.
        if (city.lost()) return giveUp("the city's graphics context was lost");
        slow = playing && gap > 1000 && gap < 20_000 ? slow + 1 : gap > 1000 ? slow : 0;
        if (slow >= 3) return giveUp("this computer is too slow for the city");
        const seconds = (t - from) / 1000;
        const moment = `${t}|${hand.x}|${hand.y}|${canvas.clientWidth}x${canvas.clientHeight}`;
        // A paused picture doesn't change: don't heat the phone.
        if (moment === drawn) return;
        try {
          show(city, seconds, playing && !held, cover);
        } catch (err) {
          return giveUp("the city failed to draw", err);
        }
        drawn = moment;
        if (!cover.globe) publishGlobeFrame(canvas);
      };
      raf = requestAnimationFrame(loop);
    };

    const onLost = () => giveUp("the city's graphics context was lost");
    canvas.addEventListener("webglcontextlost", onLost);
    const grab = (e: PointerEvent) => {
      held = true;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const turn = (e: PointerEvent) => {
      if (!held) return;
      hand.x = Math.min(1.4, Math.max(-1.4, hand.x + e.movementX * 0.0035));
      hand.y = Math.min(0.6, Math.max(-0.5, hand.y + e.movementY * 0.003));
    };
    const drop = () => {
      held = false;
      canvas.style.cursor = "grab";
    };
    canvas.addEventListener("pointerdown", grab);
    canvas.addEventListener("pointermove", turn);
    canvas.addEventListener("pointerup", drop);
    canvas.addEventListener("pointercancel", drop);
    const resizer = new ResizeObserver(() => {
      city?.resize();
      drawn = "";
    });

    (async () => {
      const make =
        layer.kind === "city"
          ? cityMaker(layer, spanRef, from, length, still)
          : volcanoMaker(spanRef, from, length, still);
      const [create, res] = await Promise.all([make, fetch(layer.model)]);
      if (!res.ok) throw new Error(`${layer.model}: ${res.status}`);
      const model: unknown = await res.json();
      await document.fonts.ready;
      if (cancelled) return;
      const made = await create(canvas, model);
      if (cancelled) {
        made.destroy();
        return;
      }
      // One hidden frame now, so compiling shaders doesn't stop the film later.
      made.draw(0, { globe: false, city: true, veil: 1 }, false, hand);
      city = made;
      resizer.observe(canvas);
      const { t } = usePlayer.getState().clock;
      if (t > from && t < until) start = t;
      apply();
      unsubscribe = usePlayer.subscribe(apply);
      canvas.dataset.city = "ready";
      run();
    })().catch((err: unknown) => {
      if (cancelled) return;
      stop();
      if (tries === 0) setTries(1);
      else console.warn("Earthlog: the city can't be shown; the film stays on the globe.", err);
    });

    return () => {
      cancelled = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("pointerdown", grab);
      canvas.removeEventListener("pointermove", turn);
      canvas.removeEventListener("pointerup", drop);
      canvas.removeEventListener("pointercancel", drop);
      resizer.disconnect();
      stop();
      canvas.remove();
    };
  }, [layer, spanRef, globe, globeReady, onCover, tries]);

  const current = spanRef.lights?.[step];
  return (
    <>
      <div ref={hostRef} aria-hidden className="contents" />
      {shown && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-[6] h-64 bg-linear-to-b from-black/70 via-black/45 via-60% to-transparent transition-opacity duration-300 starting:opacity-0 md:h-52"
        />
      )}
      {shown && (
        <div ref={labelsRef} className="pointer-events-none absolute inset-0 z-20">
          {labels.map((l) => (
            <div
              key={`${step}-${l.text}`}
              // Placed at once: a paused film draws no further frame that would move it here.
              style={{
                transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`,
                maxWidth: l.room,
                visibility: l.seen ? "visible" : "hidden",
              }}
              className="absolute top-0 left-0 text-center text-[13px] leading-tight text-moon [text-shadow:0_1px_8px_rgb(0_0_0/0.95),0_0_2px_rgb(0_0_0/0.9)] md:text-base"
            >
              {l.big ? (
                <span className="font-serif text-4xl font-light tabular-nums md:text-6xl">
                  {l.text}
                </span>
              ) : (
                <>
                  <span className="block rounded-t bg-void/55 px-1 text-balance">{l.text}</span>
                  <span
                    className="block rounded-b bg-void/55 px-1 font-semibold tabular-nums"
                    style={{ color: l.color }}
                  >
                    {l.sub}
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {shown && current?.show === "number" && current.parts && (
        <ul className="pointer-events-none absolute inset-x-0 top-[53%] z-20 flex justify-center gap-x-3 px-4 text-[13px] text-moon [text-shadow:0_1px_8px_rgb(0_0_0/0.95)] md:top-[52%] md:text-lg">
          {current.parts.map((p) => (
            <li
              key={p.label}
              className="flex items-baseline gap-2 rounded-lg bg-void/60 px-2.5 py-1.5"
            >
              <span className="size-2.5 rounded-full" style={{ background: p.color }} />
              <span>
                {p.label}
                <span className="block font-semibold tabular-nums">
                  {Math.round((p.value / current.value) * 100)}% · {p.value.toLocaleString("en-GB")}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {shown && (
        <WorldNote
          counted={spanRef.fountains?.note ?? current?.note}
          {...(layer.kind === "city" ? CITY_NOTE : VOLCANO_NOTE)}
        />
      )}
    </>
  );
}

type Maker = Promise<(canvas: HTMLCanvasElement, model: unknown) => World | Promise<World>>;

async function cityMaker(
  layer: CityLayer,
  ref: LayerRef,
  from: number,
  length: number,
  still: boolean,
): Maker {
  const [{ createCity }, { CityModel }] = await Promise.all([
    import("@/world/city"),
    import("@/world/model"),
  ]);
  const lights = (ref.lights ?? []).map((l) => ({ ...l, at: (ms(l.t) - from) / 1000 }));
  const numbers = lights.filter((s) => s.show === "number");
  const plan: Plan = {
    length,
    leave: lights.find((s) => s.show === "streets")?.at ?? Math.min(5, length / 2),
    dark: numbers[1]?.at ?? 0,
    awake: numbers.at(-1)?.at ?? 5,
  };
  const { fontFamily } = getComputedStyle(document.body);
  return (canvas, model) =>
    createCity(canvas, { layer, model: CityModel.parse(model), lights, plan, still, fontFamily });
}

async function volcanoMaker(ref: LayerRef, from: number, length: number, still: boolean): Maker {
  const { fountains } = ref;
  if (!fountains) throw new Error("the layer has no fountains");
  const [{ createVolcano }, { FountainModel, toCues }] = await Promise.all([
    import("@/world/volcano"),
    import("@/world/fountains"),
  ]);
  const cues = toCues(fountains, from);
  return (canvas, model) =>
    createVolcano(canvas, { model: FountainModel.parse(model), fountains, cues, length, still });
}

/** Each word over its column, never under the title or on the caption, never two on one spot. */
function placeLabels(
  box: HTMLElement,
  words: readonly WorldLabel[],
  width: number,
  height: number,
) {
  const top = width < 768 ? 160 : 150;
  const taken: DOMRect[] = [];
  const order = words.map((l, i) => ({ l, el: box.children[i] }));
  order.sort((a, b) => a.l.metres - b.l.metres);
  for (const { l, el } of order) {
    if (!(el instanceof HTMLElement)) continue;
    el.style.maxWidth = `${l.room}px`;
    const { offsetWidth: w, offsetHeight: h } = el;
    // A tall column runs out of the picture: its name waits at the edge above it.
    const x = Math.min(width - w / 2 - 8, Math.max(w / 2 + 8, l.x));
    const y = Math.max(top + h, l.y);
    const spot = new DOMRect(x - w / 2, y - h, w, h);
    const free = taken.every(
      (r) =>
        spot.right < r.left || spot.left > r.right || spot.bottom < r.top || spot.top > r.bottom,
    );
    const on = l.seen && y < height * 0.66 && free;
    if (on) taken.push(spot);
    el.style.visibility = on ? "visible" : "hidden";
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }
}

const CITY_NOTE = {
  drawn: "Window lights and trees are drawn.",
  map: "©\u00a0OpenMapTiles ©\u00a0OpenStreetMap contributors",
};
const VOLCANO_NOTE = {
  drawn: "The lava on the ground and the smoke are drawn.",
  map: "Terrain: Mapzen, AWS",
};

/**
 * What a light stands for, what is real and what is drawn, and whose map it is: on screen for as
 * long as the city is. Wide screens: one line above the controls. Phones: what matters first
 * under the title, the rest in the black bar under the controls.
 */
function WorldNote({
  counted,
  drawn,
  map,
}: {
  counted: string | undefined;
  drawn: string;
  map: string;
}) {
  const text = "pointer-events-none absolute inset-x-0 z-20 px-4 text-[13px] leading-snug";
  const shadow = "[text-shadow:0_1px_8px_rgb(0_0_0/0.95)]";
  return (
    <>
      <p className={`${text} ${shadow} top-32 text-moon/90 sm:px-6 md:hidden`}>
        {counted} A model, not footage.
      </p>
      <p className={`${text} ${shadow} bottom-7 text-center text-balance text-moon/75 md:hidden`}>
        {drawn} {map}
      </p>
      <p
        className={`${text} ${shadow} bottom-[calc(9vh+5.1rem)] hidden text-center text-moon/90 md:block`}
      >
        {counted} Model from map data, not footage. {drawn} {map}
      </p>
    </>
  );
}
