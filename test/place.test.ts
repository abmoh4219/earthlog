import { readdirSync, readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { Buildings, calmGround, clipRing, readShapes, roadClass } from "../scripts/bake/place.ts";
import { openArchive, tileId } from "../scripts/bake/pmtiles.ts";
import { newestBuild } from "../scripts/bake/protomaps.ts";
import { type Point, readVectorTile } from "../scripts/bake/vector-tile.ts";
import { type Block, buildBlocks, guessHeight } from "../src/world/place-buildings.ts";
import { stepsAlong } from "../src/world/place-ground.ts";
import { lightFor, sunAt } from "../src/world/place-light.ts";
import { PlaceModel } from "../src/world/place-model.ts";

// One zoom 15 tile of Tucson's airport, cut from Protomaps' build of 30 December 2026.
// © OpenStreetMap contributors, ODbL 1.0.
const AT: Point = [6286, 13294];
const tile = gunzipSync(
  readFileSync(`${import.meta.dirname}/fixtures/protomaps-2026-12-30-15-6286-13294.mvt.gz`),
);
const middle = {
  lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (AT[1] + 0.5)) / 2 ** 15))) * 180) / Math.PI,
  lon: ((AT[0] + 0.5) / 2 ** 15) * 360 - 180,
};

/** A square of half metres around a point, 10 m to a side unless told otherwise. */
const box = (x: number, z: number, side = 10) => {
  const [a, b, c, d] = [x - side / 2, z - side / 2, x + side / 2, z + side / 2].map((v) => v * 2);
  return [a, b, c, b, c, d, a, d] as number[];
};
const model = (over: Partial<PlaceModel> = {}): PlaceModel => ({
  id: "test",
  lat: 0,
  lon: 0,
  S: 1000,
  mapDate: "2026-12-30",
  buildings: [],
  estimatedHeights: 0,
  water: [],
  green: [],
  wood: [],
  sand: [],
  roads: [],
  rails: [],
  runways: [],
  G: 2,
  h: [0, 0, 0, 0],
  filledGround: 0,
  ...over,
});

describe("the sun over a place", () => {
  // Reference values worked out with the full formulas of NOAA's solar calculator (without
  // refraction), not with the code under test.
  it.each([
    ["New York, winter dawn", "2026-12-30T12:04:00Z", 40.7489, -73.968, -3.43, 117.91],
    ["Ulaanbaatar, midsummer", "2026-06-21T03:00:00Z", 47.9229, 106.8945, 56.65, 127.11],
    ["Cape Town, equinox", "2026-03-20T15:00:00Z", -33.87, 18.4, 23.3, 286.81],
  ])("%s", (_, at, lat, lon, altitude, azimuth) => {
    const sun = sunAt(Date.parse(at), lat, lon);
    expect(Math.abs(sun.altitude - altitude)).toBeLessThan(0.1);
    expect(Math.abs(sun.azimuth - azimuth)).toBeLessThan(0.1);
  });

  it("turns the lamps on at night and off by day", () => {
    expect(lightFor({ altitude: 30, azimuth: 180 }, false).night).toBe(0);
    expect(lightFor({ altitude: -20, azimuth: 0 }, false).night).toBe(1);
  });

  it("puts the noon sun in the south, up", () => {
    const [x, y, z] = lightFor({ altitude: 45, azimuth: 180 }, false).sun;
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(Math.SQRT1_2);
    expect(z).toBeCloseTo(Math.SQRT1_2);
  });

  it("is calmer and less coloured where people died", () => {
    const [plain, grave] = [false, true].map((g) => lightFor({ altitude: 5, azimuth: 120 }, g));
    const spread = (c = [0, 0, 0]) => Math.max(...c) - Math.min(...c);
    expect(grave?.lamp.strength).toBeLessThan(plain?.lamp.strength ?? 0);
    expect(spread(grave?.haze)).toBeLessThan(spread(plain?.haze));
    expect(grave?.grey).toBeGreaterThan(0);
  });
});

