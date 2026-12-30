// The city flight: its rules, its clock and its camera. No browser, no network.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { countTrips, parseTraffic } from "../scripts/bake/hong-kong-visitors.ts";
import { filmPlan, planLength, planPace } from "../src/scene/pace.ts";
import { type Evidence, LayerData, ms, Scene, type Source } from "../src/scene/schema.ts";
import { validateBundle } from "../src/scene/validate.ts";
import { buildingTiles } from "../src/world/buildings.ts";
import { createDirection, frameFor, ROW } from "../src/world/direction.ts";
import { along, layoutColumns, placeOnStreets } from "../src/world/lights.ts";
import { CityModel, groundAt } from "../src/world/model.ts";
import {
  coverAt,
  lightProgress,
  moveAt,
  type Plan,
  SPREAD,
  shotAt,
  sunsetDirection,
} from "../src/world/timeline.ts";

const DIR = "public/scenes/hong-kong-visitors";
const read = (file: string): unknown => JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));
const scene = Scene.parse(read("scene.json"));
const evidence = read("evidence.json") as Evidence[];
const sources = read("sources.json") as Source[];
const model = CityModel.parse(read("data/city-model.json"));
const layer = LayerData.parse(read("data/city.json"));
if (layer.kind !== "city") throw new Error("not a city");
const { opening } = layer;

type Step = NonNullable<Scene["layers"][number]["lights"]>[number];
const [cityRef] = scene.layers;
const steps: Step[] = cityRef?.lights ?? [];

/** What the validator says about the film with its city layer changed. */
function withCity(change: Record<string, unknown>, film: Partial<Scene> = {}) {
  const layers = [{ ...cityRef, ...change }] as Scene["layers"];
  return validateBundle({ scene: { ...scene, layers, ...film }, evidence, sources }).join("\n");
}
/** …with one of its light steps changed. */
const withStep = (index: number, change: Record<string, unknown>) =>
  withCity({ lights: steps.map((s, i) => (i === index ? { ...s, ...change } : s)) });
const splitAt = steps.findIndex((s) => s.show === "number" && s.parts);
const columnsAt = steps.findIndex((s) => s.show === "columns");

