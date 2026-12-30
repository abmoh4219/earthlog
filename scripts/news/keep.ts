// Films of Now stay reachable for 72 hours after they were last made (ADR-0018, ADR-0020).
// Every run used to replace all of them, so a link opened, shared or cached half an hour
// earlier led to a film that was gone. Now a run adds its own films to the earlier ones, and
// films/index.json says of each when it was made, whether it is this run's, and which story
// holds its headlines today: the film page must never show an old death toll as current.
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  type Cluster,
  type FilmEntry,
  FilmsIndex,
  type Headline,
} from "../../src/scene/headlines.ts";
import { Evidence, LayerData, Scene, Source } from "../../src/scene/schema.ts";
import { validateBundle } from "../../src/scene/validate.ts";
import { readJson, writeJson } from "../bake/lib.ts";
import { namesAny, privateInStory } from "../lenses/private-people.ts";

/** How long headlines and films are kept. */
export const KEEP_MS = 72 * 3_600_000;
/**
 * A safety stop, not a target: 27 to 30 December 2026 made 263 films in 72 hours (5 MB, the
 * largest 75 KB). The oldest go first; a film of this run never does.
 */
export const MAX_FILMS = 1000;

const FILM_ID = /^[a-f0-9]{12}$/;

/** What the rules need to know of a film on disk. */
export interface StoredFilm {
  id: string;
  title: string;
  madeAt: string;
  /** Ids of the headlines it was made from. */
  headlines: string[];
  /** Everything it shows or says, to check for names. */
  texts: string[];
}

/** One film, read the way the site reads it. Throws when a visitor could not play it. */
export async function readFilm(dir: string, id: string): Promise<StoredFilm> {
  const get = (file: string) => readJson(join(dir, id, file));
  const scene = Scene.parse(await get("scene.json"));
  const evidence = z.array(Evidence).parse(await get("evidence.json"));
  const sources = z.array(Source).parse(await get("sources.json"));
  for (const layer of scene.layers) LayerData.parse(await get(layer.file));
  const [error] = validateBundle({ scene, evidence, sources });
  if (error) throw new Error(error);
  return {
    id,
    title: scene.title,
    madeAt: scene.generatedBy.at,
    headlines: evidence.flatMap((e) => /^news:[^:]+:([a-f0-9]{12})$/.exec(e.id)?.[1] ?? []),
    texts: [
      scene.title,
      scene.subtitle,
      ...scene.beats.map((b) => b.text),
      ...evidence.flatMap((e) => [e.label, e.quote ?? ""]),
    ],
  };
}

/**
 * The story that holds a film's headlines now: the one with more than half of those still kept.
 * Stories change id when an earlier report joins them, and an id can pass to another event when
 * a group breaks up, so the id alone proves nothing (a film on an actor's death in Phuket had
 * the id of what became a landslide in Hong Kong). Undefined when the headlines aged out or
 * were split: then nothing is claimed.
 */
export function storyOf(
  film: Pick<StoredFilm, "headlines">,
  clusters: readonly Cluster[],
): Cluster | undefined {
  const own = new Set(film.headlines);
  const held = clusters
    .map((c) => ({ c, n: c.headlines.filter((h) => own.has(h)).length }))
    .filter((x) => x.n > 0);
  const total = held.reduce((sum, x) => sum + x.n, 0);
  return held.find((x) => x.n * 2 > total)?.c;
}

/** Which films stay, newest first, and why the others go. Films of this run always stay. */
export function chooseFilms(
  films: readonly StoredFilm[],
  clusters: readonly Cluster[],
  headlines: readonly Headline[],
  now: number,
): { index: FilmEntry[]; dropped: { id: string; why: "expired" | "name" | "limit" }[] } {
  const byId = new Map(headlines.map((h) => [h.id, h]));
  const current = new Set(clusters.filter((c) => c.nowFilm).map((c) => c.id));
  const index: FilmEntry[] = [];
  const dropped: { id: string; why: "expired" | "name" | "limit" }[] = [];
  const sorted = [...films].sort(
    (a, b) =>
      Number(current.has(b.id)) - Number(current.has(a.id)) ||
      b.madeAt.localeCompare(a.madeAt) ||
      a.id.localeCompare(b.id),
  );
  for (const film of sorted) {
    const isCurrent = current.has(film.id);
    const story = storyOf(film, clusters);
    const told = story?.headlines.flatMap((id) => byId.get(id) ?? []) ?? [];
    if (!isCurrent) {
      if (now - Date.parse(film.madeAt) > KEEP_MS) {
        dropped.push({ id: film.id, why: "expired" });
        continue;
      }
      // A later headline can show that someone an earlier one named is a private person
      // (RESPONSIBLE-USE, rule 8). That film goes: being reachable matters less.
      const people = privateInStory(
        { title: `${film.title} . ${story?.title ?? ""}`, about: story?.context?.text },
        told.map((h) => h.title),
      );
      if (people.length && film.texts.some((t) => namesAny(t, people))) {
        dropped.push({ id: film.id, why: "name" });
        continue;
      }
      if (index.length >= MAX_FILMS) {
        dropped.push({ id: film.id, why: "limit" });
        continue;
      }
    }
    index.push({
      id: film.id,
      title: film.title,
      madeAt: film.madeAt,
      current: isCurrent,
      ...(story ? { story: story.id } : {}),
      newer: told.filter((h) => h.seen > film.madeAt).length,
    });
  }
  return { index, dropped };
}

/**
 * After a run wrote its films over the earlier ones in `dir`: removes the films that go and
 * writes index.json. A film that can't be read is removed (unless it is this run's, which the
 * check below reports); it never stops the others.
 */
export async function keepFilms(
  dir: string,
  clusters: readonly Cluster[],
  headlines: readonly Headline[],
  at: string,
) {
  const current = new Set(clusters.filter((c) => c.nowFilm).map((c) => c.id));
  const films: StoredFilm[] = [];
  const gone: { id: string; why: string }[] = [];
  for (const id of await readdir(dir).catch(() => [] as string[])) {
    if (!FILM_ID.test(id)) continue;
    try {
      films.push(await readFilm(dir, id));
    } catch (err) {
      if (!current.has(id))
        gone.push({ id, why: `unreadable (${err instanceof Error ? err.message : err})` });
    }
  }
  const { index, dropped } = chooseFilms(films, clusters, headlines, Date.parse(at));
  gone.push(...dropped);
  for (const { id } of gone) await rm(join(dir, id), { recursive: true, force: true });
  const file = FilmsIndex.parse({ version: 1, generatedAt: at, films: index });
  await writeJson(join(dir, "index.json"), file, false);
  return { index, gone };
}

/** Stories now.json says have a film, whose film is missing from `dir` or would not play. */
export async function missingFilms(dir: string, clusters: readonly Cluster[]): Promise<string[]> {
  const missing: string[] = [];
  for (const c of clusters) {
    if (!c.nowFilm) continue;
    await readFilm(dir, c.id).catch(() => missing.push(c.id));
  }
  return missing;
}
