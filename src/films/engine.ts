// Runs a film: one clock (src/scene/clock.ts), the picture drawn from it, and the words and
// labels that follow it. React owns what the elements are; this only moves and fades them, so
// nothing re-renders sixty times a second.
import {
  advance,
  type ClockState,
  initialClock,
  pause,
  play,
  seek,
  type TimeWindow,
} from "@/scene/clock";
import { type PacePlan, planLength, type ReadingPace, readingWords, wallAt } from "@/scene/pace";
import { type Box, placeLabel } from "./labels";
import { clamp, must, smooth } from "./math";
import { filmPacePlan, restingTime, sceneAtTime } from "./timing";
import type { Hand, Picture, TimedScene } from "./types";

export interface FilmElements {
  canvas: HTMLCanvasElement;
  /** One child per tag of the picture, in the same order. */
  labels: HTMLElement;
  chapter: HTMLElement;
  count: HTMLElement;
  /** Everything at the foot of the picture: caption, key, small print. */
  foot: HTMLElement;
  main: HTMLElement;
  detail: HTMLElement;
  bar: HTMLElement;
}

export interface FilmEvents {
  onScene(index: number): void;
  onPlaying(playing: boolean): void;
  onPick(code: string): void;
}

const FADE_MS = 240;
const MIN_DPR = 0.75;

export type FilmEngine = ReturnType<typeof startEngine>;

