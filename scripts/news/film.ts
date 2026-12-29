// Films for the stories of "Now" (ADR-0020), every caption cited, no AI.
// A film holds only what is about its own event (ADR-0030): its own headlines, each new fact
// once and the newest death toll first (scripts/lenses/event.ts), the Current events item about
// it, and its article when there is one. What its kind adds comes from the lens of the article
// about the event itself (a quake's shaking, a match's result), or from World Bank figures when
// the story is about the economy. Never the country, its other news, the readers or the
// coverage: outlets and sources stay in the film's sources, one tap away. With fewer than two
// facts there is no film.
// Built in story time like edition films. The film's day is the day of its latest headline;
// earlier ones are cited on it, with their own date and time in the label and the caption.
import { join } from "node:path";
import { z } from "zod";
import { type EditionStory, LENS_INFO, type Lens } from "../../src/scene/edition.ts";
import { countryName } from "../../src/scene/geo.ts";
import type { Cluster, ClusterPlace, Headline } from "../../src/scene/headlines.ts";
import { outletById } from "../../src/scene/outlets.ts";
import {
  Country,
  type Evidence,
  type LayerData,
  Scene,
  type Source,
} from "../../src/scene/schema.ts";
import { LENS_TOPIC, TOPIC_LABEL, type Topic } from "../../src/scene/topics.ts";
import { validateBundle } from "../../src/scene/validate.ts";
import { ROOT, readJson } from "../bake/lib.ts";
import { parsePortal, portalTitle, wikinewsSource } from "../bake/wikinews.ts";
import { lensFromTypes } from "../edition/lens.ts";
import { fetchEntities, fetchQids } from "../edition/sources.ts";
import { editChapters, MAX_CAPTION, plainName, quotesBalanced, tidy } from "../lenses/editor.ts";
import {
  type Item,
  inStory,
  isNews,
  reader,
  type Telling,
  type Tokens,
  tellEvent,
} from "../lenses/event.ts";
import { buildFilm, type ChapterDraft, layerKey, type Shot } from "../lenses/film.ts";
import { LENS_FILMS } from "../lenses/index.ts";
import {
  contextIsTheEvent,
  dateMatch,
  fetchNews,
  fetchRevision,
  type NewsSentences,
  type Sentence,
} from "../lenses/news-context.ts";
import { namesAny, privateInStory, privatePeople, withoutNames } from "../lenses/private-people.ts";
import { titleCredit } from "../lenses/title.ts";

export interface NowFilm {
  scene: Scene;
  evidence: Evidence[];
  sources: Source[];
  layers: LayerData[];
}

const name = (id: string) => outletById(id)?.name ?? id;

/**
 * A story's reports: every headline of its cluster, cited as evidence of the film's day (the
 * day of the latest one) at day precision, with its own date and time in the label.
 */
export function storyReports(cluster: Cluster, byId: Map<string, Headline>, at: string) {
  const all = cluster.headlines
    .flatMap((id) => byId.get(id) ?? [])
    .sort((a, b) => a.t.localeCompare(b.t));
  const date = cluster.last.slice(0, 10);
  const dayStart = `${date}T00:00:00Z`;
  // Headlines that name a private person are linked, never quoted (RESPONSIBLE-USE, rule 8).
  const people = privateInStory(
    { title: cluster.title, about: cluster.context?.text },
    all.map((h) => h.title),
  );
  const idOf = (h: Headline) => `news:${h.outlet}:${h.id}`;
  const evidence = all.map((h) =>
    withoutNames<Evidence>(
      {
        id: idOf(h),
        kind: "report",
        source: `outlet:${h.outlet}`,
        t: dayStart,
        precision: "day",
        label: `${name(h.outlet)}: ${h.title} (${h.t.startsWith(date) ? "" : `${h.t.slice(0, 10)} `}${h.t.slice(11, 16)} UTC)`,
        url: h.url,
        quote: h.title,
      },
      people,
    ),
  );
  const sources: Source[] = [...new Map(all.map((h) => [h.outlet, h])).values()].map((h) => ({
    id: `outlet:${h.outlet}`,
    name: name(h.outlet),
    url: outletById(h.outlet)?.homepage ?? h.url,
    license: "Headline and link only, quoted with attribution; © the outlet",
    attribution: name(h.outlet),
    retrievedAt: at,
  }));
  const quotable = all.filter((h) => !namesAny(h.title, people));
  return { all, date, dayStart, people, idOf, evidence, sources, quotable };
}