describe("rules for a city layer", () => {
  it("accepts the committed film", () => {
    expect(validateBundle({ scene, evidence, sources })).toEqual([]);
  });

  it("rejects lights that cite unknown evidence, or none", () => {
    expect(withStep(0, { cites: ["immd:nope"] })).toMatch(/cites unknown evidence/);
    expect(withStep(0, { cites: [] })).toMatch(/cites nothing/);
    const bare = { ...cityRef, lights: [{ ...steps[0], cites: [] }] };
    expect(Scene.safeParse({ ...scene, layers: [bare] }).success).toBe(false);
  });

  it("rejects a number that no cited evidence states", () => {
    expect(withStep(0, { value: 566 })).toMatch(/no cited evidence states the number 566/);
  });

  it("rejects parts and counted columns that don't add up", () => {
    const split = steps[splitAt];
    const cols = steps[columnsAt];
    if (split?.show !== "number" || cols?.show !== "columns") throw new Error("film changed");
    expect(withStep(splitAt, { parts: split.parts?.slice(1) })).toMatch(/parts don't add up/);
    expect(withStep(columnsAt, { columns: cols.columns.slice(1) })).toMatch(/columns don't add up/);
  });

  it("rejects steps out of order, and streets before the end", () => {
    expect(withStep(1, { t: scene.window.start })).toMatch(/out of order/);
    expect(withCity({ lights: [...steps].reverse() })).toMatch(/"streets" must be the last step/);
    expect(withCity({ lights: steps.slice(-1) })).toMatch(/no counted lights/);
  });

  it("rejects lights whose evidence lies outside the film's window", () => {
    const late = evidence.map((e) => ({ ...e, t: "2027-01-01T00:00:00Z" }));
    expect(validateBundle({ scene, evidence: late, sources }).join()).toMatch(
      /light step 1: cites .* outside the window/,
    );
  });

  it("never lets a film about deaths have lights, but allows it the city", () => {
    const grave = { title: "Fire in Hong Kong kills 12" };
    expect(withCity({}, grave)).toMatch(/no lights in a film where people died/);
    expect(withCity({ lights: undefined }, grave)).toBe("");
  });

  it("rejects lights on another kind of layer, and a city without a span", () => {
    expect(withCity({ kind: "places" })).toMatch(/only a city layer/);
    expect(withCity({ until: undefined })).toMatch(/needs "from" before "until"/);
    expect(withCity({ until: scene.window.start })).toMatch(/needs "from" before "until"/);
  });

  it("takes its model only from this site", () => {
    const { success } = LayerData.safeParse({ ...layer, model: "https://example.com/a.json" });
    expect(success).toBe(false);
  });
});

const start = ms(cityRef?.from ?? "");
const timed = steps.map((s) => ({ at: (ms(s.t) - start) / 1000, show: s.show }));
const plan: Plan = {
  length: (ms(cityRef?.until ?? "") - start) / 1000,
  leave: timed.at(-1)?.at ?? 0,
  dark: timed[1]?.at ?? 0,
  awake: timed.findLast((s, i) => s.show === "number" && i < splitAt)?.at ?? 0,
};

describe("the city's clock", () => {
  it("shows the globe before and after, and rests it in between", () => {
    expect(coverAt(999, 1000, 9000)).toEqual({ globe: true, city: false, veil: 0 });
    expect(coverAt(9000, 1000, 9000).city).toBe(false);
    expect(coverAt(5000, 1000, 9000)).toEqual({ globe: false, city: true, veil: 0 });
  });

  it("changes the picture only behind a closed cloud", () => {
    for (let t = 1000; t < 9000; t += 5) {
      const a = coverAt(t, 1000, 9000);
      const b = coverAt(t + 5, 1000, 9000);
      if (a.globe !== b.globe && a.city && b.city) {
        expect(a.veil).toBeGreaterThan(0.95);
        expect(b.veil).toBeGreaterThan(0.95);
      }
    }
  });

  it("has no cloud and no movement for people who asked for less motion", () => {
    expect(coverAt(1001, 1000, 9000, true)).toEqual({ globe: false, city: true, veil: 0 });
    expect(shotAt(2, plan, true)).toEqual(shotAt(50, plan, true));
    expect(shotAt(2, plan, true)).toMatchObject({ night: 1, flow: 0, gone: 0 });
    expect(moveAt(plan.leave + 0.01, timed, plan, true).u).toBe(1);
  });

  it("forms the pictures in order and settles each before the next", () => {
    expect(moveAt(0, timed, plan)).toEqual({ from: -1, to: -1, u: 1 });
    timed.forEach(({ at }, i) => {
      expect(moveAt(at, timed, plan)).toEqual({ from: i - 1, to: i, u: 0 });
      expect(moveAt((timed[i + 1]?.at ?? plan.length) - 1e-6, timed, plan).u).toBeCloseTo(1, 3);
    });
  });

  it("sets the sun in the west-south-west of Hong Kong in December", () => {
    const [east, south] = sunsetDirection(22.28, "2026-12-26");
    const azimuth = 180 + (Math.atan2(-east, south) * 180) / Math.PI;
    expect(azimuth).toBeCloseTo(244.7, 0);
    expect(sunsetDirection(80, "2026-12-26").every(Number.isFinite)).toBe(true);
  });
});

const timedSteps = steps.map((s, i) => ({ ...s, at: timed[i]?.at ?? 0 }));
const SCREENS = [
  ["390x844", 390 / 844],
  ["1440x900", 1440 / 900],
] as const;

/** A camera that follows the direction, as city.ts drives it. */
function filmed(aspect: number) {
  const frame = frameFor(aspect);
  const direction = createDirection(model.path, opening, timedSteps, plan, frame);
  const camera = new PerspectiveCamera(frame.fov, aspect, 3, 70_000);
  return {
    direction,
    camera,
    at(t: number) {
      const { eye, look, lean } = direction.pose(t);
      camera.position.copy(eye);
      camera.lookAt(look);
      camera.rotateZ(lean);
      camera.updateMatrixWorld();
      return camera;
    },
    /** A point of the row on screen: -1..1 both ways. */
    see(right: number, up: number) {
      return direction.middle
        .clone()
        .addScaledVector(direction.right, right)
        .setY(up)
        .project(camera);
    },
  };
}

describe("the camera", () => {
  for (const [name, aspect] of SCREENS) {
    const film = filmed(aspect);

    it(`never stands still, and never jumps, at ${name}`, () => {
      // How fast a point 500 m ahead crosses the picture, in picture heights a second.
      const speeds: number[] = [];
      for (let t = 0.5; t < plan.length - 0.2; t += 0.1) {
        film.at(t);
        const ahead = new Vector3(0, 0, -500).applyMatrix4(film.camera.matrixWorld);
        film.at(t + 0.1);
        const p = ahead.clone().project(film.camera);
        const closer = Math.abs(1 - 500 / ahead.distanceTo(film.camera.position));
        speeds.push((Math.hypot((p.x * aspect) / 2, p.y / 2) + closer) / 0.1);
      }
      // Averaged over a second, so a turning point is allowed but a halt is not.
      for (let i = 0; i + 10 <= speeds.length; i++) {
        const second = speeds.slice(i, i + 10).reduce((a, b) => a + b) / 10;
        expect(second, `second from ${(0.5 + i / 10).toFixed(1)} s`).toBeGreaterThan(0.03);
      }
      expect(Math.max(...speeds), "hectic").toBeLessThan(1.45);
    });

    it(`keeps each number whole while it is named, at ${name}`, () => {
      timedSteps.forEach((step, i) => {
        if (step.show !== "number") return;
        const end = timedSteps[i + 1]?.at ?? plan.length;
        const digits = step.value < 1000 ? 0.42 : 1;
        for (let u = 0.45; u <= 0.97; u += 0.04) {
          const t = step.at + (end - step.at) * u;
          film.at(t);
          const { width, lift } = film.direction.stage;
          for (const side of [-0.5, 0.5]) {
            const p = film.see(side * width * digits, lift(i));
            expect(Math.abs(p.x), `step ${i} at ${t.toFixed(1)} s`).toBeLessThan(1);
            expect(Math.abs(p.y), `step ${i} at ${t.toFixed(1)} s`).toBeLessThan(0.75);
          }
        }
      });
    });

    it(`shows the crossing that is being named, at ${name}`, () => {
      const step = timedSteps[columnsAt];
      if (step?.show !== "columns") throw new Error("film changed");
      const { width, tallest } = film.direction.stage;
      const list = layoutColumns(step, 1, width * ROW, aspect < 1, tallest(columnsAt));
      const end = timedSteps[columnsAt + 1]?.at ?? 0;
      for (const [i, u] of [
        [0, 0.2],
        [0, 0.36],
        [1, 0.48],
        [1, 0.55],
      ] as const) {
        film.at(step.at + (end - step.at) * u);
        const p = film.see(list[i]?.x ?? 0, list[i]?.height ?? 0);
        expect(Math.abs(p.x), `column ${i} at ${u}`).toBeLessThan(0.85);
        expect(p.y, `column ${i} at ${u}`).toBeLessThan(0.7);
        expect(p.y, `column ${i} at ${u}`).toBeGreaterThan(-0.3);
      }
    });
  }
});

describe("the lights", () => {
  it("spreads the departures over the time the shader is told", () => {
    expect(lightProgress(SPREAD, 1)).toBe(0);
    expect(lightProgress(1, 1)).toBe(1);
  });
});

describe("the committed model", () => {
  it("is under 400 KB on the wire", () => {
    expect(gzipSync(readFileSync(`${DIR}/data/city-model.json`)).length).toBeLessThan(400_000);
  });

  it("never flies through a building, or under the water", () => {
    const films = SCREENS.map(([, aspect]) => filmed(aspect));
    const hits: string[] = [];
    const boxes = model.buildings.map(([height, , [outline = []]]) => {
      const xs = outline.filter((_, i) => i % 2 === 0).map((v) => v / 2);
      const zs = outline.filter((_, i) => i % 2 === 1).map((v) => v / 2);
      const [w, e] = [Math.min(...xs), Math.max(...xs)];
      const [n, so] = [Math.min(...zs), Math.max(...zs)];
      return { height, outline, has: (x: number, z: number) => x > w && x < e && z > n && z < so };
    });
    for (let t = 0; t <= plan.length; t += 0.05) {
      for (const film of films) {
        const { x, y, z } = film.at(t).position;
        // Over water the grid still holds the harbour's edges: there only the sea counts.
        const wet = model.water.some((w) => inside(w[0] ?? [], x, z));
        if (y < (wet ? 12 : groundAt(model, x, z) + 12)) hits.push(`${t.toFixed(2)} s: ground`);
        for (const { height, outline, has } of boxes)
          if (has(x, z) && inside(outline, x, z) && y < groundAt(model, x, z) + height + 6)
            hits.push(`${t.toFixed(2)} s: ${height} m, at ${Math.round(y)}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("has a street on the ground of the model for every light", () => {
    const { street, drive, seed } = placeOnStreets(model, 541_312);
    expect(drive).toHaveLength(541_312 * 8);
    expect(seed).toHaveLength(541_312);
    expect(street.every((v) => Math.abs(v) < model.S / 2 + 10)).toBe(true);
  });

  it("drives along a street and stops at its end", () => {
    // 100 m east, then 50 m south, in half metres.
    const line = [0, 0, 200, 0, 200, 100];
    expect(along(line, 0, 10, 0, 0)).toEqual([10, 0]);
    expect(along(line, 0, 90, 30, 0)).toEqual([100, 20]);
    expect(along(line, 2, 10, -30, 0)).toEqual([80, 0]);
    expect(along(line, 0, 0, 999, 0)).toEqual([100, 50]);
    expect(along(line, 2, 0, -999, 0)).toEqual([0, 0]);
  });

  it("keeps a building without a mapped height low", () => {
    const flat = { ...model, h: model.h.map(() => 0) };
    const box = [0, 0, 40, 0, 40, 40, 0, 40];
    const [tile] = buildingTiles({ ...flat, buildings: [[0, 0, [box]]] });
    tile?.computeBoundingBox();
    expect(tile?.boundingBox?.max.y).toBe(4);
    expect(tile?.boundingBox?.getSize(new Vector3()).x).toBe(20);
  });
});

describe("columns", () => {
  const step = steps[columnsAt];
  if (step?.show !== "columns") throw new Error("film changed");

  it("draws heights to one scale and gives every counted light a place", () => {
    const wide = layoutColumns(step, 541_312, 600, false, 150);
    expect(wide).toHaveLength(step.columns.length);
    expect(wide.at(-1)?.end).toBe(541_312);
    const perTrip = wide.map((c) => c.height / c.value);
    for (const v of perTrip) expect(v).toBeCloseTo(perTrip[0] ?? 0, 9);
    let before = 0;
    for (const c of wide) {
      expect(c.end - before).toBe(c.value);
      before = c.end;
    }
  });

  it("joins the smallest on a phone without losing anyone", () => {
    const narrow = layoutColumns(step, 541_312, 300, true, 150);
    expect(narrow.map((c) => c.label).at(-1)).toBe("Others");
    expect(narrow).toHaveLength(5);
    expect(narrow.reduce((n, c) => n + c.value, 0)).toBe(541_312);
  });
});

describe("the traffic counts", () => {
  const head =
    "\uFEFFDate,Control Point,Arrival / Departure,Hong Kong Residents,Mainland Visitors,Other Visitors,Total,\r\n";

  it("adds up visitors, residents and crossings by day and direction", () => {
    const rows = parseTraffic(
      `${head}25-12-2026,Airport,Arrival,5,3,4,12,\r\n27-12-2026,Lo Wu,Arrival,1,2,0,3,\r\n27-12-2026,Lo Wu,Departure,9,1,1,11,\r\n28-12-2026,Lo Wu,Arrival,0,7,0,7,\r\n`,
    );
    const n = countTrips(rows);
    expect(n.years.at(-1)).toEqual({ year: 2026, value: 9 });
    expect(n).toMatchObject({ mainland: 5, other: 4, residentsOut: 9, toDate2026: 16 });
    expect(n.points).toEqual([
      ["Airport", 7],
      ["Lo Wu", 2],
    ]);
  });

  it("stops at a row that doesn't add up, or at new columns", () => {
    expect(() => parseTraffic(`${head}25-12-2026,Airport,Arrival,5,3,4,13,`)).toThrow(/add up/);
    expect(() => parseTraffic("Date,Point\n")).toThrow(/columns changed/);
  });
});

describe("the film's words", () => {
  it("stay on screen long enough to read, so the player never slows the film", () => {
    const own = planLength(filmPlan(scene));
    expect(planLength(planPace(scene, "normal"))).toBeCloseTo(own, -1);
    expect(own).toBeLessThan(65_000);
  });

  it("say only numbers that their own evidence states, or that follow from it", () => {
    // Worked out by the baker from the cited counts, which stops if one no longer holds.
    const derived = ["71", "29", "11", "54.9", "2021", "2020"];
    for (const beat of scene.beats) {
      const cited = evidence.filter((e) => beat.cites.includes(e.id));
      expect(cited).toHaveLength(beat.cites.length);
      for (const n of beat.text.match(/\d[\d,.]*\d|\d/g) ?? [])
        if (!derived.includes(n))
          expect(
            cited.map((e) => e.value),
            beat.text,
          ).toContain(Number(n.replaceAll(",", "")));
    }
  });
});

function inside(ring: readonly number[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi = 0, zi = 0, xj = 0, zj = 0] = [ring[i], ring[i + 1], ring[j], ring[j + 1]].map(
      (v) => (v ?? 0) / 2,
    );
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}
