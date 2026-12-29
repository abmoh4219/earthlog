"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { publishGlobeFrame } from "@/globe/frames";
import { usePlayer } from "@/player/store";
import { type CityLayer, type LayerRef, ms } from "@/scene/schema";
import type { City, CityLabel } from "@/world/city";
import { coverAt, moveAt, type Plan, shotAt } from "@/world/timeline";

/**
 * The city flight over the globe (ADR-0032). three.js and the model are fetched only when a
 * film has a city, and only after the globe is up. If anything fails, the film stays on the
 * globe: its captions and sources don't depend on this.
 */
export default function CityView({
  layer,
  spanRef,
  globe,
  onCover,
}: {
  layer: CityLayer;
  spanRef: LayerRef;
  /** The globe's container, hidden while the city covers it completely. */
  globe: RefObject<HTMLDivElement | null>;
  onCover: (covered: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const globeReady = usePlayer((s) => s.globeReady);
  const [shown, setShown] = useState(false);
  const [labels, setLabels] = useState<CityLabel[]>([]);
  const [step, setStep] = useState(-1);
  const labelsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const globeEl = globe.current;
    if (!canvas || !globeEl || !globeReady || !spanRef.from || !spanRef.until) return;
    const from = ms(spanRef.from);
    const until = ms(spanRef.until);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lights = spanRef.lights ?? [];
    const steps = lights.map((l) => ({ at: (ms(l.t) - from) / 1000, show: l.show }));
    const length = (until - from) / 1000;
    const numbers = steps.filter((s) => s.show === "number");
    const plan: Plan = {
      length,
      leave: steps.find((s) => s.show === "streets")?.at ?? Math.min(5, length / 2),
      dark: numbers[1]?.at ?? 0,
      awake: numbers.at(-1)?.at ?? 5,
    };
    let cancelled = false;
    let city: City | undefined;
    let raf = 0;
    /** What the canvas shows now; empty means it must be drawn again. */
    let drawn = "";
    let unsubscribe = () => {};
    // If the city is ready only after its span began, its cloud comes then, not in mid-air.
    let start = from;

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

    const run = () => {
      let last = performance.now();
      let named = "";
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        // While Cesium rests, nobody else moves the player's clock.
        if (!at().globe) usePlayer.getState().tick(now - last);
        last = now;
        const cover = at();
        if (!city || !cover.city) return;
        const { t, playing } = usePlayer.getState().clock;
        const seconds = (t - from) / 1000;
        const move = moveAt(seconds, steps, plan, still);
        const moment = `${still ? move.to : t}|${canvas.clientWidth}x${canvas.clientHeight}`;
        // A paused picture doesn't change: don't heat the phone.
        if (moment !== drawn) {
          city.draw(shotAt(seconds, plan, still), move, cover, playing);
          drawn = moment;
          const words = cover.globe ? [] : city.labels(move.to);
          // React writes the words when the picture changes; every frame only moves them.
          const key = `${words.length ? move.to : -1}|${canvas.clientWidth > canvas.clientHeight}`;
          if (key !== named) {
            named = key;
            setLabels(words);
            setStep(move.to);
          }
          const box = labelsRef.current;
          words.forEach((l, i) => {
            const el = box?.children[i];
            if (!(el instanceof HTMLElement)) return;
            el.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`;
            el.style.maxWidth = `${l.room}px`;
          });
          if (box) box.style.opacity = `${Math.min(1, Math.max(0, move.u * 4 - 1.4))}`;
          if (!cover.globe) publishGlobeFrame(canvas);
        }
      };
      raf = requestAnimationFrame(loop);
    };

    const onLost = () => {
      console.warn("Earthlog: the city's graphics context was lost; the film stays on the globe.");
      stop();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    const resizer = new ResizeObserver(() => {
      city?.resize();
      drawn = "";
    });

    (async () => {
      const [{ createCity }, { CityModel }, res] = await Promise.all([
        import("@/world/city"),
        import("@/world/model"),
        fetch(layer.model),
      ]);
      if (!res.ok) throw new Error(`${layer.model}: ${res.status}`);
      const model = CityModel.parse(await res.json());
      await document.fonts.ready;
      if (cancelled) return;
      const made = await createCity(canvas, {
        layer,
        model,
        lights,
        fontFamily: getComputedStyle(document.body).fontFamily,
      });
      if (cancelled) {
        made.destroy();
        return;
      }
      // One hidden frame now, so compiling shaders doesn't stop the film later.
      made.draw(
        shotAt(0, plan, still),
        moveAt(0, steps, plan),
        { globe: false, city: true, veil: 1 },
        false,
      );
      city = made;
      resizer.observe(canvas);
      const { t } = usePlayer.getState().clock;
      if (t > from && t < until) start = t;
      apply();
      unsubscribe = usePlayer.subscribe(apply);
      canvas.dataset.city = "ready";
      run();
    })().catch((err: unknown) => {
      console.warn("Earthlog: the city can't be shown; the film stays on the globe.", err);
      if (!cancelled) stop();
    });

    return () => {
      cancelled = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      resizer.disconnect();
      stop();
    };
  }, [layer, spanRef, globe, globeReady, onCover]);

  const current = spanRef.lights?.[step];
  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden
        // Above the player's general dark edges (made for a bright globe), so the harbour's
        // mirror stays visible; below the captions' own shade, which is enough by itself.
        className="pointer-events-none invisible absolute inset-0 z-[6] size-full"
      />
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
              }}
              className="absolute top-0 left-0 text-center text-[13px] leading-tight text-moon [text-shadow:0_1px_8px_rgb(0_0_0/0.95),0_0_2px_rgb(0_0_0/0.9)] md:text-base"
            >
              {l.value === undefined ? (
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
                    {l.value.toLocaleString("en-GB")}
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {shown && current?.show === "number" && current.parts && (
        <ul className="pointer-events-none absolute inset-x-0 top-[47%] z-20 flex justify-center gap-x-3 px-4 text-[13px] text-moon [text-shadow:0_1px_8px_rgb(0_0_0/0.95)] md:top-[52%] md:text-lg">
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
      {shown && <CityNote counted={current?.note} />}
    </>
  );
}

/**
 * What a light stands for, what is real and what is drawn, and whose map it is: on screen for as
 * long as the city is. Wide screens: one line above the controls. Phones: what matters first
 * under the title, the rest in the black bar under the controls.
 */
function CityNote({ counted }: { counted: string | undefined }) {
  const text = "pointer-events-none absolute inset-x-0 z-20 px-4 text-[13px] leading-snug";
  const shadow = "[text-shadow:0_1px_8px_rgb(0_0_0/0.95)]";
  const drawn = "Window lights and trees are drawn.";
  const map = "©\u00a0OpenMapTiles ©\u00a0OpenStreetMap contributors";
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
