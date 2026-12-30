// The director: where the camera is at every moment of a city film. Each picture of lights gets a
// shot of its own with a reason, and one smooth line runs through all of them, so the camera
// never stands still and never cuts. Works for any list of steps, not only Hong Kong's.
// Pure maths: distances in metres, times in seconds from the layer's start.
import { CatmullRomCurve3, Vector3 } from "three";
import type { CityLayer, LightStep } from "../scene/schema.ts";
import { layoutColumns } from "./lights.ts";
import { clamp, smoothstep } from "./model.ts";
import type { Plan } from "./timeline.ts";

/** What this screen can show. */
export interface Frame {
  /** Vertical view, degrees. */
  fov: number;
  /** Width of the picture for each metre of distance. */
  across: number;
  narrow: boolean;
}

export function frameFor(aspect: number): Frame {
  const narrow = aspect < 1;
  const fov = narrow ? 60 : 44;
  return { fov, narrow, across: 2 * Math.tan((fov * Math.PI) / 360) * aspect };
}

/** Where the lights stand on this screen. */
export interface Stage {
  /** Width of the widest number, metres. */
  width: number;
  /** Distance from which that number fills the picture from the front. */
  near: number;
  /** Height of the middle of the number in each step, metres. */
  lift: (step: number) => number;
  /** Height of the tallest column of a step, metres. */
  tallest: (step: number) => number;
}

/** Share of the picture's width a number may take. */
const FILL = 0.84;
/** Metres above the water in the quiet view for people who asked for less motion. */
const STILL_EYE = 58;

export function stageFor(steps: readonly LightStep[], frame: Frame, still = false): Stage {
  const width = Math.min(600, frame.across * 610 * FILL);
  const top = frame.narrow ? 190 : 176;
  // The first number floats just over the water, near its own reflection; each one after it
  // hangs higher.
  const low = 16 + width * 0.12;
  const last = Math.max(
    1,
    steps.findLastIndex((s) => s.show === "number" && !s.parts),
  );
  return {
    width,
    near: width / (frame.across * FILL),
    lift: (i) => (still ? top : low + (top - low) * smoothstep(0, last, i)),
    tallest: (i) => {
      const step = steps[i];
      if (still) return 190;
      return step?.show === "columns" && !step.counted ? 400 : 150;
    },
  };
}

/** A place in the set: metres to the right, up, and away from us, from the middle of the row. */
type Place = [right: number, up: number, away: number];
interface Key {
  at: number;
  eye: Place;
  look: Place;
}

/** Around the number: `turn` degrees to its right, at `distance`. */
const around = (turn: number, distance: number, up: number): Place => {
  const a = (turn * Math.PI) / 180;
  return [Math.sin(a) * distance, up, -Math.cos(a) * distance];
};

/** The point of the row to look at from `eye` so that its two ends sit equally far from the edges. */
function middle(eye: Place, width: number, up: number): Place {
  const angle = (x: number) => Math.atan2(x - eye[0], -eye[2]);
  const mean = (angle(-width / 2) + angle(width / 2)) / 2;
  return [eye[0] + Math.tan(mean) * -eye[2], up, 0];
}

