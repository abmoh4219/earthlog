import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { activeBeatIndex } from "../src/scene/beats.ts";
import { advance, initialClock, play } from "../src/scene/clock.ts";
import {
  captionSeconds,
  filmPlan,
  type PacedScene,
  planLength,
  planPace,
  READING_PACES,
  readingWords,
  sceneAt,
  speedAt,
  wallAt,
} from "../src/scene/pace.ts";
import { ms, Scene } from "../src/scene/schema.ts";

describe("captionSeconds", () => {
  it("never gives less than four seconds", () => {
    expect(captionSeconds("Spain went dark.")).toBe(4);
    expect(captionSeconds("Spain went dark.", "fast")).toBe(4);
  });

  it("is a look at the picture plus two words a second", () => {
    // 12 plain words.
    const text = "The cup went to a side that had never won it before.";
    expect(readingWords(text)).toBe(12);
    expect(captionSeconds(text)).toBeCloseTo(1.2 + 12 / 2);
    expect(captionSeconds(text, "slow")).toBeCloseTo(1.2 + 12 / 1.5);
    expect(captionSeconds(text, "fast")).toBeCloseTo(1.2 + 12 / 2.8);
  });

  it("counts figures and long words for more", () => {
    expect(readingWords("1,357,939")).toBe(3);
    expect(readingWords("7")).toBe(1);
    expect(readingWords("infrastructure")).toBe(2);
    expect(readingWords("earthquake")).toBe(1.5);
    // Punctuation standing alone is not a word.
    expect(readingWords("Beirut – Lebanon")).toBe(2);
  });

  it("gives a second sentence and a quotation a little more", () => {
    const one = "It hit the coast at dawn and the port of the old town closed";
    expect(captionSeconds(one.replace("dawn and", "dawn. And"))).toBeCloseTo(
      captionSeconds(one) + 0.5,
    );
    expect(captionSeconds(one.replace("the old town", "“the old town”"))).toBeCloseTo(
      captionSeconds(one) + 0.5,
    );
  });

  it("does not take an abbreviation or an apostrophe for a break", () => {
    const words = (text: string) => 1.2 + readingWords(text) / 2;
    for (const text of [
      "The U.S. Senate met Dr. Smith and Mr. Jones in the city this week",
      "The city’s port and the country’s only road were both shut this week",
    ])
      expect(captionSeconds(text)).toBeCloseTo(words(text));
  });

  it("handles the longest caption the format allows", () => {
    const text = "The river rose again. ".repeat(10).trim().padEnd(220, "!");
    expect(text).toHaveLength(220);
    expect(captionSeconds(text)).toBeCloseTo(1.2 + 40 / 2 + 9 * 0.5);
  });
});

const T0 = Date.parse("2026-12-20T00:00:00Z");
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();
const LONG = "One two three four five six seven eight nine ten one two three four five six.";
const film = (beats: [number, string][], end: number, speed = 1): PacedScene => ({
  window: { start: iso(0), end: iso(end) },
  pacing: [{ t: iso(0), speed }],
  beats: beats.map(([s, text]) => ({ t: iso(s), text, cites: ["wiki:x"] })),
});

/** Wall seconds each caption gets under a plan. */
function given(scene: PacedScene, plan = planPace(scene, "normal")): number[] {
  return scene.beats.map((b, i) => {
    const next = scene.beats[i + 1];
    return (wallAt(plan, ms(next ? next.t : scene.window.end)) - wallAt(plan, ms(b.t))) / 1000;
  });
}