describe("the map archive", () => {
  it("numbers tiles as the specification does", () => {
    // The examples in the PMTiles specification, version 3, "Tile ID".
    expect(tileId(0, 0, 0)).toBe(0);
    expect([tileId(1, 0, 0), tileId(1, 0, 1), tileId(1, 1, 1), tileId(1, 1, 0)]).toEqual([
      1, 2, 3, 4,
    ]);
    expect(tileId(2, 0, 0)).toBe(5);
    expect(tileId(12, 3423, 1763)).toBe(19078479);
  });

  const varint = (n: number): number[] => (n < 128 ? [n] : [(n % 128) + 128, ...varint(n >> 7)]);
  /** Columns: how many, ids as steps, runs, lengths, offsets plus one. */
  const directory = (...columns: number[][]) =>
    gzipSync(Uint8Array.from([columns[0]?.length ?? 0, ...columns.flat()].flatMap(varint)));
  const archive = () => {
    const leaf = directory([1, 1], [1, 2], [23, 23], [1, 24]);
    const root = directory([1], [0], [leaf.length], [1]);
    const tiles = ["one", "two"].map((t) => gzipSync(t));
    const data = Buffer.concat(tiles);
    const header = Buffer.alloc(127);
    header.write("PMTiles");
    header[7] = 3;
    const set = (at: number, n: number) => header.writeBigUInt64LE(BigInt(n), at);
    set(8, 127);
    set(16, root.length);
    set(40, 127 + root.length);
    set(56, 127 + root.length + leaf.length);
    header.set([2, 2, 1, 0, 15], 97);
    return { all: Buffer.concat([header, root, leaf, data]), sizes: tiles.map((t) => t.length) };
  };

  it("finds a tile through a further directory, and one that repeats", async () => {
    const { all, sizes } = archive();
    expect(sizes).toEqual([23, 23]);
    const { tile: get, maxZoom } = await openArchive(async (offset, length) =>
      all.subarray(offset, offset + length),
    );
    const read = async (x: number, y: number) => {
      const bytes = await get(1, x, y);
      return bytes && new TextDecoder().decode(bytes);
    };
    expect(maxZoom).toBe(15);
    expect(await read(0, 0)).toBe("one");
    expect(await read(0, 1)).toBe("two");
    expect(await read(1, 1)).toBe("two");
    expect(await read(1, 0)).toBeUndefined();
  });

  it("refuses anything else", async () => {
    await expect(openArchive(async () => new Uint8Array(127))).rejects.toThrow(/not a PMTiles/);
  });

  it("takes the newest build of the known version", () => {
    const list = [
      { key: "20261229.pmtiles", version: "4.15.2" },
      { key: "20261230.pmtiles", version: "4.15.2" },
      { key: "20261231.pmtiles", version: "5.0.0" },
    ];
    expect(newestBuild(list)).toEqual({ key: "20261230.pmtiles", date: "2026-12-30" });
    expect(() => newestBuild([])).toThrow();
    expect(() => newestBuild([{ key: "../x", version: "4.0.0" }])).toThrow();
  });
});

describe("a recorded map tile", () => {
  it("reads layers, properties and shapes", () => {
    const layers = readVectorTile(tile);
    const buildings = layers.find((l) => l.name === "buildings")?.features ?? [];
    const polygons = buildings.filter((f) => f.type === "polygon");
    expect(polygons).toHaveLength(17);
    expect(polygons.filter((f) => typeof f.properties.height === "number")).toHaveLength(1);
    expect(polygons.every((f) => f.id > 0 && f.parts.every((ring) => ring.length > 2))).toBe(true);
  });

  it("refuses a file that is cut off", () => {
    expect(() => readVectorTile(tile.subarray(0, 3000))).toThrow(/cut off/);
  });

  it("becomes an airport: buildings, taxiways and a runway, all inside the square", () => {
    const shapes = readShapes({ ...middle, side: 1000 }, [{ at: AT, bytes: tile }]);
    expect(shapes.buildings.length).toBeGreaterThan(10);
    expect(new Set(shapes.runways.map(([kind]) => kind))).toEqual(new Set(["runway", "taxiway"]));
    const xs = shapes.buildings.flatMap(([, , pieces]) => pieces.flat(2));
    expect(Math.max(...xs.map(Math.abs))).toBeLessThanOrEqual(1000);
  });
});