/** The shots, as places the camera passes. `next` of the last step is where the flight begins. */
export function shotKeys(
  steps: readonly (LightStep & { at: number })[],
  plan: Plan,
  frame: Frame,
  stage: Stage,
): Key[] {
  const { width: w, near } = stage;
  const keys: Key[] = [{ at: 0, eye: [w * 0.2, 560, -near - 620], look: [0, 40, 120] }];
  const isYear = (s: LightStep | undefined) => s?.show === "number" && !s.parts;
  const firstYear = steps.findIndex(isYear);
  const lastYear = steps.findLastIndex(isYear);
  steps.forEach((step, i) => {
    const end = steps[i + 1]?.at ?? plan.length;
    const long = end - step.at;
    const when = (u: number) => step.at + long * u;
    const up = stage.lift(i);
    if (step.show === "number") {
      const wide = (eye: Place, aim: number): Key["look"] => middle(eye, w, aim);
      if (i === firstYear && i !== lastYear) {
        // Low over dark water, so close that one can count the lights.
        const digits = w * 0.42;
        const start = Math.min(Math.max(when(0.15), 2.6), when(0.4));
        for (const [at, x, high, back] of [
          [start, 0.34, 15, 0.76],
          [when(0.52), 0.09, 19, 0.54],
          [when(0.95), -0.13, 30, 0.44],
        ] as const) {
          const eye: Place = [w * x * (frame.narrow ? 1.8 : 1), high, -near * back];
          keys.push({ at, eye, look: middle(eye, digits, up + 14) });
        }
      } else if (i < lastYear) {
        // The years: a slow arc past the skyline while it wakes up.
        const u = (i - firstYear) / Math.max(1, lastYear - firstYear);
        const eye = around(-8 - 32 * u, near * (0.88 + 0.42 * u), 30 + 66 * u);
        keys.push({ at: when(0.55), eye, look: wide(eye, up - 6) });
      } else if (!step.parts) {
        // The largest: back until it fills the sky, then past its side, where it falls apart
        // into points.
        const front = around(-3, near * 1.04, 112);
        const beside = around(32, near * (frame.narrow ? 0.82 : 0.95), up * 1.05);
        const past = around(frame.narrow ? 48 : 54, near * (frame.narrow ? 0.74 : 0.92), up * 0.86);
        keys.push(
          { at: when(0.3), eye: front, look: wide(front, up - 26) },
          { at: when(0.66), eye: beside, look: wide(beside, up - 12) },
          { at: when(0.98), eye: past, look: wide(past, up - 14) },
        );
      } else {
        // Who they are: from below, the colours against the sky.
        // Still turning as it sinks, so the way back has no dead point.
        const sink = around(frame.narrow ? 45 : 50, near * (frame.narrow ? 0.66 : 0.82), up * 0.5);
        const a = around(26, near * 1.02, 17);
        const b = around(-8, near * 0.98, 14);
        keys.push(
          { at: when(0.13), eye: sink, look: wide(sink, up * 0.82) },
          { at: when(0.48), eye: a, look: wide(a, up * 0.74) },
          { at: when(0.95), eye: b, look: wide(b, up * 0.74) },
        );
      }
    } else if (step.show === "columns") {
      const list = layoutColumns(step, 1, w * ROW, frame.narrow, stage.tallest(i));
      const first = list[0];
      const second = list[1] ?? first;
      const last = list.at(-1);
      if (!first || !second || !last) return;
      if (step.counted) {
        // Along the row, passing each one as it is named; then all of them together.
        const close = frame.narrow ? 235 : 270;
        const pass = (x: number, up: number, back: number): Pick<Key, "eye" | "look"> => ({
          eye: [x - 34, up, -close * back],
          look: [x + 12, 74, 0],
        });
        keys.push(
          { at: when(0.17), ...pass(first.x, 60, 1.2) },
          { at: when(0.36), ...pass(first.x * 0.75 + second.x * 0.25, 72, 1) },
          { at: when(0.52), ...pass(second.x, 82, 1) },
          { at: when(0.74), ...pass(last.x * 0.66, 92, 1.12) },
          { at: when(0.97), eye: [w * 0.12, 104, -near * 1.12], look: [0, 78, 0] },
        );
      } else {
        // Up beside the tallest, until the other lies small below: the surprise of the film.
        const tall = list.reduce((a, b) => (b.height > a.height ? b : a));
        const small = list.reduce((a, b) => (b.height < a.height ? b : a));
        const side = Math.sign(tall.x - small.x) || 1;
        keys.push(
          {
            at: when(0.2),
            eye: [small.x - side * 26, 34, -near * 0.62],
            look: [small.x + side * 40, small.height * 0.62, 0],
          },
          {
            at: when(0.52),
            eye: [side * w * 0.1, small.height * 1.25, -near * 0.52],
            look: [tall.x * 0.45, small.height * 1.2, 0],
          },
          {
            at: when(0.9),
            eye: [tall.x + side * 60, tall.height * 1.02, -near * 0.9],
            look: [tall.x * 0.2, tall.height * (frame.narrow ? 0.53 : 0.59), 0],
          },
        );
      }
    }
  });
  return keys.sort((a, b) => a.at - b.at);
}

/** Columns may stand a little wider than the number, for their names. */
export const ROW = 1.12;

/**
 * A smooth line through values at uneven times (cubic Hermite, slopes from the neighbours). It
 * eases in at the first and runs on past the last, so what follows can take over in motion.
 */
export function through(at: readonly number[], value: readonly number[], t: number): number {
  const n = at.length;
  const time = (i: number) => at[i] ?? 0;
  const is = (i: number) => value[i] ?? 0;
  if (n < 2) return is(0);
  const slope = (i: number) => {
    if (i <= 0) return 0;
    if (i >= n - 1) return (is(n - 1) - is(n - 2)) / (time(n - 1) - time(n - 2));
    const before = (is(i) - is(i - 1)) / (time(i) - time(i - 1));
    const after = (is(i + 1) - is(i)) / (time(i + 1) - time(i));
    // Never beyond its neighbours: a camera 17 m over the water must not dip under it.
    if (before * after <= 0) return 0;
    const a = time(i + 1) - time(i);
    const b = time(i) - time(i - 1);
    const wish = (before * a + after * b) / (a + b);
    const most = 3 * Math.min(Math.abs(before), Math.abs(after));
    return clamp(wish, -most, most);
  };
  if (t <= time(0)) return is(0);
  if (t >= time(n - 1)) return is(n - 1) + slope(n - 1) * (t - time(n - 1)) * 0.6;
  let i = 0;
  while (time(i + 1) < t) i++;
  const long = time(i + 1) - time(i);
  const u = (t - time(i)) / long;
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    is(i) * (2 * u3 - 3 * u2 + 1) +
    slope(i) * long * (u3 - 2 * u2 + u) +
    is(i + 1) * (3 * u2 - 2 * u3) +
    slope(i + 1) * long * (u3 - u2)
  );
}

