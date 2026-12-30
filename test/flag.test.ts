import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  arrivalTime,
  borderPaths,
  dataSpans,
  drawnBorder,
  type FlagMoment,
  type FlagShape,
  fitDistance,
  flagLook,
  insideRings,
  isGrave,
  isLocator,
  mercator,
  openingTime,
  partFor,
  placeInShape,
  poured,
  pourReach,
  tilesFor,
} from "../src/scene/flag.ts";
import { LayerData, Scene } from "../src/scene/schema.ts";

const square = (w: number, s: number, e: number, n: number) => [w, s, e, s, e, n, w, n];
const film = (id: string) =>
  Scene.parse(
    JSON.parse(
      readFileSync(
        join(
          import.meta.dirname,
          "..",
          "public",
          "editions",
          "2026-12-28",
          "stories",
          id,
          "scene.json",
        ),
        "utf8",
      ),
    ),
  );
const story = (title: string, ...texts: string[]) => ({
  title,
  subtitle: "",
  beats: texts.map((text) => ({ t: "2026-12-28T00:00:00Z", text, cites: ["report:x"] })),
});

describe("where the flag applies", () => {
  const shape = { rings: [square(0, 0, 10, 10), square(4, 4, 6, 6)], shore: [0, 5] };

  it("counts a hole as outside", () => {
    expect(insideRings({ lon: 2, lat: 2 }, shape.rings)).toBe(true);
    expect(insideRings({ lon: 5, lat: 5 }, shape.rings)).toBe(false);
  });
  it("works past the date line", () => {
    expect(insideRings({ lon: -175, lat: 5 }, [square(170, 0, 190, 10)])).toBe(true);
    expect(insideRings({ lon: 165, lat: 5 }, [square(170, 0, 190, 10)])).toBe(false);
  });
  it("lets a harbour off the open coast count, but nothing beyond a land border", () => {
    expect(placeInShape({ lon: -0.1, lat: 5 }, shape)).toBe(true);
    expect(placeInShape({ lon: -1, lat: 5 }, shape)).toBe(false);
    expect(placeInShape({ lon: 10.1, lat: 5 }, shape)).toBe(false);
  });
  it("finds the far part that holds the place", () => {
    const fr = { parts: [{ file: "FR-2", box: [-54.6, 2.1, -51.6, 5.8] }] } as unknown as FlagShape;
    expect(partFor({ lon: -52.3, lat: 4.9 }, fr)).toBe("FR-2");
    expect(partFor({ lon: 2.3, lat: 48.9 }, fr)).toBeUndefined();
  });
});

describe("people died", () => {
  it.each([
    ["Crowd crush kills at least 21"],
    ["Japan executes man who stabbed 19"],
    ["Actor dies aged 92"],
    ["Seven bodies recovered from a mine"],
    ["Plane crashes near Owerri"],
    ["Three airstrikes hit a building"],
    ["Boat capsizes off Libya"],
  ])("%s: grave", (title) => expect(isGrave(story(title))).toBe(true));

  it.each([
    ["Libya reopens Tripoli airport"],
    ["Serbia votes for a president"],
    ["The US has struck Cuba"],
    ["Bitcoin crash wipes out gains"],
    ["Final goes to sudden death"],
    ["Sports governing bodies meet"],
    ["A shooting star over Finland"],
  ])("%s: not grave", (title) => expect(isGrave(story(title))).toBe(false));

  it("reads the dates of a life, but not of a contract or a birth", () => {
    const calm = ["One.", "Two.", "Three."];
    expect(isGrave(story("A", ...calm, "J (9 July 1995 – 28 December 2026) played."))).toBe(true);
    expect(isGrave(story("A", ...calm, "J (July 9, 1995 – December 28, 2026) sang."))).toBe(true);
    expect(isGrave(story("A", ...calm, "J (born June 14, 1946) is a politician."))).toBe(false);
  });
  it("one death in any caption is enough, a doubtful event only near the start", () => {
    const calm = ["One.", "Two.", "Three."];
    expect(isGrave(story("A vote", ...calm, "Twelve people were killed in 2019."))).toBe(true);
    expect(isGrave(story("A vote", ...calm, "A bridge collapsed in 2019."))).toBe(false);
    expect(isGrave(story("A vote", "A bridge collapsed today."))).toBe(true);
  });
  it("agrees with a reader on real films", () => {
    // Never says "died": only a boating accident, and the dates of a life.
    expect(isGrave(film("jarman-impey"))).toBe(true);
    expect(isGrave(film("two-people-are-killed-and-at-least-ten-others-are-missing-fo"))).toBe(
      true,
    );
    expect(isGrave(film("cuba"))).toBe(false);
    expect(isGrave(film("singapore-charges-megaspeed-over-alleged-illegal-transfers-o"))).toBe(
      false,
    );
  });
});

