// The fountains move: heights, times and order. No browser, no network.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { filmPlan, planLength, planPace } from "../src/scene/pace.ts";
import { type Evidence, ms, Scene, type Source } from "../src/scene/schema.ts";
import { validateBundle } from "../src/scene/validate.ts";
import { SPANS } from "../src/world/fountain-shaders.ts";
import {
  airTime,
  dropHeight,
  type FountainCue,
  FountainModel,
  inAir,
  lastLanding,
  litSpans,
  momentAt,
  rowLevel,
  rowX,
  tallest,
  throws,
  toCues,
} from "../src/world/fountains.ts";
import { groundAt } from "../src/world/model.ts";
import { volcanoPose } from "../src/world/volcano.ts";

const DIR = "public/scenes/kilauea-59";
const text = readFileSync(`${DIR}/data/fountains-model.json`, "utf8");
const raw = JSON.parse(text) as FountainModel;
const model = FountainModel.parse(raw);
const read = (file: string): unknown => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));
const scene = Scene.parse(read("scene.json"));
const evidence = read("evidence.json") as Evidence[];
const sources = read("sources.json") as Source[];
const [ref] = scene.layers;
const film = ref?.fountains;
if (!ref || !film) throw new Error("the film has no fountains");
const { row } = film;
const count = row.length;

/** The times of the prototype Abdelah approved. */
const cues: FountainCue[] = [
  { at: 9.6, show: "play", first: 0, last: 0, until: 9.6 },
  { at: 15.2, show: "stop" },
  { at: 18, show: "play", first: 1, last: 1, until: 18 },
  { at: 20.6, show: "resume" },
  { at: 21.4, show: "play", first: 2, last: 57, until: 29.6 },
  { at: 30.4, show: "measure", index: 42, until: 37.6 },
  { at: 37.6, show: "last", index: 58 },
  { at: 52.6, show: "stop" },
];
const spans = litSpans(cues, count);
const at = (t: number) => momentAt(t, cues, count);

describe("the film", () => {
  const check = (change: object, over: Partial<Scene> = {}) => {
    const layers = [{ ...ref, fountains: { ...film, ...change } }];
    return validateBundle({ scene: { ...scene, layers, ...over }, evidence, sources }).join("\n");
  };

  it("holds 59 fountains, the tallest number 43, the last one as corrected", () => {
    expect(check({})).toBe("");
    expect(row.map((f) => f.n)).toEqual(Array.from({ length: 59 }, (_, i) => i + 1));
    expect(row[tallest(row)]).toMatchObject({ n: 43, day: "2026-03-10", metres: 540 });
    expect(row.at(-1)).toMatchObject({ n: 59, day: "2026-12-28", metres: 270 });
    expect(gzipSync(text).length).toBeLessThan(400_000);
  });

  it("is refused with an uncited height, a wrong order, or an unknown number", () => {
    const higher = row.map((f) => (f.n === 59 ? { ...f, metres: 200 } : f));
    expect(check({ row: higher })).toMatch(/no cited evidence states 200 metres for number 59/);
    expect(check({ row: row.map((f) => ({ ...f, cites: ["usgs:nope"] })) })).toMatch(/no cited/);
    expect(check({ row: [...row].reverse() })).toMatch(/out of order/);
    expect(check({ row: row.slice(0, 50) })).toMatch(/there is no number 58/);
    const line = { label: "A tower", metres: 331, cites: ["wiki:eiffel-tower"] };
    const steps = film.steps.map((s) => (s.show === "measure" ? { ...s, line } : s));
    expect(check({ steps })).toMatch(/states 331 metres/);
  });

  it("is refused where people died", () => {
    expect(check({}, { title: "Eruption kills 12" })).toMatch(/no fountains in a film/);
  });

  it("gives every caption time to be read, and is not slowed", () => {
    const own = planLength(filmPlan(scene));
    expect(planLength(planPace(scene, "normal"))).toBeCloseTo(own, -1);
  });

  it("says that the first one had stopped while its last lava falls", () => {
    const from = ms(ref.from ?? "");
    const said =
      (ms(scene.beats.find((b) => b.text.includes("had stopped"))?.t ?? "") - from) / 1000;
    const [own = []] = litSpans(toCues(film, from), count);
    const lands = (own[0]?.until ?? 0) + lastLanding(row[0]?.metres ?? 0);
    expect(own[0]?.until).toBeLessThan(said);
    expect(lands).toBeGreaterThan(said);
    expect(lands).toBeLessThan(said + 5);
  });

  it("never holds the camera still, and never puts it under the ground's level", () => {
    const from = ms(ref.from ?? "");
    const length = (ms(ref.until ?? "") - from) / 1000;
    for (const aspect of [390 / 844, 1.6]) {
      const pose = volcanoPose(toCues(film, from), length, row, model.row.gap, aspect);
      for (let t = 0; t < length - 1; t += 0.25) {
        const [a, b] = [pose(t), pose(t + 1)];
        const far = Math.hypot(...a.eye.map((v, i) => v - (a.look[i] ?? 0)));
        const moved = Math.hypot(...a.eye.map((v, i) => v - (b.eye[i] ?? 0)));
        expect(moved / far, `${aspect.toFixed(1)} at ${t} s`).toBeGreaterThan(0.01);
        expect(a.eye[1]).toBeGreaterThan(20);
      }
    }
  });

  it("refuses ground with holes in it", () => {
    expect(FountainModel.safeParse({ ...raw, h: raw.h.slice(1) }).success).toBe(false);
  });
});