/** The lens a topic implies when no article says more. */
const TOPIC_LENS: Partial<Record<Topic, Lens>> = { conflict: "conflict" };

/** A story about the economy itself: only then are a country's figures part of the story. */
const ECONOMY =
  /\b(?:inflation|GDP|econom(?:y|ic growth)|recession|unemployment|jobless|interest rates?|central bank|cost of living|devalu\w+|consumer prices)\b/i;

/** Chapters of a lens that are about the event itself, not its country, readers or coverage. */
const EVENT_CHAPTERS = new Set([
  "The journey",
  "The site",
  "The aircraft",
  "On board",
  "Minute by minute",
  "The investigation",
  "Day by day",
  "Sides and figures",
  "Figures",
  "Status",
  "The earthquake",
  "The shaking",
  "Who felt it",
  "Launch",
  "Landing",
  "The venue",
  "The result",
  "Seats that changed party",
  "The new House",
  "The House",
  "The new parliament",
  "Seats won",
  "Share of the vote",
]);

/**
 * An article about the event itself: its title carries the year, or it opens on the event, dated
 * with its year ("celebrated on 26 December" is a holiday of every year).
 */
const isOwnArticle = (title: string, found: NewsSentences, date: string) =>
  /\b20\d{2}\b/.test(title) ||
  (/\b20\d{2}\b/.test(found.context?.text ?? "") && contextIsTheEvent(found, date));

/** A biography's opening: "Name (born 28 September 1947) is …". */
const BIOGRAPHY = /^[^.(]{3,80}\((?:born [^)]*|[^)]*\d{4}\s*[–-]\s*[^)]*)\d{4}\) (?:is|was) /;

/** How the camera sees the place, chapter by chapter; without one, how it turns the globe. */
const VIEWS = {
  arrive: { far: 1.8, pitch: -56, heading: 0, lon: 10 },
  near: { far: 1, pitch: -42, heading: 12, lon: -20 },
  side: { far: 1.3, pitch: -48, heading: -18, lon: 40 },
  low: { far: 0.8, pitch: -38, heading: 26, lon: 80 },
} as const;
type View = keyof typeof VIEWS;

const layerIds = (l: LayerData) => [layerKey(l), l.kind];
const secondsFor = (text: string) => Math.max(5, Math.round(2.5 + text.length / 17));