describe("other layers", () => {
  const regions = (name: string, opacity: number, n = 1) =>
    LayerData.parse({
      kind: "regions",
      regions: Array.from({ length: n }, () => ({
        id: "a",
        name,
        rings: [square(0, 0, 1, 1)],
        color: "#fff",
        opacity,
      })),
    });
  const ref = (from?: string) => ({
    kind: "regions" as const,
    file: "data/regions.json",
    ...(from ? { from } : {}),
  });
  it("tells a 'here it is' tint from data", () => {
    expect(isLocator(regions("Cuba", 0.16), ["Cuba"])).toBe(true);
    expect(isLocator(regions("Serbia", 0.4), ["Serbia"])).toBe(false); // the winner's colour
    expect(isLocator(regions("Spain", 0.16), ["Cuba"])).toBe(false);
    expect(isLocator(regions("Cuba", 0.16, 3), ["Cuba"])).toBe(false);
  });
  it("keeps the flag away while the ground is coloured", () => {
    const from = "2026-12-28T00:00:24Z";
    expect(dataSpans([regions("Cuba", 0.16)], [ref(from)], ["Cuba"])).toEqual([]);
    expect(dataSpans([regions("Cuba", 0.4)], [ref(from)], ["Cuba"])).toEqual([
      { from: Date.parse(from), until: Number.POSITIVE_INFINITY },
    ]);
  });
});

describe("how strong", () => {
  const at = (m: Partial<FlagMoment>) =>
    flagLook({
      t: 10_000,
      arrival: 4_000,
      distance: 3e6,
      fit: 2.5e6,
      busy: [],
      grave: false,
      still: false,
      ...m,
    });
  const full = { flag: 1, pour: 1, border: 1, draw: 1, point: 1 };
  it("draws the border, then pours the flag, then shows the place", () => {
    expect(at({ t: 3_999 })).toEqual({ flag: 0, pour: 0, border: 0, draw: 0, point: 0 });
    expect(at({ t: 4_600 })).toMatchObject({ draw: 0.5, border: 1, flag: 0, pour: 0, point: 0 });
    expect(at({ t: 5_200 })).toMatchObject({ draw: 1, pour: 0, point: 0 });
    expect(at({ t: 5_650 }).pour).toBeCloseTo(0.75);
    expect(at({ t: 6_100 })).toEqual({ ...full, point: 0 });
    expect(at({ t: 6_400 })).toEqual(full);
  });
  it("can be shortened as a whole", () => {
    expect(at({ t: 4_700, opening: 700 })).toEqual({ ...full, point: 0 });
  });
  it("fades as the camera comes down, and is gone at 40% of the fitting distance", () => {
    expect(at({ distance: 2.5e6 }).flag).toBe(1);
    const half = at({ distance: 1.75e6 }).flag;
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.7);
    expect(at({ distance: 1e6 })).toMatchObject({ flag: 0, border: 1 });
  });
  it("shows only the border when people died", () => {
    expect(at({ grave: true })).toMatchObject({ flag: 0, border: 1, draw: 1 });
    // Simply fading in: nothing is drawn, nothing pours.
    expect(at({ grave: true, t: 4_150 })).toEqual({
      flag: 0,
      pour: 0,
      border: 0.5,
      draw: 1,
      point: 0.5,
    });
  });
  it("leaves just before data colours the ground", () => {
    const busy = [{ from: 9_000, until: 20_000 }];
    expect(at({ t: 8_700, busy }).flag).toBe(1);
    expect(at({ t: 8_900, busy }).flag).toBeCloseTo(0.4);
    expect(at({ t: 9_000, busy }).flag).toBe(0);
    expect(at({ t: 21_000, busy }).flag).toBe(1);
    expect(at({ busy: [{ from: -Infinity, until: Infinity }] }).flag).toBe(0);
  });
  it("never fades with reduced motion", () => {
    for (const t of [4_000, 4_100, 8_900])
      for (const distance of [1e6, 1.5e6, 2e6, 3e6])
        expect([0, 1]).toContain(
          at({ t, distance, still: true, busy: [{ from: 9_000, until: 9_500 }] }).flag,
        );
    expect(at({ t: 4_000, still: true })).toEqual(full);
  });
  it("gives the same picture for the same moment, whatever came before", () => {
    expect(at({ t: 4_321 })).toEqual(at({ t: 4_321 }));
  });
});

