// Bakes one picture per country: its flag, cut to the shape of the country, for the globe.
//   node scripts/flags.ts            every country
//   node scripts/flags.ts CU LY      only these
//   node scripts/flags.ts --sheet    also writes .cache/flags/sheet-*.png, to look at them all
// Run by hand when borders or flags change; never part of the nightly job.
//
// Out: public/geo/flags/<CODE>.webp (plain lon/lat box, transparent outside the country) and
// <CODE>.json (box, outline, coast). Shapes: Natural Earth 1:10m, public domain. Flags:
// hampusborgos/country-flags, public domain. Both are pinned to a commit and cached.
//
// Ground in src/scene/disputed.json is cut out of every flag, for every side alike.
import { existsSync, readdirSync, statSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { z } from "zod";
import type { FlagShape } from "../src/scene/flag.ts";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "public", "geo", "flags");
const CACHE = join(ROOT, ".cache", "flags");
const NE = "nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson";
const FLAGS = "hampusborgos/country-flags/c09927e63705529bbf59ca6684cd9b23225dddad";
const D = Math.PI / 180;

/** The part of sharp used here. It comes with Next.js, so it is no dependency of our own. */
interface Sharp {
  metadata(): Promise<{ width?: number; height?: number }>;
  resize(o: { width?: number; height?: number; fit?: "inside" | "fill" }): Sharp;
  rotate(deg: number): Sharp;
  png(): Sharp;
  webp(o: { quality: number; alphaQuality: number; effort: number }): Sharp;
  ensureAlpha(): Sharp;
  extractChannel(c: number): Sharp;
  composite(l: { input: Buffer; left: number; top: number }[]): Sharp;
  raw(): Sharp;
  toBuffer(): Promise<Buffer>;
}
type SharpInput = Buffer | string;
type SharpNew = {
  create: { width: number; height: number; channels: 4; background: string };
};
type SharpFn = (
  input: SharpInput | SharpNew,
  o?: { density?: number; unlimited?: boolean; limitInputPixels?: boolean },
) => Sharp;
export const sharp: SharpFn = createRequire(
  createRequire(import.meta.url).resolve("next/package.json"),
)("sharp");

type Pt = [number, number];
/** Outer ring, then holes. */
type Poly = Pt[][];

const Geometry = z.union([
  z.object({ type: z.literal("Polygon"), coordinates: z.array(z.array(z.array(z.number()))) }),
  z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z.array(z.array(z.array(z.array(z.number())))),
  }),
]);
const Shapes = z.object({
  features: z.array(
    z.object({ properties: z.record(z.string(), z.unknown()), geometry: Geometry.nullable() }),
  ),
});
export const Disputed = z.object({
  about: z.string(),
  areas: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      reason: z.string().min(10),
      source: z.url(),
      /** Names (BRK_NAME) in Natural Earth's disputed-areas file. */
      naturalEarth: z.array(z.string()),
      /** Whole regions (name_en in its 1:10m states file), where that file has no fair line. */
      regions: z.array(z.string()).optional(),
      /** [lon, lat, km] where Natural Earth has nothing. */
      circles: z.array(z.tuple([z.number(), z.number(), z.number()])).optional(),
      /** Codes that lie wholly on disputed ground: no flag and no border. */
      countries: z.array(z.string().length(2)).optional(),
      /** Places inside it, checked against every picture by the tests. */
      points: z.array(z.tuple([z.number(), z.number()])).min(1),
    }),
  ),
  leftOut: z.array(z.object({ names: z.array(z.string()), reason: z.string() })),
});

/** Countries that get no picture for another reason than disputed ground. */
export const NO_FLAG: Record<string, string> = {
  AQ: "Antarctica belongs to no country (Antarctic Treaty).",
  BZ: "Guatemala claims the south of Belize, and we have no line we trust for that claim.",
};

async function download(repoPath: string): Promise<Buffer> {
  const file = join(CACHE, repoPath.replaceAll("/", "_"));
  if (existsSync(file)) return readFile(file);
  const res = await fetch(`https://raw.githubusercontent.com/${repoPath}`);
  if (!res.ok) throw new Error(`${res.status} ${repoPath}`);
  const body = Buffer.from(await res.arrayBuffer());
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, body);
  return body;
}
async function shapes(name: string) {
  const { features } = Shapes.parse(
    JSON.parse((await download(`${NE}/${name}.geojson`)).toString()),
  );
  return features.flatMap(({ properties, geometry }) => {
    if (!geometry) return [];
    const polys = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    const text = (k: string) => String(properties[k] ?? "").replace(/^\uFEFF/, "");
    return [{ text, polys: polys as Poly[] }];
  });
}

