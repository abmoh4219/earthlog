// Map tiles for baking a place: Protomaps' daily build of the whole of OpenStreetMap, from which
// only the tiles of one small area are cut out. Its docs describe exactly that, and ask not to
// link to the archive from a site (https://docs.protomaps.com/basemaps/downloads, read
// 2026-12-30): only this script reads it, never a visitor. Data: © OpenStreetMap contributors,
// ODbL 1.0.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { ROOT } from "./lib.ts";
import { openArchive } from "./pmtiles.ts";
import type { Point } from "./vector-tile.ts";

export const PLACE_CACHE = join(ROOT, ".cache", "places");
export const MAP_ZOOM = 15;
const AGENT = { "user-agent": "earthlog-research/0.1" };
const AT_ONCE = 4;

/** The list behind https://maps.protomaps.com/builds. */
const Builds = z
  .array(z.object({ key: z.string().regex(/^\d{8}\.pmtiles$/), version: z.string() }))
  .min(1);

/** The newest build whose tiles have the shape this baker knows (version 4). */
export function newestBuild(list: unknown): { key: string; date: string } {
  const key = Builds.parse(list)
    .filter((b) => b.version.startsWith("4."))
    .map((b) => b.key)
    .sort()
    .at(-1);
  if (!key) throw new Error("no Protomaps build of version 4");
  return { key, date: `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}` };
}

/** GET with a few tries, kept in `file`. */
export async function download(url: string, file: string, range?: string): Promise<Uint8Array> {
  const have = await readFile(file).catch(() => undefined);
  if (have) return new Uint8Array(have);
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: range ? { ...AGENT, range } : AGENT,
        signal: AbortSignal.timeout(30_000),
      });
      // Without 206 the answer would be the whole planet.
      if (res.status !== (range ? 206 : 200)) {
        await res.body?.cancel();
        throw new Error(`${res.status} for ${url}`);
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, bytes);
      return bytes;
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

export async function mapTiles(at: Point[]): Promise<{ date: string; tiles: MapTile[] }> {
  const res = await fetch("https://build-metadata.protomaps.dev/builds.json", {
    headers: AGENT,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${res.status} for the list of Protomaps builds`);
  const { key, date } = newestBuild(await res.json());
  const folder = join(PLACE_CACHE, key.slice(0, 8));
  const { tile } = await openArchive((offset, length) =>
    download(
      `https://build.protomaps.com/${key}`,
      join(folder, `${offset}-${length}.bin`),
      `bytes=${offset}-${offset + length - 1}`,
    ),
  );
  const tiles: MapTile[] = [];
  for (let i = 0; i < at.length; i += AT_ONCE)
    await Promise.all(
      at.slice(i, i + AT_ONCE).map(async ([x, y], n) => {
        const bytes = await tile(MAP_ZOOM, x, y);
        if (bytes) tiles[i + n] = { at: [x, y], bytes };
      }),
    );
  return { date, tiles: tiles.filter((t) => t !== undefined) };
}

export interface MapTile {
  at: Point;
  bytes: Uint8Array;
}
