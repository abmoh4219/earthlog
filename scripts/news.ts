// pnpm news   (run every few hours by .github/workflows/news.yml)
// Reads every outlet's official feed, keeps the last 72 hours of headlines (headline, link,
// time only; ADR-0017), groups them into stories, places and tags each, scores how hot it is,
// and writes public/now/now.json: the site's "Now" view and the edition's coverage source.
// A feed that fails is reported and skipped; its earlier headlines stay until they age out.
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { Edition } from "../src/scene/edition.ts";
import { nearestCountry } from "../src/scene/geo.ts";
import { type Cluster, type Headline, NowFile } from "../src/scene/headlines.ts";
import { heatOf, normalise } from "../src/scene/hot.ts";
import { lastDay, worthListing } from "../src/scene/now.ts";
import { OUTLETS } from "../src/scene/outlets.ts";
import { regionOf } from "../src/scene/regions.ts";
import { Country, LayerData, Scene } from "../src/scene/schema.ts";
import { validateBundle } from "../src/scene/validate.ts";
import { independentOutlets } from "../src/scene/wire.ts";
import { ROOT, readJson, USER_AGENT, writeJson } from "./bake/lib.ts";
import { layerKey } from "./lenses/film.ts";
import { clusterHeadlines } from "./news/cluster.ts";
import { findContext, matchFilms } from "./news/context.ts";
import { parseFeed } from "./news/feeds.ts";
import { buildLensFilm, buildNowFilm, buildPlaceFilm, type NowFilm } from "./news/film.ts";
import { KEEP_MS, keepFilms, missingFilms } from "./news/keep.ts";
import { commonWords, pickCards } from "./news/lone.ts";
import { type Gazetteer, makePlacer } from "./news/place.ts";
import { withoutReprints } from "./news/reprints.ts";
import { topicOf } from "./news/topic.ts";
import { report } from "./report.ts";

const FILE = join(ROOT, "public", "now", "now.json");
/** The same file with only what the site lists: a quicker first view (src/scene/now.ts). */
const DAY_FILE = join(ROOT, "public", "now", "now-24h.json");
const now = Date.now();
const seen = new Date(now).toISOString().replace(/\.\d{3}Z$/, "Z");

const previous = NowFile.safeParse(await readJson(FILE).catch(() => null));
const known = new Map<string, Headline>(
  previous.success ? previous.data.headlines.map((h) => [h.id, h]) : [],
);

