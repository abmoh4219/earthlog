// Build-time loading of bundles and editions from public/ (server only).
// Every file is parsed with Zod: a malformed bundle fails the build, not the visitor.
import "server-only";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { SceneBundle } from "@/player/store";
import { ArchiveManifest } from "@/scene/archive";
import { Edition } from "@/scene/edition";
import { NowFile } from "@/scene/headlines";
import { LiveFile } from "@/scene/live";
import { storiesIn } from "@/scene/now";
import { Evidence, LayerData, Scene, SceneIndexEntry, Source } from "@/scene/schema";

const PUBLIC = join(process.cwd(), "public");
const SCENES_DIR = join(PUBLIC, "scenes");
const EDITIONS_DIR = join(PUBLIC, "editions");

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, "utf8"));
}

export async function loadIndex(): Promise<SceneIndexEntry[]> {
  return z.array(SceneIndexEntry).parse(await readJson(join(SCENES_DIR, "index.json")));
}

/** A bundle folder: scene.json, evidence.json, sources.json and data/*.json. */
async function loadBundleAt(dir: string): Promise<SceneBundle> {
  const [scene, evidence, sources] = await Promise.all([
    readJson(join(dir, "scene.json")),
    readJson(join(dir, "evidence.json")),
    readJson(join(dir, "sources.json")),
  ]);
  const parsed = Scene.parse(scene);
  // Layer data is small (tens of KB) and baked into the static page with the scene.
  const layers = await Promise.all(
    parsed.layers.map(async (ref) => LayerData.parse(await readJson(join(dir, ref.file)))),
  );
  return {
    scene: parsed,
    evidence: z.array(Evidence).parse(evidence),
    sources: z.array(Source).parse(sources),
    layers,
  };
}

export function loadBundle(id: string): Promise<SceneBundle> {
  return loadBundleAt(join(SCENES_DIR, id));
}

/** Dates with an edition, newest first. */
export async function listEditions(): Promise<string[]> {
  const days = await readdir(EDITIONS_DIR).catch(() => [] as string[]);
  return days
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
    .reverse();
}

export async function loadEdition(date: string): Promise<Edition> {
  return Edition.parse(await readJson(join(EDITIONS_DIR, date, "edition.json")));
}

/** Where an edition's archived films are (ADR-0027), if they were archived. */
export async function loadArchive(date: string): Promise<ArchiveManifest | undefined> {
  const parsed = ArchiveManifest.safeParse(
    await readJson(join(EDITIONS_DIR, date, "films.json")).catch(() => null),
  );
  return parsed.success ? parsed.data : undefined;
}

/** Films still in this repository (the last two weeks). */
export async function listLocalFilms(date: string): Promise<string[]> {
  const dirs = await readdir(join(EDITIONS_DIR, date, "stories")).catch(() => [] as string[]);
  return dirs.sort();
}

/** Story slugs of an edition that have a film: here, or in the archive (ADR-0027). */
export async function listStoryFilms(date: string): Promise<string[]> {
  const local = await listLocalFilms(date);
  if (local.length) return local;
  return (await loadArchive(date))?.films ?? [];
}

export function loadStoryBundle(date: string, slug: string): Promise<SceneBundle> {
  return loadBundleAt(join(EDITIONS_DIR, date, "stories", slug));
}

/** The outlets' headlines of the last 72 hours (pnpm news), if collected. */
export async function loadNow(): Promise<NowFile | undefined> {
  const parsed = NowFile.safeParse(
    await readJson(join(PUBLIC, "now", "now.json")).catch(() => null),
  );
  return parsed.success ? parsed.data : undefined;
}

/**
 * The first `n` stories of the last day, for pages that show only those. The whole file is
 * 370 KB, and everything handed to a page is downloaded with it, twice.
 */
export function topOfNow(file: NowFile, n: number): NowFile {
  const top = storiesIn(file, "24h", Date.parse(file.generatedAt)).slice(0, n);
  const used = new Set(top.flatMap((s) => s.cluster.headlines));
  return {
    ...file,
    clusters: top.map((s) => s.cluster),
    headlines: file.headlines.filter((h) => used.has(h.id)),
  };
}

/** The living Earth collected with the headlines (pnpm live, ADR-0022), if collected. */
export async function loadLive(): Promise<LiveFile | undefined> {
  const parsed = LiveFile.safeParse(
    await readJson(join(PUBLIC, "now", "live.json")).catch(() => null),
  );
  return parsed.success ? parsed.data : undefined;
}

/** A story of a recent edition, for a country's pulse: where it was and where its film is. */
export interface RecentStory {
  date: string;
  slug: string;
  title: string;
  country?: string;
}

/** The filmed stories of the last `days` editions, newest first. */
export async function loadRecentStories(days = 7): Promise<RecentStory[]> {
  const out: RecentStory[] = [];
  for (const date of (await listEditions()).slice(0, days)) {
    const films = new Set(await listStoryFilms(date));
    const e = await loadEdition(date).catch(() => undefined);
    for (const s of e?.stories ?? [])
      if (films.has(s.slug))
        out.push({
          date,
          slug: s.slug,
          title: s.title,
          ...(s.place?.country ? { country: s.place.country } : {}),
        });
  }
  return out;
}