export function startEngine(
  el: FilmElements,
  picture: Picture,
  scenes: readonly TimedScene[],
  start: { pace: ReadingPace; still: boolean; scene: number },
  events: FilmEvents,
) {
  const { canvas } = el;
  const last = must(scenes.at(-1));
  const film: TimeWindow = { start: 0, end: (last.t + last.d + 1) * 1000 };
  let plan: PacePlan = filmPacePlan(scenes, start.pace);
  let clock: ClockState = initialClock(film);
  let shown = -1;
  let drawn = "";
  let fadeUntil = 0;
  let raf = 0;
  let before = performance.now();
  const hand: Hand = { x: 0, y: 0, zoom: 1 };
  let held = false;
  let moved = 0;
  const speed = { frames: 0, since: before };
  const size = { w: 1, h: 1, dpr: Math.min(window.devicePixelRatio, 1.5) };

  const resize = () => {
    size.w = Math.max(1, canvas.clientWidth);
    size.h = Math.max(1, canvas.clientHeight);
    picture.resize(size.w, size.h, size.dpr);
    drawn = "";
  };

  const setPlaying = (on: boolean) => {
    if (clock.playing === on) return;
    clock = on ? play(clock, film) : pause(clock);
    events.onPlaying(on);
  };

  const showWords = (index: number, t: number) => {
    const s = must(scenes[index]);
    // Paused: someone is reading or looking, so everything is there at once.
    if (!clock.playing) {
      el.main.style.opacity = el.detail.style.opacity = "1";
      return;
    }
    const wall = wallAt(plan, t * 1000);
    const since = (wall - wallAt(plan, s.t * 1000)) / 1000;
    const left = (wallAt(plan, (s.t + s.d) * 1000) - wall) / 1000;
    const out = s === last ? 1 : clamp(left * 3.5, 0, 1);
    // A key waits for the map it explains; a detail for the line before it to be read.
    const [first, second] = s.key
      ? [3, 3]
      : [0.05, Math.min(2.6, 0.7 + readingWords(s.main) * 0.3)];
    el.main.style.opacity = String(out * smooth(first, first + 0.55, since));
    el.detail.style.opacity = String(out * smooth(second, second + 0.6, since));
  };

  const box = (e: HTMLElement): Box => {
    const r = e.getBoundingClientRect();
    const o = canvas.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
  };

  const showLabels = (t: number) => {
    const foot = box(el.foot);
    // The words at the top reach up to the edge, so no label is squeezed in above them.
    const top = [el.chapter, el.count]
      .filter((e) => e.style.opacity !== "0")
      .map(box)
      .map((b) => ({ ...b, y: 0, h: b.y + b.h }));
    const taken = [...top, foot].filter((b) => b.w > 0 && b.h > 0);
    const wide = size.w > size.h;
    const floor = wide ? size.h * 0.66 : Math.min(size.h * 0.66, foot.y - 8);
    picture.tags.forEach((tag, i) => {
      const e = el.labels.children[i];
      if (!(e instanceof HTMLElement)) return;
      const o = smooth(tag.from, tag.from + 0.4, t) * (1 - smooth(tag.to - 0.3, tag.to, t));
      e.style.opacity = String(o);
      e.style.visibility = o > 0 ? "visible" : "hidden";
      if (o <= 0) return;
      if (typeof tag.value === "function" && e.firstElementChild)
        e.firstElementChild.textContent = tag.value(t);
      const point = picture.project(typeof tag.at === "function" ? tag.at(t) : tag.at);
      const at = placeLabel(
        point,
        { w: e.offsetWidth, h: e.offsetHeight },
        { w: size.w, floor },
        taken,
      );
      taken.push(at);
      e.style.transform = `translate(${at.x}px, ${at.y}px)`;
    });
  };

  const showCount = (t: number) => {
    const c = picture.count?.(t);
    el.count.style.opacity = String(c?.opacity ?? 0);
    const [value, text] = el.count.children;
    if (!c || !value || !text) return;
    if (value.textContent !== c.value) value.textContent = c.value;
    if (text.textContent !== c.text) text.textContent = c.text;
  };

  /** Fewer pixels before fewer frames. */
  const watchSpeed = (now: number) => {
    speed.frames++;
    if (now - speed.since < 1500) return;
    const fps = (speed.frames * 1000) / (now - speed.since);
    if (fps < 45 && size.dpr > MIN_DPR) {
      size.dpr = Math.max(MIN_DPR, size.dpr * 0.88);
      resize();
    }
    speed.frames = 0;
    speed.since = now;
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(100, now - before);
    before = now;
    if (clock.playing && !held) {
      clock = advance(clock, dt, film, plan);
      if (!clock.playing) events.onPlaying(false);
      // The picture swings back to the film's own view when it is let go.
      const keep = 0.25 ** (dt / 1000);
      hand.x *= keep;
      hand.y *= keep;
      hand.zoom = 1 + (hand.zoom - 1) * keep;
    }
    const t = clock.t / 1000;
    const index = sceneAtTime(scenes, t);
    if (index !== shown) {
      if (start.still && shown >= 0) fadeUntil = now + FADE_MS;
      shown = index;
      events.onScene(index);
    }
    showWords(index, t);
    el.bar.style.transform = `scaleX(${wallAt(plan, clock.t) / planLength(plan)})`;

    // Reduced motion: every scene is one finished picture, and they change by a short fade.
    const at = start.still ? restingTime(must(scenes[index])) : t;
    if (start.still) {
      const hiding = now < fadeUntil;
      canvas.style.opacity = el.labels.style.opacity = hiding ? "0" : "1";
      if (hiding) return;
    }
    const key = `${at}|${hand.x}|${hand.y}|${hand.zoom}|${size.dpr}|${el.foot.offsetHeight}`;
    if (key === drawn) {
      speed.frames = 0;
      speed.since = now;
      return;
    }
    picture.draw(at, hand);
    showCount(at);
    showLabels(at);
    drawn = key;
    watchSpeed(now);
  };

  const onDown = (e: PointerEvent) => {
    held = true;
    moved = 0;
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!held) return;
    moved += Math.abs(e.movementX) + Math.abs(e.movementY);
    hand.x -= e.movementX * 0.005;
    hand.y = clamp(hand.y + e.movementY * 0.004, -0.6, 0.9);
  };
  const onUp = (e: PointerEvent) => {
    held = false;
    if (moved >= 6) return;
    const r = canvas.getBoundingClientRect();
    const code = picture.pick?.(e.clientX - r.left, e.clientY - r.top);
    if (code) events.onPick(code);
    else setPlaying(!clock.playing);
  };
  const onCancel = () => {
    held = false;
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    hand.zoom = clamp(hand.zoom * (1 + e.deltaY * 0.0008), 0.45, 1.7);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  const resizer = new ResizeObserver(resize);
  resizer.observe(canvas);
  resize();

  const goTo = (index: number) => {
    const s = must(scenes[clamp(index, 0, scenes.length - 1)]);
    // Paused, a scene is shown finished, not at its empty first moment.
    clock = seek(clock, (clock.playing ? s.t : restingTime(s)) * 1000, film);
  };
  if (start.scene > 0) goTo(start.scene);
  raf = requestAnimationFrame(frame);

  return {
    play: () => setPlaying(true),
    pause: () => setPlaying(false),
    toggle: () => setPlaying(!clock.playing),
    /** One scene on or back; back first returns to the start of a scene already running. */
    step(by: 1 | -1) {
      const t = clock.t / 1000;
      const i = sceneAtTime(scenes, t);
      const again = by < 0 && clock.playing && t - must(scenes[i]).t > 2;
      goTo(again ? i : i + by);
    },
    setPace(pace: ReadingPace) {
      plan = filmPacePlan(scenes, pace);
    },
    stop() {
      cancelAnimationFrame(raf);
      resizer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("wheel", onWheel);
      picture.dispose();
    },
  };
}
