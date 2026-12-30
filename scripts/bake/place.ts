// Bakes any place on Earth into one file the 3D engine draws (src/world/place.ts):
//   node scripts/bake/place.ts <id> <lat> <lon> [side in metres]
//
// Buildings, streets and water: © OpenStreetMap contributors (ODbL 1.0), through Protomaps
// (scripts/bake/protomaps.ts; its layers: https://docs.protomaps.com/basemaps/layers).
// Ground: Terrain Tiles (Tilezen joerd, AWS Open Data), the same as scripts/bake/terrain.ts.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { z } from "zod";
import {
  type PlaceArea,
  PlaceModel,
  type PlaceWay,
  UNKNOWN_HEIGHT,
} from "../../src/world/place-model.ts";
import { median, ROOT } from "./lib.ts";
import { decodePng, type Image } from "./png.ts";
import { download, MAP_ZOOM, type MapTile, mapTiles, PLACE_CACHE } from "./protomaps.ts";
import { mercatorPixel, terrariumHeight } from "./terrain.ts";
import { type Feature, outlines, type Point, readVectorTile } from "./vector-tile.ts";

const EARTH = 40_075_016.686;
const GROUND_ZOOM = 13;
const TILE = 256;
/** Points along one side of the ground grid. */
const G = 141;
const MAX_GZIP = 700 * 1024;
/** Sheds and kiosks under this many square metres can't be seen and cost space. */
const SMALLEST = 12;

/** The few properties used here. Anything else in a feature is dropped. */
const Properties = z.object({
  kind: z.string().catch(""),
  kind_detail: z.string().catch(""),
  height: z.number().positive().catch(UNKNOWN_HEIGHT),
  min_height: z.number().nonnegative().catch(0),
  is_bridge: z.boolean().catch(false),
  is_tunnel: z.boolean().catch(false),
});
type Properties = z.infer<typeof Properties>;

export interface Square {
  lat: number;
  lon: number;
  side: number;
}

/** Where the square's middle is, in tiles, and how many metres a tile measures there. */
function middle({ lat, lon }: Square, zoom: number) {
  const { x, y } = mercatorPixel(lon, lat, zoom);
  const metres = (EARTH * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
  return { x: x / TILE, y: y / TILE, metres };
}

/** The map tiles that touch the square. */
export function tilesFor(square: Square, zoom = MAP_ZOOM): Point[] {
  const m = middle(square, zoom);
  const reach = square.side / 2 / m.metres;
  const out: Point[] = [];
  for (let x = Math.floor(m.x - reach); x <= m.x + reach; x++)
    for (let y = Math.floor(m.y - reach); y <= m.y + reach; y++) out.push([x, y]);
  return out;
}

/** Cuts a ring to a square, one side after the other (Sutherland and Hodgman). */
export function clipRing(ring: Point[], low: number, high: number): Point[] {
  let out = ring;
  const sides = [
    [0, low, 1],
    [0, high, -1],
    [1, low, 1],
    [1, high, -1],
  ] as const;
  for (const [axis, edge, sign] of sides) {
    const kept: Point[] = [];
    out.forEach((p, i) => {
      const q = out[(i + 1) % out.length] ?? p;
      const inside = (p[axis] - edge) * sign >= 0;
      if (inside) kept.push(p);
      if (inside === (q[axis] - edge) * sign >= 0) return;
      const t = (edge - p[axis]) / (q[axis] - p[axis]);
      const cut: Point = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
      cut[axis] = edge;
      kept.push(cut);
    });
    out = kept;
  }
  return out;
}

/** Whether a line may come into the square: both its ends can be outside. */
function reaches(line: readonly Point[], half: number): boolean {
  return ([0, 1] as const).every(
    (axis) =>
      Math.min(...line.map((p) => p[axis])) < half && Math.max(...line.map((p) => p[axis])) > -half,
  );
}

/** Whole half metres, without points that fall on the one before. */
export function halfMetres(line: readonly Point[]): number[] {
  const out: number[] = [];
  for (const [x, z] of line) {
    // "+ 0" turns -0 into 0.
    const a = Math.round(x * 2) + 0;
    const b = Math.round(z * 2) + 0;
    if (out.at(-2) !== a || out.at(-1) !== b) out.push(a, b);
  }
  return out;
}

type AreaKind = "green" | "wood" | "sand" | "water";

const LAND: Record<string, AreaKind> = {
  cemetery: "green",
  dog_park: "green",
  garden: "green",
  golf_course: "green",
  grass: "green",
  grassland: "green",
  meadow: "green",
  park: "green",
  pitch: "green",
  playground: "green",
  recreation_ground: "green",
  village_green: "green",
  forest: "wood",
  wood: "wood",
  beach: "sand",
  sand: "sand",
};

/** "other" is a street that is neither big nor a driveway; undefined isn't drawn. */
export function roadClass(kind: string, detail: string): string | undefined {
  if (kind !== "highway" && kind !== "major_road" && kind !== "minor_road") return undefined;
  // A slip road is much narrower than the motorway it belongs to.
  if (detail.endsWith("_link")) return "tertiary";
  if (["motorway", "trunk", "primary", "secondary", "tertiary", "service"].includes(detail))
    return detail;
  return "minor";
}

/** Twice the signed area of a flat ring in half metres is eight times that in square metres. */
function squareMetres(ring: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length;
    sum += (ring[i] ?? 0) * (ring[j + 1] ?? 0) - (ring[j] ?? 0) * (ring[i + 1] ?? 0);
  }
  return Math.abs(sum) / 8;
}