// All feeds are asked at once (each outlet has its own server), so a slow or dead one costs the
// run its own 20 seconds at most, however many outlets there are.
const feeds = await Promise.allSettled(
  OUTLETS.map(async (outlet) => {
    const res = await fetch(outlet.feed, {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`${res.status}`);
    return parseFeed(await res.text(), outlet.id, seen, outlet.skip);
  }),
);
const status: NowFile["outlets"] = [];
OUTLETS.forEach((outlet, i) => {
  const feed = feeds[i];
  if (feed?.status !== "fulfilled") {
    const err: unknown = feed?.reason;
    status.push({ id: outlet.id, ok: false, items: 0 });
    console.log(`  ${outlet.name}: failed (${err instanceof Error ? err.message : String(err)})`);
    return;
  }
  for (const h of feed.value) {
    const before = known.get(h.id);
    // First sight wins: a re-dated item keeps the time we first saw it.
    known.set(h.id, before ? { ...h, seen: before.seen } : h);
  }
  status.push({ id: outlet.id, ok: true, items: feed.value.length });
  console.log(`  ${outlet.name}: ${feed.value.length} headlines`);
});

const headlines = withoutReprints(
  [...known.values()].filter((h) => now - Date.parse(h.t) <= KEEP_MS),
).sort((a, b) => b.t.localeCompare(a.t));

const gazetteer = (await readJson(join(ROOT, "scripts", "news", "places.json"))) as Gazetteer;
const countries = z
  .array(Country)
  .parse(await readJson(join(ROOT, "public", "geo", "countries.json")));
const placer = makePlacer(gazetteer, countries);

const groups = clusterHeadlines(headlines, placer);
const heats = groups.map((g) => heatOf(g.headlines, now));
const heat = normalise(heats.map((h) => h.raw));
const clusters: Cluster[] = groups
  .map((g, i): Cluster => {
    const oldest = [...g.headlines].sort((a, b) => a.t.localeCompare(b.t));
    const outlets = [...new Set(oldest.map((h) => h.outlet))];
    const topic = topicOf(g.headlines);
    // Where it happened, or nothing: a wrong place costs more than a missing one.
    const place = placer.where(
      g.headlines.map((h) => h.title),
      topic,
    );
    // The reader's region (ADR-0023): the country's; for a region without one (the Gaza Strip,
    // the Strait of Hormuz), the nearest country's.
    const country = place
      ? place.country
        ? countries.find((x) => x.code === place.country)
        : nearestCountry(place.lon, place.lat, countries)
      : undefined;
    const region = regionOf(country?.code, country?.continent);
    return {
      id: oldest[0]?.id ?? "",
      title: g.title,
      headlines: g.headlines.map((h) => h.id),
      outlets,
      first: oldest[0]?.t ?? seen,
      last: g.headlines[0]?.t ?? seen,
      topic,
      ...(place ? { place } : {}),
      ...(region ? { region } : {}),
      heat: heat[i] ?? 0,
      breaking: heats[i]?.breaking ?? false,
      ...(heats[i]?.why.length ? { why: heats[i]?.why ?? [] } : {}),
    };
  })
  .sort((a, b) => b.heat - a.heat || b.last.localeCompare(a.last));

// Context for the stories readers will open first (ADR-0019): Earthlog's film of the same
// story from the last week's editions, and a background card from Wikipedia for the hottest.
const editionsDir = join(ROOT, "public", "editions");
const recent: { date: string; stories: Edition["stories"]; films: Set<string> }[] = [];
for (const d of await readdir(editionsDir).catch(() => [] as string[])) {
  if (now - Date.parse(`${d}T00:00:00Z`) > 8 * 86_400_000) continue;
  const e = Edition.safeParse(
    await readJson(join(editionsDir, d, "edition.json")).catch(() => null),
  );
  if (!e.success) continue;
  const films = new Set(await readdir(join(editionsDir, d, "stories")).catch(() => [] as string[]));
  recent.push({ date: d, stories: e.data.stories, films });
}
const titleOf = new Map(headlines.map((h) => [h.id, h.title]));
const filmFor = matchFilms(
  clusters.map((c) => ({ id: c.id, headlines: c.headlines })),
  headlines,
  recent,
  placer,
);
let cards = 0;
for (const c of clusters) {
  const film = filmFor.get(c.id);
  if (film) c.film = film;
  if (cards >= 60) continue;
  try {
    const context = await findContext(
      c.headlines.flatMap((id) => titleOf.get(id) ?? []),
      placer,
    );
    if (context) {
      c.context = context;
      cards++;
    }
  } catch {
    // Wikipedia unreachable this run: the story simply has no card.
  }
}
console.log(
  `  context: ${cards} background cards, ${filmFor.size} stories linked to Earthlog films`,
);

// Films for the stories of the last 24 hours (ADR-0020), hottest first, each validated like
// an edition film: by the lens of the article its headlines name; else, for a story two or
// more outlets told, by its place (the week in that country, what it is, its economy), else
// the short film. A lone report gets a film only through its own article (ADR-0021): a
// country's charts don't explain one local headline, and a feed that names a country in
// every headline (AllAfrica) would otherwise fill Now with them. A film that fails falls back
// to the next kind. Films of earlier runs stay beside them (scripts/news/keep.ts).
const filmsDir = join(ROOT, "public", "now", "films");
const byId = new Map(headlines.map((h) => [h.id, h]));
const told = (c: Cluster) => c.headlines.flatMap((id) => byId.get(id) ?? []);
const since = now - 24 * 3_600_000;
const kinds = { lens: 0, place: 0, short: 0 };
let made = 0;
const ok = (f: NowFilm | undefined, what: string, c: Cluster): f is NowFilm => {
  if (!f) return false;
  // Schema first (lengths, formats): one bad film must never stop the run.
  const shape = Scene.safeParse(f.scene);
  const errors = shape.success
    ? validateBundle(f)
    : [`scene: ${shape.error.issues[0]?.path.join(".")} ${shape.error.issues[0]?.message}`];
  if (!errors.length && f.scene.chapters.length >= 3) return true;
  console.log(`  ${what} film failed for "${c.title.slice(0, 50)}": ${errors[0] ?? "too short"}`);
  return false;
};
for (const c of clusters) {
  if (made >= 120) break;
  if (!c.headlines.some((id) => Date.parse(byId.get(id)?.t ?? "") >= since)) continue;
  let film: NowFilm | undefined;
  let kind: keyof typeof kinds | undefined;
  const attempt = async (what: keyof typeof kinds, make: () => Promise<NowFilm | undefined>) => {
    if (film) return;
    try {
      const f = await make();
      if (ok(f, what, c)) {
        film = f;
        kind = what;
      }
    } catch (err) {
      console.log(
        `  ${what} film failed for "${c.title.slice(0, 50)}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };
  if (c.context) await attempt("lens", () => buildLensFilm(c, byId, countries, seen, clusters));
  const agreed = independentOutlets(told(c)).length >= 2;
  if (agreed && (c.place?.country || c.place?.basis === "region"))
    await attempt("place", () => buildPlaceFilm(c, byId, clusters, countries, seen));
  if (agreed) await attempt("short", async () => buildNowFilm(c, byId, seen));
  const done = film as NowFilm | undefined;
  if (!done || !kind) continue;
  const out = join(filmsDir, c.id);
  // Its last version goes whole: this one may have fewer map files.
  await rm(out, { recursive: true, force: true });
  for (const layer of done.layers)
    await writeJson(join(out, "data", `${layerKey(layer)}.json`), LayerData.parse(layer), false);
  await writeJson(join(out, "scene.json"), Scene.parse(done.scene), false);
  await writeJson(join(out, "evidence.json"), done.evidence, false);
  await writeJson(join(out, "sources.json"), done.sources, false);
  c.nowFilm = true;
  kinds[kind]++;
  made++;
}
console.log(
  `  films: ${made} made (${kinds.lens} by a lens, ${kinds.place} by place, ${kinds.short} short)`,
);
let filmed = "";
try {
  const { index, gone } = await keepFilms(filmsDir, clusters, headlines, seen);
  filmed = `${made} films made, ${index.length - made} earlier ones kept, ${gone.length} removed`;
  console.log(`  ${filmed}`);
  for (const { id, why } of gone)
    if (why !== "expired") console.log(`  film ${id} removed: ${why}`);
} catch (err) {
  // Without a list the site can't call a film current; a stale list would.
  await rm(join(filmsDir, "index.json"), { force: true });
  console.log(
    `::warning::films/index.json not written: ${err instanceof Error ? err.message : err}`,
  );
}

// Hard news one outlet has reported so far: a plain card on Now, no film (ADR-0023). Decided
// last, once it is known which lone reports are stories through their own article.
// Every candidate is compared with every headline, so each headline is read once.
const once = <T>(read: (text: string) => T) => {
  const known = new Map<string, T>();
  return (text: string): T => {
    if (!known.has(text)) known.set(text, read(text));
    return known.get(text) as T;
  };
};
const picked = pickCards(
  clusters.filter((c) => !worthListing(c, told(c))),
  headlines,
  {
    common: commonWords(headlines.map((h) => h.title)),
    mask: once((text) => placer.mask(text)),
    country: once((text) => placer.place([text])?.country),
  },
  now,
);
for (const c of picked) c.card = true;
console.log(`  cards: ${picked.length} lone reports shown as cards`);

const file = NowFile.parse({ version: 1, generatedAt: seen, outlets: status, headlines, clusters });
const bytes = await writeJson(FILE, file, false);
const dayBytes = await writeJson(DAY_FILE, lastDay(file), false);

const multi = clusters.filter((c) => independentOutlets(told(c)).length > 1);
console.log(
  `✓ ${headlines.length} headlines, ${clusters.length} stories (${multi.length} told by 2+ outlets) → public/now/now.json (${(bytes / 1024).toFixed(0)} KB), now-24h.json (${(dayBytes / 1024).toFixed(0)} KB)`,
);
// A listed film that isn't there is a dead end for a visitor: say so loudly, publish anyway.
const missing = await missingFilms(filmsDir, clusters);
if (missing.length)
  console.log(
    `::warning::now.json lists ${missing.length} films that are missing or broken in films/: ${missing.join(", ")}`,
  );
for (const c of clusters.slice(0, 12))
  console.log(
    `  ${String(c.heat).padStart(3)} ${c.breaking ? "BREAKING " : ""}${c.topic.padEnd(9)} ${String(c.outlets.length).padStart(2)} outlets  ${c.title.slice(0, 70)}  · ${c.place ? `${c.place.name} (${c.place.basis})` : "no place"}`,
  );

const failed = status.filter((s) => !s.ok).map((s) => s.id);
report(`### News ${seen}`);
report(
  `- ${headlines.length} headlines from ${status.length - failed.length}/${status.length} outlets; ${multi.length} stories told by 2+ outlets${failed.length ? `; **failed: ${failed.join(", ")}**` : ""}`,
);
if (filmed) report(`- ${filmed}`);
if (missing.length) report(`- **Films listed but missing: ${missing.join(", ")}**`);