describe("baking", () => {
  it("cuts a ring at the edge", () => {
    const ring: Point[] = [
      [-5, 2],
      [5, 2],
      [5, 8],
      [-5, 8],
    ];
    const cut = clipRing(ring, 0, 6);
    expect(cut).toHaveLength(4);
    expect(cut.flat().every((v) => v >= 0 && v <= 6)).toBe(true);
    expect(clipRing(ring, 20, 30)).toEqual([]);
  });

  const p = (kind: string, height: number, min_height = 0) => ({
    kind,
    kind_detail: "",
    height,
    min_height,
    is_bridge: false,
    is_tunnel: false,
  });

  it("joins the pieces of one building from two tiles", () => {
    const b = new Buildings();
    b.add([{ id: 7, p: p("building", 20), areas: [[box(0, 0)]] }]);
    b.add([{ id: 7, p: p("building", 20), areas: [[box(10, 0)]] }]);
    expect(b.list()).toEqual([[20, 0, [[box(0, 0)], [box(10, 0)]]]]);
  });

  it("draws a building's mapped parts instead of its outline, but not for one small part", () => {
    const b = new Buildings();
    b.add([
      { id: 1, p: p("building", 90), areas: [[box(0, 0, 20)]] },
      { id: 2, p: p("building_part", 30), areas: [[box(0, 0, 18)]] },
      { id: 3, p: p("building_part", 90, 30), areas: [[box(0, 0, 8)]] },
      { id: 4, p: p("building", 12), areas: [[box(100, 0, 20)]] },
      { id: 5, p: p("building_part", 15), areas: [[box(100, 0, 5)]] },
    ]);
    expect(b.list().map(([height, from]) => [height, from])).toEqual([
      [30, 0],
      [90, 30],
      [12, 0],
      [15, 0],
    ]);
  });

  it("knows which roads to draw", () => {
    expect(roadClass("highway", "motorway")).toBe("motorway");
    expect(roadClass("highway", "motorway_link")).toBe("tertiary");
    expect(roadClass("minor_road", "residential")).toBe("minor");
    expect(roadClass("path", "footway")).toBeUndefined();
    expect(roadClass("ferry", "")).toBeUndefined();
  });

  it("fills pits in the ground and counts them, but keeps land that lies that low", () => {
    const flat = new Array(49).fill(10);
    const pit = flat.with(24, -400);
    expect(calmGround(pit, 7)).toEqual({ h: flat, filled: 1 });
    const low = new Array(49).fill(-420);
    expect(calmGround(low, 7)).toEqual({ h: low, filled: 0 });
  });

  it("takes a building out of the ground, but not a hill", () => {
    const bump = new Array(81).fill(10).with(40, 60);
    expect(calmGround(bump, 9).h).toEqual(new Array(81).fill(10));
    const hill = Array.from({ length: 81 }, (_, k) => (k % 9) * 10);
    expect(calmGround(hill, 9).h[40]).toBeCloseTo(40);
  });
});

describe("the place file", () => {
  const good = model({ buildings: [[0, 0, [[box(0, 0)]]]], estimatedHeights: 1 });
  it("accepts a good one", () => {
    expect(PlaceModel.safeParse(good).success).toBe(true);
  });
  it.each<[string, Partial<PlaceModel>]>([
    ["a wrong count of estimated heights", { estimatedHeights: 0 }],
    ["a hole in the ground grid", { h: [0, 0, 0] }],
    ["half a point", { water: [[[1, 2, 3]]] }],
    ["a building without a shape", { buildings: [[0, 0, []]] }],
    ["an id that isn't a file name", { id: "../x" }],
    ["a day that doesn't exist", { mapDate: "2026-02-31" }],
  ])("refuses %s", (_, over) => {
    expect(PlaceModel.safeParse({ ...good, ...over }).success).toBe(false);
  });

  const folder = `${import.meta.dirname}/../public/places`;
  it.each(readdirSync(folder))("%s is valid and under 700 KB", (name) => {
    const bytes = readFileSync(`${folder}/${name}`);
    const place = PlaceModel.parse(JSON.parse(bytes.toString()));
    expect(`${place.id}.json`).toBe(name);
    expect(gzipSync(bytes).length).toBeLessThan(700 * 1024);
  });
});