describe("planPace", () => {
  it("leaves a film alone when every caption has time", () => {
    const scene = film([[2, "Spain went dark."]], 12);
    expect(planPace(scene, "slow")).toEqual(filmPlan(scene));
    expect(planLength(planPace(scene, "normal"))).toBe(12_000);
  });

  it("stretches the short caption to exactly its need, and never speeds anything up", () => {
    const scene = film(
      [
        [0, "Calm."],
        [10, LONG],
        [14, "Calm again."],
      ],
      30,
    );
    const [before = 0, tight = 0, after = 0] = given(scene);
    expect(tight).toBeCloseTo(captionSeconds(LONG), 3);
    // The easing lies in the neighbours: a little longer, never shorter.
    expect(before).toBeGreaterThan(10);
    expect(before).toBeLessThan(10.6);
    expect(after).toBeGreaterThan(16);
    expect(after).toBeLessThan(16.6);
  });

  it("changes speed smoothly", () => {
    const scene = film(
      [
        [0, "Calm."],
        [10, LONG],
        [14, "Calm again."],
      ],
      30,
    );
    const plan = planPace(scene, "normal");
    let last = speedAt(plan, T0);
    for (let wall = 0; wall < planLength(plan); wall += 1000 / 60) {
      const speed = speedAt(plan, sceneAt(plan, wall));
      expect(speed).toBeLessThanOrEqual(1 + 1e-6);
      expect(Math.abs(speed - last)).toBeLessThan(0.06);
      last = speed;
    }
  });

  it("answers in both directions", () => {
    const scene = film([[3, LONG]], 8);
    const plan = planPace(scene, "slow");
    for (const s of [0, 1.5, 2.8, 3, 5, 8]) {
      expect(sceneAt(plan, wallAt(plan, T0 + s * 1000))).toBeCloseTo(T0 + s * 1000, 1);
    }
    expect(sceneAt(plan, planLength(plan) + 500)).toBe(T0 + 8000);
  });

  it("keeps a replay's director plan, slowed only where a caption needs it", () => {
    const scene: PacedScene = {
      ...film(
        [
          [600, LONG],
          [3000, "Calm."],
        ],
        7200,
      ),
      pacing: [
        { t: iso(0), speed: 60 },
        { t: iso(600), speed: 600 },
        { t: iso(3000), speed: 120 },
      ],
    };
    const plan = planPace(scene, "normal");
    expect(speedAt(plan, T0 + 1000)).toBeCloseTo(60, 3);
    expect(given(scene)[0]).toBeCloseTo(captionSeconds(LONG), 3);
    expect(speedAt(plan, T0 + 6000_000)).toBeCloseTo(120, 3);
  });

  it("survives two captions at one moment, and none at all", () => {
    expect(
      Number.isFinite(
        planLength(
          planPace(
            film(
              [
                [2, LONG],
                [2, LONG],
              ],
              5,
            ),
            "normal",
          ),
        ),
      ),
    ).toBe(true);
    expect(planLength(planPace(film([], 5), "slow"))).toBe(5000);
  });
});

// ── Every film in the repository ──────────────────────────────────────────────

const Timing = Scene.pick({ window: true, pacing: true, beats: true });
const films = readdirSync("public", { recursive: true, encoding: "utf8" })
  .filter((f) => /^(editions|now|scenes)\//.test(f) && f.endsWith("scene.json"))
  .map((f) => ({
    name: f,
    scene: Timing.parse(JSON.parse(readFileSync(join("public", f), "utf8"))),
  }));

describe("every committed film", () => {
  it("finds the films", () => {
    expect(films.length).toBeGreaterThan(200);
  });

  // Played frame by frame on the real clock, not read back from the plan.
  it("leaves every caption on screen as long as it needs, at the normal pace", {
    timeout: 60_000,
  }, () => {
    const FRAME = 1000 / 30;
    const short: string[] = [];
    for (const { name, scene } of films) {
      const plan = planPace(scene, "normal");
      const window = { start: ms(scene.window.start), end: ms(scene.window.end) };
      const shown = scene.beats.map(() => 0);
      let clock = play(initialClock(window), window);
      while (clock.playing) {
        const i = activeBeatIndex(clock.t, scene.beats);
        if (i >= 0) shown[i] = (shown[i] ?? 0) + FRAME;
        clock = advance(clock, FRAME, window, plan);
      }
      scene.beats.forEach((beat, i) => {
        const next = scene.beats[i + 1];
        if (next && ms(next.t) <= ms(beat.t)) short.push(`${name}: "${beat.text}" is never shown`);
        // One frame at each end is rounding.
        else if ((shown[i] ?? 0) + 2 * FRAME < captionSeconds(beat.text) * 1000)
          short.push(`${name}: "${beat.text}" ${((shown[i] ?? 0) / 1000).toFixed(1)} s`);
      });
    }
    expect(short).toEqual([]);
  });

  it("only ever stretches: slow ≥ normal ≥ fast ≥ the film's own timing, caption by caption", () => {
    const wrong: string[] = [];
    for (const { name, scene } of films) {
      const own = given(scene, filmPlan(scene));
      const [slow = [], normal = [], fast = []] = READING_PACES.map((p) =>
        given(scene, planPace(scene, p)),
      );
      own.forEach((s, i) => {
        const steps = [s, fast[i] ?? 0, normal[i] ?? 0, slow[i] ?? 0];
        if (steps.some((v, k) => v + 1e-3 < (steps[k - 1] ?? 0))) wrong.push(`${name} #${i}`);
      });
    }
    expect(wrong).toEqual([]);
  });
});