describe("the opening", () => {
  const near = [...square(0, 0, 10, 10), 0, 0];
  const island = [...square(20, 0, 21, 1), 20, 0];
  const place = { lon: 5, lat: 0.5 };
  it("starts at the point nearest to the place and closes the whole ring", () => {
    const ring = [0, 0, 5, 0, 10, 0, 10, 10, 0, 10, 0, 0];
    const [path] = borderPaths([ring], place);
    if (!path) throw new Error("no path");
    // It opens at a corner, so on a ring this coarse the middle is only roughly half.
    expect(Math.abs(path.middle - 0.5)).toBeLessThan(0.2);
    expect(drawnBorder(path, 0)).toEqual([]);
    const early = drawnBorder(path, 0.2);
    for (let i = 0; i < early.length; i += 2) {
      expect(early[i + 1]).toBeCloseTo(0);
      expect(Math.abs((early[i] ?? 0) - 5)).toBeLessThan(5);
    }
    const all = drawnBorder(path, 1);
    expect(all.slice(0, 2)).toEqual(all.slice(-2));
    expect(all.length).toBe(ring.length);
  });
  it("starts far islands later and closes everything together", () => {
    const [home, away] = borderPaths([near, island], place);
    if (!home || !away) throw new Error("no path");
    expect(home.start).toBe(0);
    expect(away.start).toBeGreaterThan(0.5);
    expect(drawnBorder(away, 0.4)).toEqual([]);
    for (const p of [home, away]) expect(drawnBorder(p, 1)).toEqual(p.points);
  });
  it("pours from the place outward until all of it is covered", () => {
    expect(poured(0, 0)).toBe(0);
    expect(poured(0, 0.3)).toBe(1);
    expect(poured(0.9, 0.3)).toBe(0);
    for (const far of [0, 0.5, 1]) expect(poured(far, 1)).toBe(1);
    expect(pourReach([near], { lon: 0, lat: 0 })).toBeCloseTo(Math.hypot(10, 10));
    expect(pourReach([square(178, 0, 182, 1)], { lon: -179, lat: 0 })).toBeLessThan(4);
  });
  it("is shortened when the camera leaves early or data comes, never below half a second", () => {
    const cuba = film("cuba");
    const arrival = arrivalTime(cuba, 1.5e6);
    expect(openingTime(cuba, arrival, 1.5e6, [])).toBe(2_100);
    const data = [{ from: arrival + 1_250, until: Number.POSITIVE_INFINITY }];
    expect(openingTime(cuba, arrival, 1.5e6, data)).toBe(1_000);
    expect(openingTime(cuba, arrival, 9e6, [])).toBe(500);
  });
});

describe("fitting and arriving", () => {
  it("needs more distance on a phone, and never more than 9,000 km", () => {
    const nigeria = [2.7, 4.3, 14.7, 13.9] as const;
    expect(fitDistance(nigeria, 0.46)).toBeGreaterThan(fitDistance(nigeria, 1.6));
    expect(fitDistance(nigeria, 1.6)).toBeGreaterThan(1e6);
    expect(fitDistance([27, 41, 190, 81], 0.46)).toBe(9_000_000);
  });
  it("arrives with the landing, or earlier for a country too big to fit there", () => {
    const cuba = film("cuba");
    const start = Date.parse(cuba.window.start);
    const small = arrivalTime(cuba, 1e6) - start;
    const large = arrivalTime(cuba, 6e6) - start;
    expect(small).toBeGreaterThan(2_500);
    expect(small).toBeLessThanOrEqual(4_000);
    expect(large).toBeLessThan(small);
  });
});

describe("the map under the paint", () => {
  it("puts the equator in the middle", () => {
    expect(mercator(0, 0)).toEqual([0.5, 0.5]);
    expect(mercator(0, 85.0511)[1]).toBeCloseTo(0, 3);
  });
  it("covers the box with few enough tiles", () => {
    for (const box of [
      [2.7, 4.3, 14.7, 13.9],
      [103.6, 1.2, 104, 1.5],
      [27, 41, 190, 81],
    ] as const) {
      const g = tilesFor(box);
      expect(g.xs.length * g.ys.length).toBeLessThanOrEqual(16);
      expect(g.z).toBeLessThanOrEqual(8);
      const [x0, y0] = mercator(box[0], box[3]);
      const [x1, y1] = mercator(box[2], box[1]);
      expect(g.rect[0]).toBeLessThanOrEqual(x0);
      expect(g.rect[1]).toBeLessThanOrEqual(y0);
      expect(g.rect[2]).toBeGreaterThanOrEqual(x1);
      expect(g.rect[3]).toBeGreaterThanOrEqual(y1);
    }
  });
  it("wraps columns past the date line", () => {
    const g = tilesFor([170, -20, 190, 0]);
    expect(g.xs.every((x) => x >= 0 && x < 2 ** g.z)).toBe(true);
  });
});