// ── Geometry ──────────────────────────────────────────────────────────────────
type Box = [number, number, number, number];
const outer = (p: Poly): Pt[] => p[0] ?? [];
function boxOf(polys: Poly[]): Box {
  const b: Box = [1e9, 1e9, -1e9, -1e9];
  for (const p of polys)
    for (const [x, y] of outer(p)) {
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], y);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], y);
    }
  return b;
}
function area(ring: Pt[]): number {
  let a = 0;
  ring.forEach(([x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length] ?? [0, 0];
    a += x * ny - nx * y;
  });
  return Math.abs(a / 2) * Math.cos((ring[0]?.[1] ?? 0) * D);
}
/** Kilometres between the boxes of two polygons. */
function gap(a: Poly, b: Poly): number {
  const A = boxOf([a]);
  const B = boxOf([b]);
  const cos = Math.cos(A[1] * D);
  return (
    111 *
    Math.hypot(Math.max(0, A[0] - B[2], B[0] - A[2]) * cos, Math.max(0, A[1] - B[3], B[1] - A[3]))
  );
}
const shift = (p: Poly, by: number): Poly => p.map((r) => r.map(([x, y]): Pt => [x + by, y]));
/** Moved a whole turn if that brings it nearer: Chukotka joins Russia over the date line. */
function beside(p: Poly, main: Poly): Poly {
  const mid = (q: Poly) => {
    const b = boxOf([q]);
    return (b[0] + b[2]) / 2;
  };
  const turns = Math.round((mid(main) - mid(p)) / 360) * 360;
  return turns ? shift(p, turns) : p;
}
/** Douglas-Peucker on a closed ring, tolerance in degrees of latitude. */
function simplify(p: Pt[], tol: number): Pt[] {
  if (p.length < 5) return p;
  const keep = new Uint8Array(p.length);
  const mid = p.length >> 1;
  keep[0] = keep[mid] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [
    [0, mid],
    [mid, p.length - 1],
  ];
  const cos = Math.cos((p[0]?.[1] ?? 0) * D);
  for (let next = stack.pop(); next; next = stack.pop()) {
    const [a, b] = next;
    const [ax, ay] = p[a] ?? [0, 0];
    const [bx, by] = p[b] ?? [0, 0];
    const dx = (bx - ax) * cos;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1e-9;
    let most = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = p[i] ?? [0, 0];
      const off = Math.abs((x - ax) * cos * dy - (y - ay) * dx) / len;
      if (off > most) {
        most = off;
        at = i;
      }
    }
    if (most > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return p.filter((_, i) => keep[i]);
}
/** Outlines of a one-channel picture at half strength (marching squares), in pixels. */
function trace(alpha: Buffer, w: number, h: number): Pt[][] {
  // One pixel of nothing all round closes every ring.
  const v = (x: number, y: number) =>
    (x < 1 || y < 1 || x > w || y > h ? 0 : (alpha[(y - 1) * w + x - 1] ?? 0)) / 255 - 0.5;
  type Edge = [string, number, number];
  const next = new Map<string, Edge>();
  for (let y = 0; y <= h; y++)
    for (let x = 0; x <= w; x++) {
      const [a, b, c, e] = [v(x, y), v(x + 1, y), v(x + 1, y + 1), v(x, y + 1)];
      const k = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (e > 0 ? 1 : 0);
      if (k === 0 || k === 15) continue;
      const T: Edge = [`h${x},${y}`, x + a / (a - b), y];
      const R: Edge = [`v${x + 1},${y}`, x + 1, y + b / (b - c)];
      const B: Edge = [`h${x},${y + 1}`, x + e / (e - c), y + 1];
      const L: Edge = [`v${x},${y}`, x, y + a / (a - e)];
      const go = (p: Edge, q: Edge) => next.set(p[0], [q[0], p[1], p[2]]);
      const steps: Record<number, [Edge, Edge][]> = {
        1: [[B, L]],
        2: [[R, B]],
        3: [[R, L]],
        4: [[T, R]],
        5: [
          [T, L],
          [B, R],
        ],
        6: [[T, B]],
        7: [[T, L]],
        8: [[L, T]],
        9: [[B, T]],
        10: [
          [L, B],
          [R, T],
        ],
        11: [[R, T]],
        12: [[L, R]],
        13: [[B, R]],
        14: [[L, B]],
      };
      for (const [p, q] of steps[k] ?? []) go(p, q);
    }
  const rings: Pt[][] = [];
  for (const start of next.keys()) {
    const ring: Pt[] = [];
    let key = start;
    for (let e = next.get(key); e; e = next.get(key)) {
      next.delete(key);
      // Minus the empty border, and to the middle of a pixel.
      ring.push([e[1] - 0.5, e[2] - 0.5]);
      key = e[0];
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

// ── What to draw ──────────────────────────────────────────────────────────────
interface Choice {
  /** Parts farther than this from the main land (km) get a picture of their own. */
  far?: number;
  /** Long and thin: the flag hangs along the land, hoist to the north. */
  hang?: [string, string];
  /** Which part of a cropped flag to keep, 0 left or top, 1 right or bottom. */
  x?: number;
  y?: number;
  /** How far one side may be stretched before the flag is cropped. */
  stretch?: number;
  /**
   * For an emblem on a plain field, when the middle of the box is not on the land (Morocco):
   * the field's colour everywhere, and the flag at `at` (its middle), `tall` degrees high.
   */
  place?: { field: string; at: [number, number]; tall: number };
  /** Larger than needed, which gives `x` and `y` room to bring an emblem onto the land. */
  zoom?: number;
}
const CHOICE: Record<string, Choice> = {
  CL: { far: 300, hang: ["#0033a0", "#da291c"] },
  // Alaska and Hawaii belong to the picture; Pacific islands don't.
  US: { far: 5200 },
  PF: { far: 60 },
  // The only flag that isn't a rectangle: whole, on its own red.
  NP: { place: { field: "#dc143c", at: [83.6, 28.35], tall: 1.75 } },
  // Emblems that would otherwise fall into the sea or across a border.
  MA: { place: { field: "#c1272d", at: [-6.3, 32.1], tall: 6.2 } },
  JP: { place: { field: "#ffffff", at: [138.4, 36.1], tall: 5.4 } },
  VN: { place: { field: "#da251d", at: [104.9, 21.6], tall: 4 } },
  SO: { place: { field: "#4189dd", at: [45.4, 4.6], tall: 6 } },
  IL: { place: { field: "#ffffff", at: [34.87, 30.95], tall: 2.7 } },
  HR: { zoom: 1.12, x: 1, y: 0.35 },
  HT: { zoom: 1.6, x: 0, y: 0.45 },
  CM: { zoom: 1.4, x: 0.39, y: 0.08 },
  LA: { zoom: 1.15, x: 1, y: 1 },
  LI: { x: 0.1 },
  GY: { x: 0.12 },
};
/** The camera looks at the ground at a slant, which flattens it: draw a little tall. */
const SLANT = 0.62;
const LONG_SIDE = 1400;
const MAX_BYTES = 30_000;
/** Pictures of far parts below this many km² are not worth a file. */
const MIN_PART_KM2 = 40;

interface World {
  countries: { code: string; name: string; polys: Poly[] }[];
  cuts: Poly[];
  whole: Map<string, string>;
  /** Cells (0.25°) that hold land of a country, by code, or "*" for disputed ground. */
  land: Map<string, Set<string>>;
}
const CELL = 4;
const cell = (x: number, y: number) =>
  `${((Math.floor(x * CELL) % (360 * CELL)) + 360 * CELL) % (360 * CELL)},${Math.floor(y * CELL)}`;

async function load(): Promise<World> {
  const disputed = Disputed.parse(
    JSON.parse(await readFile(join(ROOT, "src", "scene", "disputed.json"), "utf8")),
  );
  const [admin0, areas, admin1] = await Promise.all([
    shapes("ne_10m_admin_0_countries"),
    shapes("ne_10m_admin_0_disputed_areas"),
    shapes("ne_10m_admin_1_states_provinces"),
  ]);
  const cuts: Poly[] = [];
  const whole = new Map<string, string>();
  for (const a of disputed.areas) {
    for (const n of a.naturalEarth) {
      const found = areas.filter((f) => f.text("BRK_NAME") === n);
      if (!found.length) throw new Error(`disputed.json: Natural Earth has no area "${n}"`);
      cuts.push(...found.flatMap((f) => f.polys));
    }
    for (const n of a.regions ?? []) {
      const found = admin1.filter(
        (f) => f.text("name_en") === n && /^(UA|RU)$/.test(f.text("iso_a2")),
      );
      if (!found.length) throw new Error(`disputed.json: Natural Earth has no region "${n}"`);
      cuts.push(...found.flatMap((f) => f.polys));
    }
    for (const [lon, lat, km] of a.circles ?? [])
      cuts.push([
        Array.from({ length: 33 }, (_, i): Pt => {
          const t = (i / 32) * 2 * Math.PI;
          return [
            lon + ((km / 111) * Math.cos(t)) / Math.cos(lat * D),
            lat + (km / 111) * Math.sin(t),
          ];
        }),
      ]);
    for (const c of a.countries ?? []) whole.set(c, a.reason);
  }
  const byCode = new Map<string, World["countries"][number]>();
  for (const f of admin0) {
    const code = f.text("ISO_A2_EH");
    // "-99": leases, buffer zones and disputed land. They stay out of every flag.
    if (!/^[A-Z]{2}$/.test(code)) continue;
    const c = byCode.get(code);
    // One code, several shapes: Baikonur is Kazakhstan, the Coral Sea islands Australia.
    if (c) c.polys.push(...f.polys);
    else byCode.set(code, { code, name: f.text("NAME_LONG"), polys: [...f.polys] });
  }
  const land: World["land"] = new Map();
  const mark = (code: string, polys: Poly[]) => {
    for (const [x, y] of polys.flatMap(outer)) {
      const k = cell(x, y);
      const set = land.get(k) ?? new Set();
      land.set(k, set.add(code));
    }
  };
  for (const c of byCode.values()) mark(c.code, c.polys);
  mark("*", cuts);
  return { countries: [...byCode.values()], cuts, whole, land };
}

/** Coast points at least ~40 km from anybody else's land, about 45 km apart. */
function shoreOf(code: string, polys: Poly[], land: World["land"]): number[] {
  const out: Pt[] = [];
  const taken = new Set<string>();
  for (const [x, y] of polys.flatMap(outer)) {
    // Cells narrow toward the poles; keep the points about as far apart everywhere.
    const k = `${Math.floor(x * 2.5 * Math.cos(y * D))},${Math.floor(y * 2.5)}`;
    if (taken.has(k)) continue;
    const reach = Math.ceil((0.4 * CELL) / Math.max(0.2, Math.cos(y * D)));
    let alone = true;
    for (let i = -reach; i <= reach && alone; i++)
      for (let j = -2; j <= 2 && alone; j++)
        for (const c of land.get(cell(x + i / CELL, y + j / CELL)) ?? [])
          if (c !== code) alone = false;
    if (alone) {
      taken.add(k);
      out.push([x, y]);
    }
  }
  return out.flatMap(([x, y]) => [+x.toFixed(1), +y.toFixed(1)]);
}

async function draw(
  code: string,
  file: string,
  name: string,
  polys: Poly[],
  world: World,
): Promise<FlagShape> {
  const choice = CHOICE[code] ?? {};
  // One flag for the main land with the islands near it, then a whole flag for each part that
  // stands apart (Alaska, Hawaii, the Canaries).
  const groups: Poly[][] = [];
  for (const p of polys) {
    const home = groups.find((g) => {
      const lead = g[0];
      if (!lead) return false;
      if (code === "US" && gap(lead, p) > 200) {
        const west = (q: Poly) => (boxOf([q])[0] + boxOf([q])[2]) / 2 < -130;
        if (west(p) !== west(lead)) return false;
      }
      return gap(lead, p) < Math.max(350, 21 * Math.sqrt(area(outer(lead))));
    });
    if (home) home.push(p);
    else groups.push([p]);
  }
  const box = boxOf(polys);
  const [w, s, e, n] = box;
  const wide = (e - w) * Math.cos(((s + n) / 2) * D);
  const high = n - s;
  const scale = LONG_SIDE / Math.max(wide, high);
  const W = Math.max(8, Math.round(wide * scale));
  const H = Math.max(8, Math.round(high * scale));
  const toX = (x: number) => ((x - w) / (e - w)) * W;
  const toY = (y: number) => ((n - y) / (n - s)) * H;
  const path = (ps: Poly[]) =>
    ps
      .flatMap((p) =>
        p.map(
          (r) => `M${r.map(([x, y]) => `${toX(x).toFixed(1)} ${toY(y).toFixed(1)}`).join("L")}Z`,
        ),
      )
      .join("");

  const flag = await download(`${FLAGS}/svg/${code.toLowerCase()}.svg`);
  const open = { unlimited: true, limitInputPixels: false };
  // Sizes are whole pixels, so a flag drawn 3 by 2 units is measured again, enlarged.
  const rough = await sharp(flag, open).metadata();
  const zoom = Math.min(30, Math.max(1, Math.ceil(600 / (rough.width ?? 600))));
  const { width = 3, height = 2 } = await sharp(flag, { ...open, density: 72 * zoom }).metadata();
  const ratio = width / height;
  const density = Math.max(1, Math.min(7200, (72 * zoom * 1600) / width));
  const png = await sharp(flag, { ...open, density })
    .resize({ width: 1600, height: Math.round(1600 / ratio), fit: "fill" })
    .png()
    .toBuffer();

  const layers = groups.map((g, i) => {
    const b = boxOf(g);
    const [x0, y0] = [toX(b[0]), toY(b[3])];
    const [gw, gh] = [toX(b[2]) - x0, toY(b[1]) - y0];
    const clip = `<clipPath id="c${i}"><path clip-rule="evenodd" d="${path(g)}"/></clipPath>`;
    if (choice.hang) {
      const [top, rest] = choice.hang;
      const ring = outer(g[0] ?? []);
      const rows = 40;
      // The middle and width of the land, row by row, north to south.
      const mids = Array.from({ length: rows }, (_, k): Pt => {
        const lat = b[3] - ((k + 0.5) / rows) * (b[3] - b[1]);
        const xs = ring.flatMap(([x1, y1], j) => {
          const [x2, y2] = ring[(j + 1) % ring.length] ?? [x1, y1];
          return y1 > lat !== y2 > lat ? [toX(x1 + ((x2 - x1) * (lat - y1)) / (y2 - y1))] : [];
        });
        const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
        return xs.length ? [(lo + hi) / 2, hi - lo] : [x0 + gw / 2, 0];
      });
      const line = mids.map((_, k) => {
        const near = mids.slice(Math.max(0, k - 4), k + 5);
        return near.reduce((a, m) => a + m[0], 0) / near.length;
      });
      const fw = 1.25 * ([...mids].sort((p, q) => p[1] - q[1])[Math.floor(rows * 0.7)]?.[1] ?? gw);
      const N = 200;
      let slices = "";
      for (let q = 0; q < N; q++) {
        const z = Math.max(0, Math.min(rows - 1.001, ((q + 0.5) / N) * rows - 0.5));
        const k = Math.floor(z);
        const at = (line[k] ?? 0) + ((line[k + 1] ?? 0) - (line[k] ?? 0)) * (z - k);
        slices += `<svg x="${at - fw / 2}" y="${y0 + (q / N) * gh}" width="${fw}" height="${gh / N + 0.8}" viewBox="0 ${(q * 1000) / N} 1000 ${1000 / N + 0.1}" preserveAspectRatio="none"><use href="#hang"/></svg>`;
      }
      return `${clip}<g clip-path="url(#c${i})"><rect width="${W}" height="${y0 + gh / 3}" fill="${top}"/><rect width="${W}" y="${y0 + gh / 3}" height="${H}" fill="${rest}"/>${slices}</g>`;
    }
    if (choice.place && i === 0) {
      const { field, at, tall } = choice.place;
      const fh = (tall / (n - s)) * H;
      const fw = fh * ratio;
      return `${clip}<g clip-path="url(#c${i})"><rect width="${W}" height="${H}" fill="${field}"/><use href="#flag" transform="translate(${toX(at[0]) - fw / 2} ${toY(at[1]) - fh / 2}) scale(${fw / 1000} ${fh / 1000})"/></g>`;
    }
    // Start with the flag as high as the land, stretch the short side, then crop.
    const max = choice.stretch ?? 1.7;
    let fw = gh * ratio;
    let fh = gh;
    const need = gw / fw;
    if (need > 1) {
      const sx = Math.min(max, need);
      const crop = need / sx;
      fw *= sx * crop;
      fh *= crop;
    } else fw = Math.max(gw, fw / Math.min(max / SLANT, 1 / need));
    fw *= choice.zoom ?? 1;
    fh *= choice.zoom ?? 1;
    const x = x0 - (fw - gw) * (choice.x ?? 0.5);
    const y = y0 - (fh - gh) * (choice.y ?? 0.5);
    return `${clip}<g clip-path="url(#c${i})"><use href="#flag" transform="translate(${x} ${y}) scale(${fw / 1000} ${fh / 1000})"/></g>`;
  });
  const uri = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;
  const hung = choice.hang
    ? `<image id="hang" width="1000" height="1000" preserveAspectRatio="none" href="${uri(await sharp(png).rotate(90).png().toBuffer())}"/>`
    : "";
  const near = world.cuts
    .map((c) => beside(c, polys[0] ?? c))
    .filter((c) => {
      const b = boxOf([c]);
      return b[2] > w && b[0] < e && b[3] > s && b[1] < n;
    });
  // One path for each area: in a single path, overlapping areas would cancel each other out.
  const holes = near
    .map(
      (c) =>
        `<path d="${path([c])}" fill="#000" fill-rule="evenodd" stroke="#000" stroke-width="2"/>`,
    )
    .join("");
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><image id="flag" width="1000" height="1000" preserveAspectRatio="none" href="${uri(png)}"/>${hung}</defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${holes}</mask><g mask="url(#m)">${layers.join("")}</g></svg>`,
  );
  // Archipelagos and detailed seals are the heavy ones: softer first, then smaller.
  let webp: Buffer = Buffer.alloc(0);
  for (const [side, quality] of [
    [1400, 80],
    [1400, 68],
    [1200, 66],
    [1040, 62],
    [900, 58],
    [760, 54],
  ] as const) {
    webp = await sharp(svg, { unlimited: true })
      .resize({ width: side, height: side, fit: "inside" })
      .webp({ quality, alphaQuality: 70, effort: 6 })
      .toBuffer();
    if (webp.length <= MAX_BYTES) break;
  }
  await writeFile(join(OUT, `${file}.webp`), webp);

  // The border is traced from the picture, so it can't run round ground the flag leaves open.
  const alpha = await sharp(svg, { unlimited: true })
    .ensureAlpha()
    .extractChannel(3)
    .raw()
    .toBuffer();
  const extent = Math.max(wide, high);
  const digits = Math.max(2, Math.ceil(-Math.log10(extent / 3000)));
  // Canada and Greenland have thousands of bays: a coarser line, and only the larger islands.
  const complex = polys.reduce((a, q) => a + outer(q).length, 0) > 9000;
  const rings = trace(alpha, W, H)
    .map((r) => r.map(([x, y]): Pt => [w + (x / W) * (e - w), n - (y / H) * (n - s)]))
    .filter((r) => area(r) > (extent / (complex ? 130 : 200)) ** 2)
    .map((r) => simplify([...r, r[0] ?? [0, 0]], extent / (complex ? 1000 : 1500)))
    .filter((r) => r.length > 4)
    .sort((a, b) => area(b) - area(a));
  const main = boxOf(groups[0] ?? polys);
  const round = (x: number) => +x.toFixed(digits);
  return {
    code,
    name,
    box: box.map((x) => +x.toFixed(5)) as Box,
    main: main.map(round) as Box,
    rings: rings.map((r) => r.flat().map(round)),
    shore: shoreOf(code, polys, world.land),
    parts: [],
  };
}

const save = (file: string, shape: FlagShape) =>
  writeFile(join(OUT, `${file}.json`), JSON.stringify(shape));

async function bake(code: string, world: World): Promise<string> {
  const country = world.countries.find((c) => c.code === code);
  if (!country) throw new Error(`Natural Earth has no country ${code}`);
  const { name } = country;
  const none = world.whole.get(code) ?? NO_FLAG[code];
  if (none && world.whole.has(code)) {
    await save(code, { code, name, none, disputed: true, rings: [], shore: [], parts: [] });
    return `${code} no flag, no border: ${none}`;
  }
  const sorted = country.polys.sort((a, b) => area(outer(b)) - area(outer(a)));
  const lead = sorted[0];
  if (!lead) throw new Error(`${code} has no land`);
  const all = sorted.map((p) => beside(p, lead));
  const far = CHOICE[code]?.far ?? 2000;
  const main = all.filter((p) => gap(lead, p) < far);
  const shape = await draw(code, code, name, main, world);
  if (none) {
    // Border, but no picture.
    await rm(join(OUT, `${code}.webp`));
    await save(code, { ...shape, none });
    return `${code} border only: ${none}`;
  }
  // Land far away gets its own picture, used only when the story is there.
  const clusters: Poly[][] = [];
  for (const p of all.filter((q) => !main.includes(q))) {
    const c = clusters.find((g) => g.some((q) => gap(q, p) < 400));
    if (c) c.push(p);
    else clusters.push([p]);
  }
  let i = 2;
  for (const c of clusters) {
    const km2 = c.reduce((a, p) => a + area(outer(p)) * 111 ** 2, 0);
    if (km2 < MIN_PART_KM2) continue;
    const file = `${code}-${i++}`;
    const part = await draw(code, file, name, c, world);
    // A part that is wholly disputed (Mayotte) leaves an empty picture.
    if (!part.box || part.rings.length === 0) {
      await rm(join(OUT, `${file}.webp`));
      continue;
    }
    await save(file, part);
    shape.parts.push({ file, box: part.box });
  }
  await save(code, shape);
  const kb = (f: string) => statSync(join(OUT, f)).size / 1024;
  const json = gzipSync(await readFile(join(OUT, `${code}.json`))).length / 1024;
  return `${code} ${name}: ${kb(`${code}.webp`).toFixed(0)} + ${json.toFixed(1)} KB, parts ${shape.parts.length}`;
}

/** Every picture on grey, with its code, forty to a page. */
async function sheets() {
  const files = readdirSync(OUT)
    .filter((f) => f.endsWith(".webp"))
    .sort();
  const [cols, rows, size] = [8, 5, 240];
  for (let page = 0; page * cols * rows < files.length; page++) {
    const tiles = [];
    for (const [i, f] of files.slice(page * cols * rows, (page + 1) * cols * rows).entries()) {
      const left = (i % cols) * size;
      const top = Math.floor(i / cols) * size;
      const input = await sharp(join(OUT, f))
        .resize({ width: size - 16, height: size - 34, fit: "inside" })
        .png()
        .toBuffer();
      const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="24"><text x="6" y="18" font-family="sans-serif" font-size="17" font-weight="700" fill="#111">${f.slice(0, -5)}</text></svg>`;
      tiles.push({ input: Buffer.from(text), left, top }, { input, left: left + 8, top: top + 26 });
    }
    await sharp({
      create: { width: cols * size, height: rows * size, channels: 4, background: "#8a8f93" },
    })
      .composite(tiles)
      .png()
      .toBuffer()
      .then((b) => writeFile(join(CACHE, `sheet-${page + 1}.png`), b));
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  await mkdir(OUT, { recursive: true });
  await mkdir(CACHE, { recursive: true });
  const only = args.filter((a) => /^[A-Z]{2}$/.test(a));
  if (only.length || !args.includes("--sheet-only")) {
    const world = await load();
    if (!only.length) for (const f of readdirSync(OUT)) await rm(join(OUT, f));
    for (const code of only.length ? only : world.countries.map((c) => c.code).sort())
      console.log(
        await bake(code, world).catch((err: unknown) => {
          throw new Error(`${code}: ${String(err)}`);
        }),
      );
  }
  if (args.some((a) => a.startsWith("--sheet"))) await sheets();
  const total = readdirSync(OUT).reduce((a, f) => a + statSync(join(OUT, f)).size, 0);
  console.log(`total ${(total / 1e6).toFixed(2)} MB in ${readdirSync(OUT).length} files`);
}