describe("the row", () => {
  it("is centred, evenly spaced and starts at one level, on or above the ground", () => {
    expect(rowX(0, count, 46)).toBe(-rowX(count - 1, count, 46));
    const level = rowLevel(model, count);
    for (let i = 0; i < count; i++)
      expect(level).toBeGreaterThanOrEqual(groundAt(model, rowX(i, count, 46), model.row.z));
  });
});

describe("a drop of lava", () => {
  it("reaches the measured height, never more, and is back on time", () => {
    for (const metres of [41, 200, 540]) {
      const T = airTime(metres);
      expect(dropHeight(metres, T / 2)).toBeCloseTo(metres, 6);
      expect(dropHeight(metres, T)).toBeCloseTo(0, 6);
      for (let a = 0; a <= T; a += T / 50)
        expect(dropHeight(metres, a)).toBeLessThanOrEqual(metres + 1e-9);
    }
  });
});

describe("the order", () => {
  it("starts them one after another, and never more often than the shader can hold", () => {
    const starts = spans.map((s) => s[0]?.from ?? Number.NaN);
    for (let i = 1; i < count; i++) expect(starts[i]).toBeGreaterThan(starts[i - 1] ?? 0);
    expect(starts[57]).toBeCloseTo(29.6, 9);
    expect(Math.max(...spans.map((s) => s.length))).toBeLessThanOrEqual(SPANS);
  });

  it("lets the first one stop, fall out of the air, and come back", () => {
    const [first = []] = spans;
    expect(throws(first, 15)).toBe(true);
    expect(throws(first, 16)).toBe(false);
    expect(inAir(first, 16, 158)).toBe(true);
    const [alone = []] = litSpans(cues.slice(0, 2), count);
    expect(inAir(alone, 15.1 + lastLanding(158), 158)).toBe(true);
    expect(inAir(alone, 15.3 + lastLanding(158), 158)).toBe(false);
    expect(throws(first, 21)).toBe(true);
    expect(throws(first, 53)).toBe(false);
  });

  it("does not wake what never played, nor start one twice", () => {
    expect(litSpans([{ at: 1, show: "resume" }], 3)).toEqual([[], [], []]);
    const twice: FountainCue = { at: 1, show: "last", index: 0 };
    expect(litSpans([twice, { ...twice, at: 2 }], 1)[0]).toHaveLength(1);
  });
});

describe("one moment", () => {
  it("names the right fountain on screen", () => {
    expect(at(5).current).toBe(-1);
    expect(at(12).current).toBe(0);
    expect(at(16.5).current).toBe(-1);
    expect(at(19).current).toBe(1);
    expect(at(30).current).toBe(57);
    expect(at(34).current).toBe(42);
    expect(at(45).current).toBe(58);
    expect(at(56).current).toBe(-1);
  });

  it("keeps the number on screen when the others start again", () => {
    expect(at(20.8).current).toBe(1);
  });

  it("is dark before the first and after the last", () => {
    expect(at(5).glow.strength).toBe(0);
    expect(at(17).glow.strength).toBe(0);
    expect(at(28).glow).toMatchObject({ first: 0, strength: 1 });
    expect(at(56).glow.strength).toBe(0);
  });

  it("keeps the lava that has spread, and hides the measuring line in time", () => {
    expect(at(37).measure).toBeLessThan(1);
    expect(at(38).measure).toBe(0);
    expect(at(45).spread).toBe(1);
    expect(at(58).spread).toBe(1);
  });

  it("depends only on the time, and is one finished row with reduced motion", () => {
    expect(at(33)).toEqual(at(33));
    const still = momentAt(12, cues, count, true);
    expect(still).toEqual(momentAt(45, cues, count, true));
    expect(still.glow).toEqual({ first: 0, last: 58, strength: 1 });
  });
});
