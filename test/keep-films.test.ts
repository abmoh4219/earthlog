// Films of Now stay 72 hours (scripts/news/keep.ts). Recorded from the now-data branch.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { writeJson } from "../scripts/bake/lib.ts";
import {
  chooseFilms,
  keepFilms,
  MAX_FILMS,
  missingFilms,
  type StoredFilm,
  storyOf,
} from "../scripts/news/keep.ts";
import { Cluster, FilmsIndex, Headline } from "../src/scene/headlines.ts";
import recorded from "./fixtures/now-films-2026-12-30.json";

const data = z
  .object({
    generatedAt: z.string(),
    clusters: z.array(Cluster),
    headlines: z.array(Headline),
    films: z.record(z.string(), z.unknown()),
  })
  .parse(recorded);
const { clusters, headlines, generatedAt } = data;

/** Made in the last run. */
const CURRENT = "1bd3d3f11364";
/** Made at 05:01 UTC; its three reports then joined the story above. */
const MERGED = "ab24741c310c";
/** Made at 04:31 UTC; its story is still there but earned no film since. */
const KEPT = "781f67f398e9";
/** An actor's death; the story with its id became a landslide. */
const REUSED = "c4c2173a810b";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "films-"));
  for (const [file, json] of Object.entries(data.films)) await writeJson(join(dir, file), json);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const index = async () =>
  FilmsIndex.parse(JSON.parse(await readFile(join(dir, "index.json"), "utf8")));
const folders = async () => (await readdir(dir)).filter((f) => f !== "index.json").sort();
const later = (hours: number, from = generatedAt) =>
  new Date(Date.parse(from) + hours * 3_600_000).toISOString().replace(/\.\d{3}Z$/, "Z");

describe("films of earlier runs", () => {
  it("stay, with their own time, and only this run's film is current", async () => {
    await keepFilms(dir, clusters, headlines, generatedAt);
    const { films } = await index();
    expect(films).toHaveLength(5);
    expect(films[0]).toMatchObject({ id: CURRENT, madeAt: generatedAt, current: true, newer: 0 });
    expect(films.filter((f) => f.current)).toHaveLength(1);
    expect(films.find((f) => f.id === KEPT)).toEqual({
      id: KEPT,
      title: "New Harry Potter series weaves record ratings magic for HBO",
      madeAt: "2026-12-30T04:31:17Z",
      current: false,
      story: KEPT,
      newer: 0,
    });
  });

  it("point to the story that holds their headlines now, and count its newer reports", async () => {
    await keepFilms(dir, clusters, headlines, generatedAt);
    expect((await index()).films.find((f) => f.id === MERGED)).toMatchObject({
      current: false,
      story: CURRENT,
      newer: 1,
    });
  });

  it("claim no story when their headlines were split, even if their id lives on", async () => {
    expect(clusters.some((c) => c.id === REUSED)).toBe(true);
    await keepFilms(dir, clusters, headlines, generatedAt);
    const film = (await index()).films.find((f) => f.id === REUSED);
    expect(film).toMatchObject({ current: false, newer: 0 });
    expect(film).not.toHaveProperty("story");
    expect(storyOf({ headlines: ["000000000000"] }, clusters)).toBeUndefined();
  });

  it("go 72 hours after they were last made", async () => {
    // 72 hours to the second after KEPT was made: it is there; the older ones are gone.
    const edge = later(72, "2026-12-30T04:31:17Z");
    await keepFilms(dir, [], [], edge);
    expect(await folders()).toEqual([CURRENT, KEPT, MERGED].sort());
    const { gone } = await keepFilms(dir, [], [], later(1 / 3600, edge));
    expect(gone).toEqual([{ id: KEPT, why: "expired" }]);
    expect(await folders()).toEqual([CURRENT, MERGED].sort());
    expect((await index()).films.map((f) => f.id)).toEqual([CURRENT, MERGED]);
  });

  it("go when unreadable, without stopping the others", async () => {
    await writeFile(join(dir, KEPT, "scene.json"), "{");
    const { gone } = await keepFilms(dir, clusters, headlines, generatedAt);
    expect(gone.map((g) => g.id)).toEqual([KEPT]);
    expect((await index()).films).toHaveLength(4);
    expect(await folders()).not.toContain(KEPT);
  });
});

describe("the films a visitor is offered", () => {
  it("are all there after a normal run", async () => {
    await keepFilms(dir, clusters, headlines, generatedAt);
    expect(await missingFilms(dir, clusters)).toEqual([]);
  });

  it("are reported when now.json lists one that is missing or incomplete", async () => {
    await rm(join(dir, CURRENT, "evidence.json"));
    await keepFilms(dir, clusters, headlines, generatedAt);
    expect(await missingFilms(dir, clusters)).toEqual([CURRENT]);
    await rm(join(dir, CURRENT), { recursive: true });
    expect(await missingFilms(dir, clusters)).toEqual([CURRENT]);
  });
});

describe("which films stay", () => {
  const film = (n: number, extra: Partial<StoredFilm> = {}): StoredFilm => ({
    id: n.toString(16).padStart(12, "0"),
    title: `Film ${n}`,
    madeAt: later(-1),
    headlines: [],
    texts: [],
    ...extra,
  });

  it("drops the oldest over the limit, never one of this run", () => {
    const many = Array.from({ length: MAX_FILMS + 1 }, (_, i) =>
      film(i + 1, { madeAt: later(-(i + 1) / 60) }),
    );
    const oldest = many.at(-1) as StoredFilm;
    const base = clusters[0] as Cluster;
    const own: Cluster = { ...base, id: oldest.id, headlines: ["f".repeat(12)], nowFilm: true };
    const kept = chooseFilms(many, [own], [], Date.parse(generatedAt));
    expect(kept.index).toHaveLength(MAX_FILMS);
    expect(kept.index[0]?.id).toBe(oldest.id);
    expect(kept.dropped).toEqual([{ id: many.at(-2)?.id, why: "limit" }]);
  });

  it("drops a film naming someone later reports show to be a private person", () => {
    const h = {
      ...(headlines[0] as Headline),
      id: "a".repeat(12),
      title: "Police say Ana Example was killed by her neighbour",
    };
    const base = clusters[0] as Cluster;
    const story: Cluster = { ...base, id: h.id, title: "Woman found dead", headlines: [h.id] };
    delete story.nowFilm;
    delete story.context;
    const films = [
      film(1, { headlines: [h.id], texts: ["Search for Ana Example continues."] }),
      film(2, { headlines: [h.id], texts: ["A search continues."] }),
    ];
    const { index: left, dropped } = chooseFilms(films, [story], [h], Date.parse(generatedAt));
    expect(dropped).toEqual([{ id: films[0]?.id, why: "name" }]);
    expect(left.map((f) => f.id)).toEqual([films[1]?.id]);
  });
});