function holds(ring: readonly number[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length;
    const [ax = 0, az = 0, bx = 0, bz = 0] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
  }
  return inside;
}

interface Building {
  part: boolean;
  height: number;
  from: number;
  pieces: PlaceArea[];
  area: number;
  /** Square metres of its parts that stand on the ground. */
  parts: number;
}

/** Joins the pieces of buildings, and leaves out an outline whose parts are mapped one by one. */
export class Buildings {
  private readonly all = new Map<number, Building>();

  /** Everything of one tile. */
  add(found: { id: number; p: Properties; areas: PlaceArea[] }[]) {
    const here = found.map(({ id, p, areas }) => {
      let b = this.all.get(id);
      if (!b) {
        const height = Math.round(p.height * 10) / 10;
        const from = Math.round(p.min_height);
        b = { part: p.kind === "building_part", height, from, pieces: [], area: 0, parts: 0 };
        this.all.set(id, b);
      }
      b.pieces.push(...areas);
      for (const [ring = []] of areas) b.area += squareMetres(ring);
      return { b, areas };
    });
    const whole = here.filter(({ b }) => !b.part);
    for (const { b, areas } of here) {
      if (!b.part || b.from > 0) continue;
      for (const [ring = []] of areas) {
        const points = ring.length / 2;
        const x = ring.reduce((sum, v, i) => (i % 2 ? sum : sum + v), 0) / points;
        const z = ring.reduce((sum, v, i) => (i % 2 ? sum + v : sum), 0) / points;
        const on = whole.find((w) => w.areas.some(([outline = []]) => holds(outline, x, z)));
        if (on) on.b.parts += squareMetres(ring);
      }
    }
  }

  list(): PlaceModel["buildings"] {
    return [...this.all.values()]
      .filter((b) => b.area >= SMALLEST && b.parts < b.area * 0.5)
      .map((b) => [b.height, Math.min(b.from, b.height), b.pieces]);
  }
}

type Shapes = Pick<PlaceModel, "buildings" | "roads" | "rails" | "runways" | AreaKind>;

/** Everything drawn, from the tiles, in half metres from the square's middle. */
export function readShapes(square: Square, tiles: MapTile[]): Shapes {
  const buildings = new Buildings();
  const out: Omit<Shapes, "buildings"> = {
    water: [],
    green: [],
    wood: [],
    sand: [],
    roads: [],
    rails: [],
    runways: [],
  };
  const m = middle(square, MAP_ZOOM);
  const half = square.side / 2;
  for (const { at, bytes } of tiles) {
    for (const { extent, name, features } of readVectorTile(bytes)) {
      const metres = ([x, y]: Point): Point => [
        (at[0] + x / extent - m.x) * m.metres,
        (at[1] + y / extent - m.y) * m.metres,
      ];
      const areas = ({ parts }: Feature): PlaceArea[] =>
        outlines(parts)
          .map((area) =>
            area
              // Tiles overlap a little: cut at the tile's own edge first, or edges come out double.
              .map((ring) => clipRing(clipRing(ring, 0, extent).map(metres), -half, half))
              .map(halfMetres)
              .filter((ring) => ring.length >= 6),
          )
          .filter((area) => area.length > 0);
      const ways = ({ parts }: Feature, kind: string, bridge: boolean): PlaceWay[] =>
        parts
          .map((line) => line.map(metres))
          .filter((line) => reaches(line, half))
          .map((line) => [kind, bridge ? "bridge" : "", halfMetres(line)]);

      const read = features.map((f) => ({ f, p: Properties.parse(f.properties) }));
      if (name === "buildings")
        buildings.add(
          read
            .filter(({ f }) => f.type === "polygon")
            .map(({ f, p }) => ({ id: f.id, p, areas: areas(f) }))
            .filter((b) => b.areas.length > 0),
        );
      for (const { f, p } of read) {
        if (f.type === "polygon" && name === "water") {
          if (p.kind !== "swimming_pool" && p.kind !== "fountain") out.water.push(...areas(f));
        } else if (f.type === "polygon" && name === "landuse") {
          const kind = LAND[p.kind];
          if (kind) out[kind].push(...areas(f));
        } else if (f.type === "line" && name === "roads" && !p.is_tunnel) {
          if (p.kind === "aeroway") out.runways.push(...ways(f, p.kind_detail, p.is_bridge));
          else if (p.kind === "rail") {
            if (!["disused", "subway"].includes(p.kind_detail))
              out.rails.push(...ways(f, p.kind_detail, p.is_bridge));
          } else {
            const kind = roadClass(p.kind, p.kind_detail);
            if (kind) out.roads.push(...ways(f, kind, p.is_bridge));
          }
        }
      }
    }
  }
  return { buildings: buildings.list(), ...out };
}

