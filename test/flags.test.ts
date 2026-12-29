// The baked country flags (public/geo/flags) against the list of disputed ground.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { Disputed, NO_FLAG, sharp } from "../scripts/flags.ts";
import { FlagShape, placeInShape } from "../src/scene/flag.ts";

const ROOT = join(import.meta.dirname, "..");
const DIR = join(ROOT, "public", "geo", "flags");
const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
const disputed = Disputed.parse(read(join(ROOT, "src", "scene", "disputed.json")));
const shapes = new Map(
  readdirSync(DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => [f.slice(0, -5), FlagShape.parse(read(join(DIR, f)))]),
);

const decoded = new Map<string, Promise<{ alpha: Buffer; width: number; height: number }>>();
/** The transparency of one picture, read once. */
function picture(file: string) {
  const known = decoded.get(file);
  if (known) return known;
  const path = join(DIR, `${file}.webp`);
  const load = (async () => {
    const { width = 0, height = 0 } = await sharp(path).metadata();
    const alpha = await sharp(path).ensureAlpha().extractChannel(3).raw().toBuffer();
    return { alpha, width, height };
  })();
  decoded.set(file, load);
  return load;
}

/** How opaque a picture is at a place (0..255), or 0 outside its box. */
async function alphaAt(file: string, lon: number, lat: number): Promise<number> {
  const box = shapes.get(file)?.box;
  if (!box) return 0;
  const [w, s, e, n] = box;
  const x = lon + Math.round(((w + e) / 2 - lon) / 360) * 360;
  if (x < w || x > e || lat < s || lat > n) return 0;
  const { alpha, width, height } = await picture(file);
  const col = Math.min(width - 1, Math.floor(((x - w) / (e - w)) * width));
  const row = Math.min(height - 1, Math.floor(((n - lat) / (n - s)) * height));
  return alpha[row * width + col] ?? 0;
}

const pictures = [...shapes.keys()].filter((f) => existsSync(join(DIR, `${f}.webp`)));

describe("disputed ground", () => {
  it.each(disputed.areas.map((a) => [a.name, a] as const))("no flag covers %s", async (_, area) => {
    for (const [lon, lat] of area.points)
      for (const file of pictures) {
        expect(await alphaAt(file, lon, lat), `${file} at ${lon}, ${lat}`).toBeLessThan(20);
        // The story's own test too: no border, no point, no flag for a story there.
        const shape = shapes.get(file);
        expect(shape && placeInShape({ lon, lat }, shape), `${file} claims ${lon}, ${lat}`).toBe(
          false,
        );
      }
  });

  it("takes flag and border from territories that lie wholly on it", () => {
    const codes = disputed.areas.flatMap((a) => a.countries ?? []);
    expect(codes).toEqual(expect.arrayContaining(["TW", "PS", "XK", "EH", "FK"]));
    for (const c of codes) {
      expect(shapes.get(c)?.disputed, c).toBe(true);
      expect(shapes.get(c)?.rings).toEqual([]);
      expect(existsSync(join(DIR, `${c}.webp`))).toBe(false);
    }
  });

  it("gives a reason for every area of Natural Earth's file it leaves out", () => {
    for (const l of disputed.leftOut) expect(l.reason.length).toBeGreaterThan(20);
  });
});

describe("the flag pictures", () => {
  it("cover the undisputed ground of both sides", async () => {
    const places: [string, string, number, number][] = [
      ["UA", "Kyiv", 30.52, 50.45],
      ["UA", "Odesa", 30.72, 46.48],
      ["RU", "Moscow", 37.62, 55.75],
      ["RU", "Chukotka, past the date line", 181.5, 66.8],
      ["IL", "Tel Aviv", 34.79, 32.08],
      ["IN", "Delhi", 77.21, 28.61],
      ["PK", "Lahore", 74.34, 31.55],
      ["CN", "Beijing", 116.4, 39.9],
      ["MA", "Rabat", -6.84, 33.99],
      ["RS", "Belgrade", 20.46, 44.8],
      ["US", "Anchorage", -149.8, 61.17],
      ["US", "Miami", -80.23, 25.79],
      ["FR-2", "Cayenne", -52.3, 4.85],
      ["KZ", "Baikonur", 63.31, 45.62],
    ];
    for (const [file, name, lon, lat] of places) {
      expect(await alphaAt(file, lon, lat), name).toBeGreaterThan(200);
      const shape = shapes.get(file);
      expect(shape && placeInShape({ lon, lat }, shape), name).toBe(true);
    }
    expect(await alphaAt("ZA", 28.2, -29.5), "Lesotho is not South Africa").toBe(0);
  });

  it("exist for every country a story can have, or say why not", () => {
    const map = read(join(ROOT, "public", "geo", "countries.json")) as { code: string }[];
    // The countries too small for the map's shapes, as the news knows them (scripts/news/place.ts).
    const small = readFileSync(join(ROOT, "scripts", "news", "place.ts"), "utf8")
      .match(/const MORE_COUNTRIES[^=]*= \{([^}]*)\}/)?.[1]
      ?.match(/"[A-Z]{2}"/g)
      ?.map((c) => c.slice(1, 3));
    expect(small?.length).toBeGreaterThan(20);
    for (const code of new Set([...map.map((c) => c.code), ...(small ?? [])])) {
      const shape = shapes.get(code);
      expect(shape, code).toBeDefined();
      if (!existsSync(join(DIR, `${code}.webp`)))
        expect(shape?.none?.length, `${code} has no picture and no reason`).toBeGreaterThan(20);
    }
    for (const code of Object.keys(NO_FLAG)) expect(shapes.get(code)?.none).toBe(NO_FLAG[code]);
  });

  it("stay light: 60 KB for one country, 8 MB for all", () => {
    let total = 0;
    for (const f of readdirSync(DIR)) total += statSync(join(DIR, f)).size;
    expect(total).toBeLessThan(8e6);
    for (const file of shapes.keys()) {
      const picture = join(DIR, `${file}.webp`);
      const bytes =
        gzipSync(readFileSync(join(DIR, `${file}.json`))).length +
        (existsSync(picture) ? statSync(picture).size : 0);
      expect(bytes, file).toBeLessThan(60_000);
    }
  });
});
