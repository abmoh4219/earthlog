// When each scene starts and how long it stays. The words decide, by the site's one reading
// rule (src/scene/pace.ts). Film time is fixed at the normal pace; a slower or faster reader
// gets a pace plan over it, so the picture is built once and one clock moves everything.
import { captionSeconds, type PacePlan, type ReadingPace } from "../scene/pace.ts";
import { clamp } from "./math.ts";
import type { FilmScript, SceneScript, TimedScene } from "./types.ts";

/** Darkness before the first scene, and the last picture's rest, in seconds. */
const LEAD = 0.6;
const TAIL = 1;

/** Everything there is to read in a scene. */
export function sceneText(s: SceneScript): string {
  const key = s.key?.map((k) => `${k.count} ${k.text}.`) ?? [];
  return [s.main, s.more, ...key].filter(Boolean).join(" ");
}

function sceneSeconds(s: SceneScript, pace: ReadingPace): number {
  return Math.max(s.atLeast ?? 0, captionSeconds(sceneText(s), pace) + (s.extra ?? 0));
}

export function timeScenes(script: FilmScript): TimedScene[] {
  let t = LEAD;
  let chapterTitle = "";
  return script.scenes.map((s) => {
    chapterTitle = s.chapter ?? chapterTitle;
    const d = sceneSeconds(s, "normal");
    const timed = { ...s, t, d, chapterTitle };
    t += d;
    return timed;
  });
}

/** Film time (as "scene" time, ms) against the viewer's time at this pace. */
export function filmPacePlan(scenes: readonly TimedScene[], pace: ReadingPace): PacePlan {
  const scene = [0];
  const wall = [0];
  let w = LEAD * 1000;
  let end = LEAD;
  for (const s of scenes) {
    scene.push(s.t * 1000);
    wall.push(w);
    w += sceneSeconds(s, pace) * 1000;
    end = s.t + s.d;
  }
  scene.push(end * 1000, (end + TAIL) * 1000);
  wall.push(w, w + TAIL * 1000);
  return { scene, wall };
}

/** The scene on screen at film second t. */
export function sceneAtTime(scenes: readonly TimedScene[], t: number): number {
  return Math.max(
    0,
    scenes.findLastIndex((s) => s.t <= t),
  );
}

/**
 * The moment that shows a scene complete and at rest: everything has arrived, nothing leaves
 * yet. Used when a scene is shown as a still (paused, or reduced motion).
 */
export function restingTime(s: TimedScene): number {
  return s.t + clamp(s.d - 2.2, s.d * 0.6, s.d);
}
