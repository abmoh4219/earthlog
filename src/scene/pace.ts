// Reading pace: how long a caption needs, and the plan that gives every caption that long.
// The film's files are never rewritten. When a film is loaded, planPace() works out where it
// must run slower and the player clock follows the plan, so the camera, the layers and the
// panels slow down together (they all read the same clock). Time is only ever stretched.
import type { PaceMark, Scene } from "./schema.ts";
import { ms } from "./schema.ts";

export const READING_PACES = ["slow", "normal", "fast"] as const;
export type ReadingPace = (typeof READING_PACES)[number];

/** Words a second. "fast" can still not outrun the film's own timing: see planPace. */
const WORDS_PER_SECOND: Record<ReadingPace, number> = { slow: 1.5, normal: 2, fast: 2.8 };
/** Time to look at the picture (and let the caption fade in) before reading starts. */
const LOOK_SECONDS = 1.2;
const MIN_SECONDS = 4;
/** A second sentence or a quotation makes the eye stop. */
const PAUSE_SECONDS = 0.5;
/** Film time over which the speed eases from one caption's pace to the next. */
const EASE_MS = 500;
const EASE_STEP_MS = 25;
/** Scene seconds per wall second where the director planned nothing. */
export const UNPACED_SPEED = 60;

const TITLES = /\b(?:Mr|Mrs|Ms|Dr|St|Gen|Sen|Gov|Rep|Lt|Col|Sgt|No|vs)\./g;
// A lowercase letter, digit or closing mark before the stop, so "U.S. President" is no break.
const SENTENCE_BREAK = /[a-z0-9%)”"’][.!?][”"’)]?\s+(?=[“"‘(]?[A-Z0-9])/g;
const QUOTATION = /“[^”]+”|"[^"]+"|(?:^|[\s(])‘[^’]+’/;

/** A caption's length in plain words: figures and long words count for more than one. */
export function readingWords(text: string): number {
  let words = 0;
  for (const token of text.split(/[\s/–—-]+/)) {
    const digits = token.match(/\d/g)?.length ?? 0;
    const letters = token.match(/\p{L}/gu)?.length ?? 0;
    // "1,357,939" is said as three groups: one, three hundred…, nine hundred…
    if (digits > 0) words += Math.ceil(digits / 3);
    else if (letters >= 13) words += 2;
    else if (letters >= 9) words += 1.5;
    else if (letters > 0) words += 1;
  }
  return words;
}

/** Seconds a caption has to stay on screen for a reader at this pace. */
export function captionSeconds(text: string, pace: ReadingPace = "normal"): number {
  const breaks = text.replace(TITLES, "").match(SENTENCE_BREAK)?.length ?? 0;
  const pauses = breaks + (QUOTATION.test(text) ? 1 : 0);
  const seconds =
    LOOK_SECONDS + readingWords(text) / WORDS_PER_SECOND[pace] + pauses * PAUSE_SECONDS;
  return Math.max(MIN_SECONDS, seconds);
}

/** The director's speed at scene time t: the last pace mark at or before t. */
export function pacedSpeed(t: number, pacing: readonly PaceMark[], fallback: number): number {
  let speed = fallback;
  for (const mark of pacing) {
    if (ms(mark.t) <= t) speed = mark.speed;
    else break;
  }
  return speed;
}

/**
 * Scene time against the viewer's time, both in ms and both rising: straight lines between
 * the knots. It answers in both directions, so playing, the shown length, the timeline and
 * the exported clip all come from the same numbers.
 */
export interface PacePlan {
  scene: readonly number[];
  /** Milliseconds since the film's start, as the viewer lives them. */
  wall: readonly number[];
}

/** The segment (index of its first knot) that holds x. */
function segmentOf(knots: readonly number[], x: number): number {
  let lo = 0;
  let hi = knots.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((knots[mid] ?? 0) <= x) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}

function lookUp(from: readonly number[], to: readonly number[], x: number): number {
  const i = segmentOf(from, x);
  const [a = 0, b = a] = [from[i], from[i + 1]];
  const [c = 0, d = c] = [to[i], to[i + 1]];
  if (x <= a || b <= a) return c;
  return x >= b ? d : c + ((x - a) / (b - a)) * (d - c);
}

/** Viewer's ms since the start at which scene time t is on screen. */
export function wallAt(plan: PacePlan, t: number): number {
  return lookUp(plan.scene, plan.wall, t);
}

/** The scene time on screen after `wall` ms of watching. */
export function sceneAt(plan: PacePlan, wall: number): number {
  return lookUp(plan.wall, plan.scene, wall);
}

/** The film's true length at this pace, in ms. */
export function planLength(plan: PacePlan): number {
  return plan.wall.at(-1) ?? 0;
}

/** Scene seconds per wall second at scene time t. */
export function speedAt(plan: PacePlan, t: number): number {
  const i = segmentOf(plan.scene, t);
  const wall = (plan.wall[i + 1] ?? 0) - (plan.wall[i] ?? 0);
  return wall > 0 ? ((plan.scene[i + 1] ?? 0) - (plan.scene[i] ?? 0)) / wall : 0;
}

export type PacedScene = Pick<Scene, "window" | "pacing" | "beats">;

/** The film at its own timing: the director's pace marks and nothing else. */
export function filmPlan(scene: PacedScene): PacePlan {
  const start = ms(scene.window.start);
  const end = ms(scene.window.end);
  const inside = scene.pacing.map((m) => ms(m.t)).filter((t) => t > start && t < end);
  const knots = [start, ...inside, end];
  const wall = [0];
  for (let i = 1; i < knots.length; i++) {
    const from = knots[i - 1] ?? start;
    const speed = pacedSpeed(from, scene.pacing, UNPACED_SPEED);
    wall.push((wall[i - 1] ?? 0) + ((knots[i] ?? end) - from) / speed);
  }
  return { scene: knots, wall };
}

const smooth = (u: number) => u * u * (3 - 2 * u);

/**
 * The film with room to read. A caption that is on screen too briefly is slowed evenly over
 * its whole length; the easing into and out of it lies in the neighbours, which only get
 * longer by it. A caption with enough time keeps the film's own speed, so nothing speeds up.
 */
export function planPace(scene: PacedScene, pace: ReadingPace): PacePlan {
  const film = filmPlan(scene);
  const length = planLength(film);
  const times = scene.beats.map((b) => wallAt(film, ms(b.t)));
  const slow = scene.beats.flatMap((beat, i) => {
    const from = times[i] ?? 0;
    const to = times[i + 1] ?? length;
    const rate = (to - from) / (captionSeconds(beat.text, pace) * 1000);
    // Two beats at one moment: the first is never on screen, so there is nothing to slow.
    return to > from && rate < 1 ? [{ from, to, rate }] : [];
  });
  if (slow.length === 0) return film;

  const knots = new Set<number>(film.wall);
  for (const { from, to } of slow) {
    for (let d = 0; d <= EASE_MS; d += EASE_STEP_MS) {
      knots.add(Math.max(0, from - d));
      knots.add(Math.min(length, to + d));
    }
  }
  const at = [...knots].sort((a, b) => a - b);

  /** Share of the film's own speed: the slowest caption near this moment decides. */
  const rateAt = (w: number) => {
    let rate = 1;
    for (const s of slow) {
      const away = Math.max(s.from - w, w - s.to, 0);
      if (away < EASE_MS) rate = Math.min(rate, s.rate + (1 - s.rate) * smooth(away / EASE_MS));
    }
    return rate;
  };
  const wall = [0];
  for (let i = 1; i < at.length; i++) {
    const [a = 0, b = 0] = [at[i - 1], at[i]];
    wall.push((wall[i - 1] ?? 0) + (b - a) / rateAt((a + b) / 2));
  }
  return { scene: at.map((w) => sceneAt(film, w)), wall };
}