describe("walls and roofs", () => {
  /** Volume inside the triangles; right only when every one of them faces outwards. */
  const volume = ({ position: p }: Block) => {
    let sum = 0;
    for (let i = 0; i < p.length; i += 9) {
      const [ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0, cz = 0] = p.slice(
        i,
        i + 9,
      );
      sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    return sum / 6;
  };
  const turned = (ring: number[]) => {
    const out: number[] = [];
    for (let i = ring.length - 2; i >= 0; i -= 2) out.push(ring[i] ?? 0, ring[i + 1] ?? 0);
    return out;
  };

  // The base has no floor; standing on height 0 its missing triangles would add nothing.
  it.each([
    ["one way round", box(0, 0)],
    ["the other way round", turned(box(0, 0))],
  ])("face outwards, drawn %s", (_, ring) => {
    const [block] = buildBlocks(model({ buildings: [[20, 0, [[ring]]]] }), 10);
    // 100 square metres, 20 metres high; the walls go 3 metres into the ground.
    const roof = block?.position.filter((_, i) => i % 3 === 1).filter((y) => y === 20);
    expect(roof?.length).toBeGreaterThan(0);
    expect(block && volume(block)).toBeCloseTo(100 * 20 + (100 * 3 * 2) / 3);
  });

  it("face the courtyard too", () => {
    const [block] = buildBlocks(
      model({ buildings: [[20, 0, [[box(0, 0, 20), box(0, 0, 10)]]]] }),
      10,
    );
    const { position = [], normal = [] } = block ?? {};
    let court = 0;
    for (let i = 0; i < position.length; i += 3) {
      const [x = 0, z = 0, nx = 0, nz = 0] = [
        position[i],
        position[i + 2],
        normal[i],
        normal[i + 2],
      ];
      if (Math.abs(x) > 5 || Math.abs(z) > 5 || normal[i + 1] === 1) continue;
      court++;
      expect(x * nx + z * nz).toBeLessThan(0);
    }
    expect(court).toBe(24);
  });

  it("use the mapped height, and guess only without one", () => {
    const heights = (mapped: number) =>
      buildBlocks(model({ buildings: [[mapped, 0, [[box(0, 0, 30)]]]] }), 12)[0]?.face[2];
    expect(heights(44)).toBe(44);
    expect(heights(0)).toBe(guessHeight(12, 900, 0));
    expect(guessHeight(12, 900, 0.5)).toBeGreaterThan(guessHeight(12, 20, 0.5));
  });

  it("stand on the ground", () => {
    const [block] = buildBlocks(
      model({ h: [50, 50, 50, 50], buildings: [[20, 0, [[box(0, 0)]]]] }),
      10,
    );
    const ys = block?.position.filter((_, i) => i % 3 === 1) ?? [];
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([47, 70]);
  });
});

describe("lamps along a street", () => {
  it("keep their distance round a corner", () => {
    // 10 m east, then 10 m south, in half metres; a lamp every 4 m.
    const lamps = [...stepsAlong([0, 0, 20, 0, 20, 20], 4)];
    expect(lamps.map(({ x, z }) => [x, z])).toEqual([
      [0, 0],
      [4, 0],
      [8, 0],
      [10, 2],
      [10, 6],
    ]);
  });
  it("skip points that fall together", () => {
    expect([...stepsAlong([0, 0, 0, 0], 4)]).toEqual([]);
  });
});