export interface Pose {
  eye: Vector3;
  look: Vector3;
  /** Lean into a bend, radians. */
  lean: number;
}

export interface Direction {
  /** Unit vector to the right of the opening view, level with the water. */
  right: Vector3;
  /** The middle of the row, on the water. */
  middle: Vector3;
  stage: Stage;
  pose: (seconds: number) => Pose;
}

/** Seconds over which the last shot turns into the flight. */
const HAND_OVER = 2.4;

export function createDirection(
  path: readonly (readonly [number, number, number])[],
  opening: CityLayer["opening"],
  steps: readonly (LightStep & { at: number })[],
  plan: Plan,
  frame: Frame,
  still = false,
): Direction {
  const curve = new CatmullRomCurve3(
    path.map(([x, y, z]) => new Vector3(x, y, z)),
    false,
    "centripetal",
  );
  const h = (opening.heading * Math.PI) / 180;
  const ahead = new Vector3(Math.sin(h), 0, -Math.cos(h));
  const right = new Vector3(Math.cos(h), 0, Math.sin(h));
  const row = new Vector3(opening.eye[0], 0, opening.eye[1]).addScaledVector(
    ahead,
    opening.distance,
  );
  const world = ([r, up, away]: Place) =>
    row.clone().addScaledVector(right, r).addScaledVector(ahead, away).setY(up);
  const stage = stageFor(steps, frame, still);
  if (still) {
    const pose: Pose = {
      eye: world([0, STILL_EYE, -stage.near * 1.02]),
      look: world([0, frame.narrow ? 96 : 128, 0]),
      lean: 0,
    };
    return { right, middle: row, stage, pose: () => pose };
  }

  const keys = shotKeys(steps, plan, frame, stage);
  const times = keys.map((k) => k.at);
  const line = (of: (k: Key) => Place, t: number): Place => {
    const one = (i: 0 | 1 | 2) =>
      through(
        times,
        keys.map((k) => of(k)[i]),
        t,
      );
    return [one(0), one(1), one(2)];
  };
  // The flight starts where the path passes closest to the last shot, so nothing turns back.
  const from = world(line((k) => k.eye, plan.leave));
  let start = 0;
  let closest = Number.POSITIVE_INFINITY;
  for (let u = 0; u < 0.5; u += 0.01) {
    const p = curve.getPointAt(u);
    const d = Math.hypot(p.x - from.x, p.z - from.z);
    if (d < closest) {
      closest = d;
      start = u;
    }
  }
  const flight = (f: number): Pose => {
    // f: 0..1 from the first light leaving to the end.
    const go = f * f * (2 - f);
    const along = Math.min(0.88, start + 0.02 + (FLIGHT_END - start) * go);
    const on = curve.getPointAt(along);
    const soon = curve.getPointAt(Math.min(1, along + 0.05));
    const next = curve.getPointAt(Math.min(1, along + 0.12));
    const above = Math.max(0, from.y - on.y) * (1 - smoothstep(0, 0.42, f));
    const climb = smoothstep(0.4, 1.08, f);
    const turn =
      Math.atan2(next.x - soon.x, next.z - soon.z) - Math.atan2(soon.x - on.x, soon.z - on.z);
    return {
      eye: new Vector3(on.x, on.y + above + climb * 360, on.z),
      look: new Vector3(
        next.x,
        on.y - 30 + climb * 220 + (next.y - on.y) * 0.8 * (1 - climb) + above * 0.6,
        next.z,
      ),
      lean:
        clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.16, -0.12, 0.12) *
        (1 - climb) *
        smoothstep(0.2, 0.4, f),
    };
  };

  return {
    right,
    middle: row,
    stage,
    pose(seconds) {
      const t = clamp(seconds, 0, plan.length);
      const shot = { eye: world(line((k) => k.eye, t)), look: world(line((k) => k.look, t)) };
      if (t <= plan.leave) return { ...shot, lean: 0 };
      const long = plan.length - plan.leave;
      const f = flight((t - plan.leave) / long);
      const over = smoothstep(0, Math.min(HAND_OVER, long / 2), t - plan.leave);
      return {
        eye: shot.eye.lerp(f.eye, over),
        look: shot.look.lerp(f.look, over),
        lean: f.lean * over,
      };
    },
  };
}
/** Where on the path the flight ends, 0..1. */
const FLIGHT_END = 0.72;