/** Each value from the known ones around it, `reach` steps to every side. */
function around(
  grid: readonly number[],
  size: number,
  reach: number,
  pick: (near: number[]) => number,
): number[] {
  return grid.map((_, k) => {
    const col = k % size;
    const row = Math.floor(k / size);
    const near: number[] = [];
    for (let j = Math.max(0, row - reach); j <= Math.min(size - 1, row + reach); j++)
      for (let i = Math.max(0, col - reach); i <= Math.min(size - 1, col + reach); i++) {
        const v = grid[j * size + i] ?? Number.NaN;
        if (!Number.isNaN(v)) near.push(v);
      }
    return near.length > 0 ? pick(near) : Number.NaN;
  });
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/**
 * Calm ground from raw heights. The source is partly a surface model that still has buildings in
 * it: taking the lowest, then the highest neighbour takes narrow bumps away; two means smooth the
 * rest.
 */
export function calmGround(raw: readonly number[], size: number): { h: number[]; filled: number } {
  // Broken patches in the source read as deep pits. Only land that really lies that low,
  // such as the shore of the Dead Sea, may go below 60 metres under the sea.
  const low = (median([...raw]) ?? 0) < -20;
  const clean = raw.map((v) => (v < -60 && !low ? Number.NaN : v));
  let h = around(clean, size, 1, (near) => Math.min(...near));
  h = around(h, size, 1, (near) => Math.max(...near));
  h = around(around(h, size, 2, mean), size, 1, mean);
  return {
    h: h.map((v) => (Number.isNaN(v) ? 0 : Math.round(v * 10) / 10 + 0)),
    filled: clean.filter(Number.isNaN).length,
  };
}

async function readGround(square: Square): Promise<number[]> {
  const m = middle(square, GROUND_ZOOM);
  const tiles = new Map<string, Image>();
  const raw: number[] = [];
  // The pixel of the whole Earth that step `i` of the grid falls on.
  const pixel = (origin: number, i: number) =>
    Math.round((origin + ((i / (G - 1) - 0.5) * square.side) / m.metres) * TILE - 0.5);
  for (let row = 0; row < G; row++)
    for (let col = 0; col < G; col++) {
      const px = pixel(m.x, col);
      const py = pixel(m.y, row);
      const tx = Math.floor(px / TILE);
      const ty = Math.floor(py / TILE);
      const key = `${GROUND_ZOOM}-${tx}-${ty}.png`;
      let image = tiles.get(key);
      if (!image) {
        const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${GROUND_ZOOM}/${tx}/${ty}.png`;
        image = decodePng(await download(url, join(PLACE_CACHE, "ground", key)));
        tiles.set(key, image);
      }
      const i = ((py - ty * TILE) * image.width + (px - tx * TILE)) * image.channels;
      const [r = 0, g = 0, b = 0] = image.data.subarray(i, i + 3);
      raw.push(terrariumHeight(r, g, b));
    }
  return raw;
}

export async function bakePlace(id: string, square: Square): Promise<PlaceModel> {
  const map = await mapTiles(tilesFor(square));
  const shapes = readShapes(square, map.tiles);
  const { h, filled } = calmGround(await readGround(square), G);
  return PlaceModel.parse({
    id,
    lat: square.lat,
    lon: square.lon,
    S: square.side,
    mapDate: map.date,
    estimatedHeights: shapes.buildings.filter(([height]) => height === UNKNOWN_HEIGHT).length,
    ...shapes,
    G,
    h,
    filledGround: filled,
  });
}

const Arguments = z.tuple([
  z.string().regex(/^[a-z0-9-]+$/),
  z.coerce.number().min(-85).max(85),
  z.coerce.number().min(-180).max(180),
  z.coerce.number().min(1000).max(6000).default(4200),
]);

if (import.meta.main) {
  const args = Arguments.safeParse(process.argv.slice(2));
  if (!args.success) {
    console.error("node scripts/bake/place.ts <id> <lat> <lon> [side in metres, 1000 to 6000]");
    process.exit(1);
  }
  const [id, lat, lon, side] = args.data;
  const model = await bakePlace(id, { lat, lon, side });
  const text = JSON.stringify(model);
  const zipped = gzipSync(text).length;
  console.log(
    `${id}: ${Math.round(zipped / 1024)} KB gzipped, ${model.buildings.length} buildings ` +
      `(${model.estimatedHeights} without a height), ${model.roads.length} roads, ` +
      `${model.filledGround} holes in the ground filled, map of ${model.mapDate}`,
  );
  if (zipped > MAX_GZIP) throw new Error("over 700 KB gzipped: choose a smaller side");
  const file = join(ROOT, "public", "places", `${id}.json`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
}
