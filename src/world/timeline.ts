// What the city shows at each moment: pure functions of the player clock, no three.js here.
// Pause, seek, replay and slow motion work because nothing below remembers anything.
import { clamp, smoothstep } from "./model.ts";

/** Film seconds the veil needs to close over the globe, and to open onto the city. */
export const VEIL_IN = 0.3;
export const VEIL_OUT = 0.35;

export interface Cover {
  /** Is anything of the globe still visible? If not, Cesium can rest. */
  globe: boolean;
  /** Is the city (or its cloud) on screen? */
  city: boolean;
  /** Thickness of the cloud, 0..1. */
  veil: number;
}

/**
 * Who is on screen at time `t` (all in ms). The cloud thickens over the globe, and when nothing
 * can be seen through it, the picture behind it changes; the same at the end, the other way round.
 * `still` (reduced motion) skips the cloud.
 */
export function coverAt(t: number, from: number, until: number, still = false): Cover {
  if (t < from || t >= until) return { globe: true, city: false, veil: 0 };
  if (still) return { globe: false, city: true, veil: 0 };
  const a = (t - from) / 1000;
  const b = (until - t) / 1000;
  if (a < VEIL_IN) return { globe: true, city: true, veil: smoothstep(0, VEIL_IN, a) };
  if (b < VEIL_IN) return { globe: true, city: true, veil: smoothstep(0, VEIL_IN, b) };
  const open = Math.min(a - VEIL_IN, b - VEIL_IN) / VEIL_OUT;
  return { globe: false, city: true, veil: 1 - smoothstep(0, 1, open) };
}

/** The moments of one city layer, in seconds from its start. */
export interface Plan {
  length: number;
  /** When the lights leave for the streets and the camera follows them. */
  leave: number;
  /** The city wakes up between these two. */
  dark: number;
  awake: number;
}

/** The set itself: light and movement of everything but the camera (direction.ts). */
export interface Shot {
  /** Drives water, twinkle and stars. */
  time: number;
  /** 0 at dusk, 1 at night. */
  night: number;
  /** Share of the windows that are on. */
  windows: number;
  /** How far the lights have driven along their streets: 1 is the first bend, 2 the end. */
  flow: number;
  /** 0..1: the lights on the streets go out, because nobody counted where the trips ended. */
  gone: number;
}

export function shotAt(seconds: number, plan: Plan, still = false): Shot {
  const s = clamp(seconds, 0, plan.length);
  // Reduced motion: one still view of the whole skyline; only the lights' picture changes.
  if (still) return { time: 0, night: 1, windows: 1, flow: 0, gone: 0 };
  const flight = clamp((s - plan.leave) / Math.max(1, plan.length - plan.leave), 0, 1);
  return {
    time: s,
    night: 0.3 + 0.7 * smoothstep(0, plan.awake, s),
    windows: 0.04 + 0.96 * smoothstep(plan.dark, plan.awake, s),
    flow: 2.2 * flight,
    gone: clamp((flight - 0.3) / 0.62, 0, 1),
  };
}

/** Seconds for one picture to become the next. */
const TAKES = { number: 2.2, columns: 2.2, streets: 4.6 } as const;

// ── The counted lights ────────────────────────────────────────────────────────

/** How much later the last light sets off than the first, as a share of the whole move. */
export const SPREAD = 0.25;
export const MOVE = 0.45;
/**
 * How far one light is on its way, 0..1; `order` 0..1 says when it sets off. The same sum runs
 * on the graphics card (shaders.ts); this copy exists for the tests.
 */
export function lightProgress(u: number, order: number): number {
  const g = clamp((u - order * SPREAD) / MOVE, 0, 1);
  return g * g * (3 - 2 * g);
}

export interface Move {
  /** Steps by index; -1 is the empty sky before the first. */
  from: number;
  to: number;
  /** 0..1 through the move; 1 is settled. */
  u: number;
}

/** Which picture the lights are leaving, and which they are forming. Times in seconds. */
export function moveAt(
  seconds: number,
  steps: readonly { at: number; show: keyof typeof TAKES }[],
  plan: Plan,
  still = false,
): Move {
  const to = steps.findLastIndex((s) => s.at <= seconds);
  const step = steps[to];
  if (!step) return { from: -1, to: -1, u: 1 };
  const next = steps[to + 1]?.at ?? plan.length;
  const wish = TAKES[step.show];
  const takes = Math.min(wish, next - step.at);
  return { from: to - 1, to, u: still ? 1 : clamp((seconds - step.at) / takes, 0, 1) };
}

/** Direction [east, south] in which the sun sets, for a latitude and a day. */
export function sunsetDirection(lat: number, date: string): [number, number] {
  const rad = Math.PI / 180;
  const day =
    (Date.parse(`${date}T12:00:00Z`) - Date.UTC(new Date(date).getUTCFullYear(), 0, 1)) / 864e5;
  // Solar declination to about half a degree (Cooper 1969); plenty for a painted sky.
  const dec = 23.45 * rad * Math.sin((2 * Math.PI * (284 + day)) / 365);
  // North = 1. Near the poles in winter or summer there is no sunset: due north or south.
  const north = clamp(Math.sin(dec) / Math.cos(lat * rad), -1, 1);
  return [-Math.sqrt(1 - north * north), -north];
}