/** The Current events items of the event's days, with the exact revision they were read from. */
async function currentEvents(from: string, date: string, at: string) {
  const items: Item[] = [];
  const evidence: Evidence[] = [];
  const sources: Source[] = [];
  const end = Date.parse(`${date}T00:00:00Z`);
  // At most four days: a wrong first date must not ask Wikipedia for years of pages.
  const start = Math.max(Date.parse(`${from}T00:00:00Z`), end - 4 * 86_400_000);
  for (let t = end; t >= start; t -= 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    const page = await fetchRevision(portalTitle(d).replace(/_/g, " ")).catch(() => undefined);
    if (!page) continue;
    const url = `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(portalTitle(d))}&oldid=${page.revid}`;
    const source = `wikipedia-ce-${d}`;
    sources.push({ ...wikinewsSource(d, page.revid, at), id: source });
    parsePortal(page.wikitext).forEach((raw, i) => {
      const id = `wiki:${d}:${i + 1}`;
      const outlet = raw.sources[0]?.name.replace(/\s*\{\{.*$/, "").replace(/^.* via /, "");
      if (!outlet) return;
      items.push({ id, date: d, text: raw.text, source: outlet });
      evidence.push({
        id,
        kind: "report",
        source,
        t: `${date}T00:00:00Z`,
        precision: "day",
        label: `Wikipedia, Current events, ${d}: ${raw.text}`,
        quote: raw.text,
        url,
        links: raw.sources,
      });
    });
  }
  return { items, evidence, sources };
}

/** What the story's article adds about the event, and who the person it is about is. */
async function fromArticle(
  context: NonNullable<Cluster["context"]>,
  telling: Telling,
  date: string,
  read: (text: string) => Tokens,
) {
  const found = await fetchNews(context.title, date);
  if (!found) return undefined;
  const own = isOwnArticle(found.revision.title, found, date);
  const subject = plainName(found.revision.title);
  const about = new Set([...read(subject).what]);
  const usable = (s: Sentence) => {
    const text = tidy(s.text).replace(/^(?:He|She|It)\b/, subject);
    if (text.length > MAX_CAPTION || !quotesBalanced(text)) return undefined;
    // "PST on December 27, when …": the tail of a sentence cut at "a.m.".
    return /^(?:[A-Z]{2,4} on|They|These|Those|This|That|Such|Both|Its|Their|His|Her)\b/.test(text)
      ? undefined
      : text;
  };
  const first = found.context;
  const bio = first && !own && BIOGRAPHY.test(first.text) ? first : undefined;
  const who = bio && usable({ ...bio, text: bio.text.replace(/ \([^)]*\)/, "") });
  const named = new RegExp(`\\b${plainName(found.revision.title).split(" ").at(-1)}\\b`, "u");
  const facts: { text: string; sentence: Sentence; t: string }[] = [];
  const told = new Set(telling.told);
  const picked = own && found.context ? [found.context, ...found.news] : found.news;
  for (const s of picked) {
    const text = usable(s);
    if (!text) continue;
    const m = dateMatch(s.text, date);
    if (s !== found.context && (!m || m.month || m.days < -4 || m.days > 1)) continue;
    const tokens = read(text);
    // An article about a person holds many events: the sentence must share this one's words.
    const event = {
      what: new Set([...tokens.what].filter((w) => !about.has(w))),
      where: tokens.where,
    };
    if (!own && !inStory(event, telling.core)) continue;
    if (!isNews(tokens, told, 0.34)) continue;
    // "She made her first appearance": only after a caption that says who.
    if (!who && !own && /\b(?:he|she|his|her)\b/.test(text) && !named.test(text)) continue;
    for (const w of tokens.what) told.add(w);
    const day = Date.parse(`${date}T12:00:00Z`) + (m && !m.month ? m.days : 0) * 86_400_000;
    facts.push({ text, sentence: s, t: new Date(day).toISOString() });
    if (facts.length >= 3) break;
  }
  return {
    own,
    facts,
    who: bio && who ? { text: who, sentence: bio } : undefined,
    revision: found.revision,
  };
}

/**
 * The film of a Now story (ADR-0020, ADR-0030): its own reports, each new fact once, the Current
 * events item and the article about the event, and nothing about its country, its readers or
 * its coverage. Undefined when fewer than two facts are known: the story keeps its headline.
 */
export async function buildEventFilm(
  cluster: Cluster,
  byId: Map<string, Headline>,
  countries: Country[],
  at: string,
): Promise<NowFilm | undefined> {
  const r = storyReports(cluster, byId, at);
  const { date, dayStart } = r;
  if (!r.quotable.length) return undefined;
  const read = reader(countries);
  const reports = r.quotable.map((h) => ({ ...h, evidence: r.idOf(h) }));
  const from = new Date(Date.parse(cluster.first) - 86_400_000).toISOString().slice(0, 10);
  const portal = await currentEvents(from, date, at);
  const telling = tellEvent({
    title: cluster.title,
    date,
    attacks: cluster.topic === "conflict",
    reports,
    place: cluster.place,
    items: portal.items.filter((i) => !privatePeople([i.text], cluster.title).length),
    read,
  });
  if (!telling) return undefined;

  const evidence = new Map([...r.evidence, ...portal.evidence].map((e) => [e.id, e]));
  const context = cluster.context;
  const article = context ? await fromArticle(context, telling, date, read) : undefined;
  const quote = (s: Sentence) => {
    const rev = article?.revision;
    if (!rev) return "";
    const id = `wiki:rev:${rev.revid}:${s.index}`;
    evidence.set(id, {
      id,
      kind: "report",
      source: "wikipedia-article",
      t: dayStart,
      precision: "day",
      label: `Wikipedia, "${rev.title}" (revision of ${rev.timestamp.slice(0, 16).replace("T", " ")} UTC)`,
      quote: s.text,
      url: `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(rev.title.replace(/ /g, "_"))}&oldid=${rev.revid}`,
    });
    return id;
  };

  // ── The captions, in order ──
  type Beat = ChapterDraft["beats"][number];
  const strip = ({ text, cites }: Beat): Beat => ({ text, cites });
  const opening: Beat[] = [strip(telling.opening)];
  const facts = (article?.facts ?? []).map((f) => ({
    text: f.text,
    cites: [quote(f.sentence)],
    t: f.t,
  }));
  const known = 1 + telling.rest.length + facts.length;
  const place = cluster.place;
  const country = place?.country ? countries.find((c) => c.code === place.country) : undefined;
  const economy = !!country && cluster.topic === "business" && ECONOMY.test(telling.opening.text);
  if (known < 2 && !economy) return undefined;
  if (article?.who) opening.push({ text: article.who.text, cites: [quote(article.who.sentence)] });
  // In time order: what came before the opening, what else is known, the newest report last.
  const newest = telling.rest.at(-1);
  const latest = newest && newest.t >= telling.reported ? newest : undefined;
  const others = [...facts, ...telling.rest.filter((c) => c !== latest)].sort((a, b) =>
    a.t.localeCompare(b.t),
  );
  const isBefore = (c: { t: string }) =>
    Date.parse(telling.opening.t) - Date.parse(c.t) > 3 * 3_600_000;
  const before = article?.own ? [] : others.filter(isBefore).map(strip);
  const middle = others.filter((c) => article?.own || !isBefore(c)).map(strip);

  // ── Pictures: the place, its country's outline, a camera that keeps moving ──
  const range = place?.basis === "country" ? 3.4e6 : place?.basis === "region" ? 1.8e6 : 9e5;
  const shot = (view: View): Shot => {
    const v = VIEWS[view];
    if (!place) return { lon: v.lon, lat: 22, range: 2.2e7, pitch: -85, motion: "still" };
    const away = range * v.far;
    // Tilted shots look north across the place, so the target sits a little south of it.
    return {
      lon: place.lon,
      lat: place.lat - away / 1.6e6,
      range: away,
      pitch: v.pitch,
      heading: v.heading,
    };
  };
  const chapter = (title: string, beats: Beat[], view: View): ChapterDraft => ({
    title,
    seconds: beats.reduce((s, b) => s + secondsFor(b.text), view === "arrive" ? 2 : 0),
    shot: shot(view),
    beats,
  });

  const lensChapters: ChapterDraft[] = [];
  const topicLens = cluster.topic === "conflict" ? "conflict" : "general";
  let lens: Lens = topicLens;
  let parts: { layers: LayerData[]; evidence: Evidence[]; sources: Source[] } | undefined;
  const story: EditionStory = {
    slug: cluster.id,
    lens,
    title: telling.title,
    summary: cluster.title,
    ...(place
      ? {
          place: {
            name: place.name,
            lon: place.lon,
            lat: place.lat,
            ...(place.country ? { country: place.country } : {}),
          },
        }
      : {}),
    heat: cluster.heat,
    sources: cluster.outlets.length,
    related: [],
    evidence: [],
  };
  const articleTitle = article?.revision.title;
  if ((article?.own && articleTitle) || economy) {
    // The kind's own analysis: the shaking, the result, the figures of a story about them.
    const title = article?.own && articleTitle ? articleTitle : countryName(country as Country);
    const qid = (await fetchQids([title])).get(title);
    const types = qid ? ((await fetchEntities([qid])).get(qid)?.items.P31 ?? []) : [];
    const labels = types.length ? await fetchEntities(types) : new Map();
    lens = economy
      ? "economy"
      : (lensFromTypes(types.map((t) => labels.get(t)?.label ?? t)) ??
        TOPIC_LENS[cluster.topic] ??
        "general");
    const film = await LENS_FILMS[lens]({
      date,
      story: {
        ...story,
        lens,
        article: {
          title,
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
          ...(qid ? { qid } : {}),
        },
      },
      evidence: [],
      news: [],
      countries,
      at,
      finish: (chapters, layers) => {
        const keep = chapters.filter((c) =>
          economy
            ? c.title.endsWith(" in numbers") || c.title === "The neighbourhood"
            : EVENT_CHAPTERS.has(c.title),
        );
        lensChapters.push(...keep);
        const shown = new Set(keep.flatMap((c) => c.reveal ?? []));
        const left = layers.filter((l) => layerIds(l).some((k) => shown.has(k)));
        layers.splice(0, layers.length, ...left);
        return keep.length ? keep : chapters.slice(0, 1);
      },
    }).catch(() => undefined);
    if (film && lensChapters.length) parts = film;
    else lensChapters.length = 0;
  }

  if (known < 2 && !lensChapters.length) return undefined;

  const dayLabel = new Date(dayStart).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const chapters: ChapterDraft[] = [chapter("What happened", opening, "arrive")];
  if (before.length) chapters.push(chapter("Before that", before, "low"));
  if (middle.length) chapters.push(chapter("What else is known", middle, "near"));
  chapters.push(...lensChapters);
  if (latest) chapters.push(chapter("The latest", [strip(latest)], "side"));
  // The editor drops a caption that repeats another; a chapter left with none goes too.
  const edited = editChapters(chapters, { title: telling.title, lens });
  const empty = new Set(chapters.filter((c, i) => c.beats.length && !edited[i]?.beats.length));
  chapters.splice(0, chapters.length, ...chapters.filter((c) => !empty.has(c)));
  const who = opening[1];
  if (chapters.length < 3 && who)
    chapters.splice(
      0,
      1,
      chapter("What happened", opening.slice(0, 1), "arrive"),
      chapter("Who", [who], "low"),
    );
  // Two captions are a short film: it closes on the place, or without one on the day, as the
  // camera pulls back.
  if (chapters.length < 3)
    chapters.push({
      title: !place
        ? dayLabel
        : place.basis === "country" && country
          ? countryName(country)
          : place.name,
      seconds: 5,
      shot: shot("low"),
      beats: [],
    });

  const layers: LayerData[] = [...(parts?.layers ?? [])];
  const has = (kind: LayerData["kind"]) =>
    layers.some((l) => l.kind === kind && !("name" in l && l.name));
  const color = LENS_INFO[lens].color;
  if (place && !has("places"))
    layers.push({
      kind: "places",
      places: [{ name: place.name, lon: place.lon, lat: place.lat, primary: true, color }],
    });
  if (country && !has("regions"))
    layers.push({
      kind: "regions",
      regions: [
        { id: country.code, name: country.name, rings: country.rings, color, opacity: 0.16 },
      ],
      legend: [],
    });

  const scene = buildFilm({ date, story: { ...story, lens }, chapters, layers, at });
  // Evidence: what the captions and panels cite, and every report of the event, so each source
  // stays one tap away. Sources: the ones evidence comes from, and the lens's map shapes.
  for (const e of parts?.evidence ?? []) if (!evidence.has(e.id)) evidence.set(e.id, e);
  const cited = new Set([
    ...scene.beats.flatMap((b) => b.cites),
    ...scene.panels.flatMap((p) =>
      p.kind === "line" ? p.series.flatMap((s) => s.cites) : p.items.flatMap((i) => i.cites),
    ),
    ...r.evidence.map((e) => e.id),
  ]);
  const kept = [...evidence.values()].filter((e) => cited.has(e.id));
  const uncited = new Set((parts?.evidence ?? []).map((e) => e.source));
  const sources = [
    ...r.sources,
    ...portal.sources,
    ...(article ? [WIKIPEDIA_ARTICLES(at)] : []),
    ...(parts?.sources ?? []),
  ].filter(
    (s, i, xs) =>
      xs.findIndex((x) => x.id === s.id) === i &&
      (kept.some((e) => e.source === s.id) ||
        ((parts?.sources ?? []).includes(s) && !uncited.has(s.id))),
  );
  if (scene.beats.length < 2) return undefined;
  const label = parts ? LENS_INFO[lens].label : TOPIC_LABEL[cluster.topic];
  return {
    scene: {
      ...scene,
      id: `now-${cluster.id}`,
      subtitle: `${label} · Now · ${dayLabel}${titleCredit(telling.title, r.all)}`,
    },
    evidence: kept,
    sources,
    layers,
  };
}

const WIKIPEDIA_ARTICLES = (at: string): Source => ({
  id: "wikipedia-article",
  name: "Wikipedia articles",
  url: "https://en.wikipedia.org/",
  license: "CC BY-SA 4.0; text quoted and adapted with attribution",
  attribution: "Wikipedia contributors",
  retrievedAt: at,
});

/** The film of a story whose headlines name a Wikipedia article. */
export const buildLensFilm = (
  cluster: Cluster,
  byId: Map<string, Headline>,
  countries: Country[],
  at: string,
  _clusters: Cluster[] = [],
) => buildEventFilm(cluster, byId, countries, at);

/** The film of a story no article explains but whose place is known: never about the place. */
export const buildPlaceFilm = (
  cluster: Cluster,
  byId: Map<string, Headline>,
  _clusters: Cluster[],
  countries: Country[],
  at: string,
) => buildEventFilm({ ...cluster, context: undefined }, byId, countries, at);

/** Without the countries, "Cuba's" and "Cuban" would read as two facts. */
let known: Promise<Country[]> | undefined;
const allCountries = () => {
  known ??= readJson(join(ROOT, "public", "geo", "countries.json")).then((x) =>
    z.array(Country).parse(x),
  );
  return known;
};

/** The film of a story with neither. */
export const buildNowFilm = async (cluster: Cluster, byId: Map<string, Headline>, at: string) =>
  buildEventFilm({ ...cluster, context: undefined }, byId, await allCountries(), at);

/** A film that will load: schema, cross-file rules and at least three chapters. */
function playable(film: NowFilm | undefined): NowFilm | undefined {
  if (!film || film.scene.chapters.length < 3 || !Scene.safeParse(film.scene).success)
    return undefined;
  const errors = validateBundle({
    scene: film.scene,
    evidence: film.evidence,
    sources: film.sources,
  });
  return errors.length ? undefined : film;
}

/**
 * The film of an edition story found by the outlets alone (ADR-0021): made the way a Now story
 * is, from the outlets' headlines of that day stored in the edition (so a rebuild days later
 * needs nothing else). Undefined when only one fact is known: the edition lists it as text.
 */
export async function buildOutletStoryFilm(
  story: EditionStory,
  date: string,
  countries: Country[],
  at: string,
): Promise<NowFilm | undefined> {
  const hs: Headline[] = (story.coverage ?? []).flatMap((c) => {
    const id = c.evidence.split(":")[2];
    return id ? [{ id, outlet: c.outlet, title: c.title, url: c.url, t: c.t, seen: c.t }] : [];
  });
  if (!hs.length) return undefined;
  const byId = new Map(hs.map((h) => [h.id, h]));
  const newest = [...hs].sort((a, b) => b.t.localeCompare(a.t));
  const p = story.place;
  const country = p?.country ? countries.find((c) => c.code === p.country) : undefined;
  const basis: ClusterPlace["basis"] = !country
    ? "region"
    : country.name === p?.name || countryName(country) === p?.name
      ? "country"
      : "city";
  const cluster: Cluster = {
    id: story.slug,
    title: story.title,
    headlines: newest.map((h) => h.id),
    outlets: [...new Set(newest.map((h) => h.outlet).reverse())],
    first: newest.at(-1)?.t ?? `${date}T00:00:00Z`,
    last: newest[0]?.t ?? `${date}T00:00:00Z`,
    topic: story.topic ?? LENS_TOPIC[story.lens],
    ...(p
      ? {
          place: {
            name: p.name,
            lon: p.lon,
            lat: p.lat,
            ...(p.country ? { country: p.country } : {}),
            basis,
          },
        }
      : {}),
    heat: story.heat,
    breaking: false,
    ...(story.article && story.about
      ? { context: { title: story.article.title, url: story.article.url, text: story.about } }
      : {}),
  };
  const film = playable(await buildEventFilm(cluster, byId, countries, at));
  if (!film) return undefined;
  return {
    ...film,
    scene: {
      ...film.scene,
      id: `story-${date}-${story.slug}`,
      subtitle: film.scene.subtitle.replace(" · Now", ""),
    },
  };
}
