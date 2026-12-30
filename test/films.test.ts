// The proof of the hand-made films. The pages they rest on are recorded in test/fixtures/films
// at the exact version the films link to; every quote, number and sum is looked up there.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { placeLabel } from "../src/films/labels.ts";
import { GroundData } from "../src/films/match/data.ts";
import { buildWalls } from "../src/films/match/walls.ts";
import { must } from "../src/films/math.ts";
import { linkedScene, momentLink, sceneLink } from "../src/films/moment-link.ts";
import { FILMS, filmById } from "../src/films/scripts.ts";
import { filmSource, filmSourceLine } from "../src/films/source-line.ts";
import {
  filmPacePlan,
  restingTime,
  sceneAtTime,
  sceneText,
  timeScenes,
} from "../src/films/timing.ts";
import type { Cite, FilmScript, SceneScript } from "../src/films/types.ts";
import { VoicesData } from "../src/films/voices/data.ts";
import { direct } from "../src/films/voices/direction.ts";
import { bend, unpackLand } from "../src/films/voices/geometry.ts";
import { captionSeconds, wallAt } from "../src/scene/pace.ts";
import type { Scene } from "../src/scene/schema.ts";

const json = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

/** Wikitext as a reader sees it: no comments, references, link or bold markup. */
function plain(wikitext: string): string {
  let s = wikitext
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "");
  for (let i = 0; i < 3; i++)
    s = s
      .replace(/\{\{(?:nowrap|lang\|[a-z]+|transl?\|[a-z]+)\|([^{}]*)\}\}/g, "$1")
      .replace(/\{\{[^{}]*\}\}/g, "");
  return s;
}

/** Only typography may differ: curly or straight quotes, kinds of space. Never a word. */
const words = (s: string) =>
  s
    .replace(/[\u200b\u200c\u2060]/g, "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

interface Page {
  title: string;
  revid: number;
  wikitext: string;
}
const page = (name: string) => json(`test/fixtures/films/${name}.json`) as Page;
const reactions = page("reactions");
const tour = page("tour");
const PAGES: Record<string, Record<string, Page>> = {
  "the-world-answers": { reactions },
  "the-unfinished-flag": { tour },
};
/** The short passages quoted from reports and statements we opened ourselves. */
const ORIGINALS = json("test/fixtures/films/originals.json") as Record<
  string,
  { url: string; title: string; dated: string | null; read: string; passages: string[] }
>;
const original = (url: string | undefined) => Object.values(ORIGINALS).find((o) => o.url === url);
const teams = json("test/fixtures/films/first-test-teams.json") as {
  players: Record<string, string[]>;
};

/** A field such as "2nd Test/score-team1-inns1" on the tour page. */
function tourField(key: string): string {
  const [section, name] = key.split("/");
  const text = must(plainFields.split(`===${section}===`)[1], key).split("\n==")[0] ?? "";
  const line = text.split("\n").find((l) => l.startsWith(`| ${name} `));
  return must(line, key).replace(/^[^=]*=\s*/, "");
}
const plainFields = tour.wikitext
  .replace(/<ref[\s\S]*?<\/ref>/g, "")
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");

/** What the source holds at a figure's key. */
function lookUp(key: string): string {
  if (key === "countries") return String(statements().length);
  if (key.startsWith("teams/")) return must(teams.players[key.slice(6)], key).join(", ");
  if (key.startsWith("yougov/")) {
    const row = must(ORIGINALS.yougov).passages.find((p) => p.startsWith(key.slice(7)));
    return must(row, key).slice(key.length - 7);
  }
  return tourField(key);
}

/** The entries under "Countries" on the reactions page: name and statement. */
function statements(): { name: string; text: string }[] {
  // References first: some run over several lines.
  const w = reactions.wikitext.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "");
  const part = w.slice(w.search(/==\s*Countries/), w.search(/==\s*International organizations/));
  return [...part.matchAll(/^\*\s*\{\{\s*flag\s*\|\s*([^}|]+)\}\}(.*)$/gim)].map((m) => ({
    name: must(m[1]).trim(),
    text: words(plain(must(m[2]))).replace(/^:\s*/, ""),
  }));
}

/** Numbers written with digits, without thousands marks or the zero of "02:57". */
const numbers = (s: string) =>
  (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, "").replace(/^0(?=\d)/, ""));

const evidence = (cites: readonly Cite[]) =>
  cites.flatMap((c) => [
    ...(c.quotes ?? []),
    ...(c.figures ?? []).map((f) => f.value),
    ...(c.sums ?? []),
  ]);

/** What is wrong with a scene's proof. Empty when nothing is. */
function problems(film: FilmScript, s: SceneScript): string[] {
  const out: string[] = [];
  if (s.cites.length === 0) out.push("no citation");
  for (const c of s.cites) {
    if (!film.sources[c.source]) out.push(`unknown source ${c.source}`);
    if (!c.quotes?.length && !c.figures?.length) out.push(`${c.source}: nothing quoted`);
    const wiki = PAGES[film.id]?.[c.source];
    const read = wiki
      ? [plain(wiki.wikitext)]
      : (original(film.sources[c.source]?.url)?.passages ?? []);
    for (const q of c.quotes ?? [])
      if (!read.some((p) => words(p).includes(words(q)))) out.push(`not on the page: ${q}`);
    for (const f of c.figures ?? [])
      if (!new RegExp(`^${f.value.replace(/[()/]/g, "\\$&")}(?![\\d])`).test(lookUp(f.key)))
        out.push(`${f.key} is ${lookUp(f.key)}, not ${f.value}`);
    const known = new Set([
      ...numbers([...(c.quotes ?? []), ...(c.figures ?? []).map((f) => f.value)].join(" ; ")),
      ...(s.key ?? []).map((k) => String(k.count)),
      "1", // "one more to win"
    ]);
    for (const sum of c.sums ?? []) {
      const [work = "", result = ""] = sum.split(" = ");
      let total = 0;
      let op = "+";
      for (const token of work.split(" ")) {
        if (/^[+\-/]$/.test(token)) {
          op = token;
          continue;
        }
        if (!known.has(token)) out.push(`${sum}: where is ${token} from?`);
        const n = Number(token);
        total = op === "+" ? total + n : op === "-" ? total - n : total / n;
      }
      if (Math.abs(total - Number(result)) > 0.005) out.push(`${sum} is wrong`);
      known.add(result);
    }
  }
  const proof = new Set(evidence(s.cites).flatMap(numbers));
  for (const n of numbers(sceneText(s)))
    if (!proof.has(n) && !(s.id === "total" && (n === "4" || n === "10")))
      out.push(`${n} is not in the evidence`);
  // Words between quotation marks are someone's own words.
  const said = words(evidence(s.cites).join(" ")).toLowerCase();
  for (const [, q = ""] of `${s.main} ${s.more}`.matchAll(/“([^”]+)”/g))
    if (
      !said.includes(
        words(q)
          .toLowerCase()
          .replace(/[.…\s]+$/, ""),
      )
    )
      out.push(`“${q}” is not in the evidence`);
  // Every place and person the scene names is in the words it cites, or in our note on them.
  const cited = words(
    s.cites
      .flatMap((c) => [
        ...(c.quotes ?? []),
        ...(c.figures ?? []).flatMap((f) => [f.label, f.value]),
        c.how ?? "",
      ])
      .join(" "),
  );
  for (const name of names(s))
    if (!(ALIASES[name] ?? [name]).some((n) => cited.includes(n)))
      out.push(`${name} is not in the evidence`);
  return out;
}

/** The same thing in a source's own spelling. */
const ALIASES: Record<string, string[]> = {
  American: ["US ", "U.S."],
  America: ["US ", "U.S.", "United States"],
  December: ["December", "Dec."],
  US: ["US ", "U.S."],
};

/** Capitalised words that are not just the start of a sentence, and all known names that are. */
function names(s: SceneScript): string[] {
  const START =
    /^(After|At|Cape|Each|Earthlog|Excellent|Experts|Four|Here|His|In|It|Latin|More|No|Nothing|Now|On|One|President|So|South|Test|The|Then|These|They|We|What)$/;
  return [...words(`${s.main} ${s.more}`).matchAll(/[A-Z][\p{L}-]+/gu)]
    .map((m) => m[0])
    .filter((n) => !START.test(n));
}

describe.each(FILMS)("$title", (film) => {
  it("proves every line, number and quote from the recorded page", () => {
    const wrong = film.scenes.flatMap((s) => problems(film, s).map((p) => `${s.id}: ${p}`));
    expect(wrong).toEqual([]);
  });

  it("links to the exact version that was read, with its licence", () => {
    for (const [id, p] of Object.entries(PAGES[film.id] ?? {})) {
      expect(film.sources[id]?.url).toBe(`https://en.wikipedia.org/w/index.php?oldid=${p.revid}`);
      expect(film.sources[id]?.license).toBe("CC BY-SA 4.0");
    }
  });

  it("dates each report we opened, and opens that report", () => {
    for (const [id, s] of Object.entries(film.sources)) {
      if (s.license !== "short quotation") continue;
      const o = must(original(s.url), id);
      const day = o.dated && `${Number(o.dated.slice(8))} December`;
      expect(o.dated ?? "2026-12", id).toMatch(/^2026-12/);
      expect(filmSource(s).when, id).toBe(day ?? "read 30 December");
      expect(s.version, id).toBe(`${day ? `${day} 2026, ` : ""}read 30 December 2026`);
    }
  });

  it("names who says it under every line, Wikipedia last and as background", () => {
    for (const s of film.scenes) {
      const { shown } = filmSourceLine(s.cites, film.sources);
      expect(shown.length, s.id).toBeGreaterThan(0);
      for (const x of shown) {
        expect(x.name).not.toMatch(/:/);
        expect(x.url).toMatch(/^https:/);
        if (x.name === "Wikipedia") expect(x).toMatchObject({ background: true });
      }
      const kinds = shown.map((x) => x.background ?? false);
      expect(kinds, s.id).toEqual([...kinds].sort((a, b) => Number(a) - Number(b)));
    }
  });

  it("gives every scene its reading time, at every pace, by the site's rule", () => {
    const scenes = timeScenes(film);
    for (const pace of ["slow", "normal", "fast"] as const) {
      const plan = filmPacePlan(scenes, pace);
      for (const s of scenes) {
        const wall = (wallAt(plan, (s.t + s.d) * 1000) - wallAt(plan, s.t * 1000)) / 1000;
        expect(wall + 1e-6).toBeGreaterThanOrEqual(captionSeconds(sceneText(s), pace));
      }
    }
  });

  it("names no day that moves", () => {
    for (const s of film.scenes)
      expect(sceneText(s)).not.toMatch(/\b(today|tonight|yesterday|tomorrow|last night)\b/i);
  });

  it("rests inside the scene it shows as a still", () => {
    const scenes = timeScenes(film);
    scenes.forEach((s, i) => {
      expect(sceneAtTime(scenes, restingTime(s))).toBe(i);
    });
  });
});

describe("the proof itself", () => {
  const film = must(filmById("the-world-answers"));
  const good = must(film.scenes.find((s) => s.id === "home"));
  const cite = must(good.cites[0]);
  it("refuses a scene without a citation", () => {
    expect(problems(film, { ...good, cites: [] })).toContain("no citation");
  });
  it("refuses a number the evidence doesn't have", () => {
    expect(problems(film, { ...good, more: "53% disapproved." })).toContain(
      "53 is not in the evidence",
    );
  });
  it("refuses a quote that is not on the page word for word", () => {
    const quotes = ["A YouGov poll found that 52% of adults disapproved, 26% and 22%"];
    expect(problems(film, { ...good, cites: [{ ...cite, quotes }] })[0]).toMatch(/not on the page/);
  });
  it("refuses a place the evidence doesn't name", () => {
    expect(problems(film, { ...good, main: "In Peru, people were split too." })).toContain(
      "Peru is not in the evidence",
    );
  });
  it("refuses words in quotation marks nobody said, and a wrong sum", () => {
    expect(problems(film, { ...good, main: "“A crime.”" })[0]).toMatch(/not in the evidence/);
    expect(problems(film, { ...good, cites: [{ ...cite, sums: ["43 + 9 = 53"] }] })[0]).toMatch(
      /is wrong/,
    );
  });
});

describe("the world answers: the countries", () => {
  const data = VoicesData.parse(json("public/films/the-world-answers/data.json"));
  const film = must(filmById("the-world-answers"));

  it("has every country of the page once, with its statement word for word", () => {
    const onPage = new Map(statements().map((s) => [s.name, s.text]));
    expect(data.said).toHaveLength(102);
    expect(new Set(data.said.map((s) => s.code)).size).toBe(102);
    const wrong = data.said.filter((s) => onPage.get(s.name) !== words(s.text)).map((s) => s.name);
    expect(wrong).toEqual([]);
  });

  it("counts on the key what is sorted in the data", () => {
    const key = must(film.scenes.find((s) => s.key)?.key);
    expect(key.map((k) => k.count)).toEqual(
      [1, 2, 3, 4].map((g) => data.said.filter((s) => s.group === g).length),
    );
  });

  it("puts the countries a scene names on the side the scene gives them", () => {
    const group = (name: string) => data.said.find((s) => s.name === name)?.group;
    for (const n of ["Colombia", "Argentina", "El Salvador"]) expect(group(n), n).toBe(3);
    for (const n of ["Brazil", "Mexico", "Uruguay", "France", "Spain", "Norway"])
      expect(group(n), n).toBe(1);
  });

  it("has all 102 spoken when the film says so, and unpacks its land", () => {
    const scenes = timeScenes(film);
    const plan = direct(scenes, data.said);
    const map = must(scenes.find((s) => s.id === "map"));
    expect(plan.order).toHaveLength(102);
    expect(plan.order.at(-1)).toBeLessThan(map.t);
    const land = unpackLand(data);
    expect(land.count).toBe(data.n);
    // On the globe every point is one radius from the middle.
    expect(Math.hypot(...bend(1, 0.5, 0, { k: 1, m: 0, l0: 0.3 }))).toBeCloseTo(1, 5);
  });
});

describe("the world answers: length and sorting", () => {
  const film = must(filmById("the-world-answers"));
  it("is at most 2:30 at the normal pace", () => {
    expect(must(filmPacePlan(timeScenes(film), "normal").wall.at(-1))).toBeLessThanOrEqual(150e3);
  });
  it("never repeats the drone claim without the experts who dispute it, right after", () => {
    const claim = film.scenes.findIndex((s) => /drone program/i.test(sceneText(s)));
    const answer = film.scenes[claim + 1];
    expect(claim).toBeGreaterThanOrEqual(0);
    expect(answer?.main).toMatch(/disputed/i);
    expect(answer?.more).toMatch(/experts said/i);
    expect(evidence(answer?.cites ?? []).join(" ")).toMatch(/experts largely disagree/);
  });
  it("says who sorted the countries, in the line of every scene with groups", () => {
    const groups = film.scenes.filter((s) => s.key);
    expect(groups.length).toBeGreaterThan(0);
    for (const s of groups) expect(s.main).toMatch(/sorted by Earthlog/i);
  });
});

describe("who wrote the words", () => {
  const label = "AI-written narration, every sentence checked against cited data";
  it("is said by every film, on its page as text and in the film", () => {
    for (const film of FILMS) expect(film.narration, film.id).toBe(label);
    // In the text version once; in the player on the cover and, always, on the picture.
    const uses = (file: string) =>
      readFileSync(`src/films/${file}`, "utf8").match(/\{script\.narration\}/g)?.length ?? 0;
    expect(uses("FilmText.tsx")).toBe(1);
    expect(uses("FilmPlayer.tsx")).toBe(2);
  });
  it("is said by the films Claude wrote for the player", () => {
    for (const id of ["kilauea-59", "hong-kong-visitors"]) {
      const { generatedBy } = json(`public/scenes/${id}/scene.json`) as Scene;
      expect(generatedBy.method, id).toBe("claude");
    }
  });
});

describe("links to a moment", () => {
  const t = Date.UTC(2026, 11, 30, 8, 5, 9, 120);
  const site = "https://example.org";
  const read = (link: string) => {
    const url = new URL(link);
    return { path: url.pathname, ...Object.fromEntries(url.searchParams) };
  };
  const moment = { t: "2026-12-30T08:05:09Z", play: "" };

  it("keeps the ?id= that a film of Now is found by", () => {
    expect(read(momentLink(`${site}/now/film?id=abc-1`, t))).toEqual({
      path: "/now/film",
      id: "abc-1",
      ...moment,
    });
  });
  it("opens an archive story, and replaces an older moment", () => {
    const old = `${site}/story/2026-12-29/a-story?t=2026-12-29T00:00:00Z&play#sources`;
    const link = momentLink(old, t);
    expect(read(link)).toEqual({ path: "/story/2026-12-29/a-story", ...moment });
    expect(link).not.toContain("#");
  });
  it("opens a replay", () => {
    expect(read(momentLink(`${site}/replay/kilauea-59`, t))).toEqual({
      path: "/replay/kilauea-59",
      ...moment,
    });
  });
  it("opens every scene of a hand-made film by its name, and old numbers still work", () => {
    for (const film of FILMS)
      film.scenes.forEach((s, i) => {
        const link = sceneLink(`${site}/film/${film.id}?scene=0`, s.id);
        expect(linkedScene(link, film.scenes)).toBe(i);
      });
    const { scenes } = must(filmById("the-world-answers"));
    expect(linkedScene(`${site}/film/x?scene=2`, scenes)).toBe(2);
    expect(linkedScene(`${site}/film/x?scene=99`, scenes)).toBe(scenes.length - 1);
    expect(linkedScene(`${site}/film/x?scene=gone`, scenes)).toBe(0);
    expect(linkedScene(`${site}/film/x`, scenes)).toBe(0);
  });
});

describe("the unfinished flag: who says it", () => {
  it("names Sky Sports first under every line, and Wikipedia only as background", () => {
    const film = must(filmById("the-unfinished-flag"));
    for (const s of film.scenes) {
      const { shown } = filmSourceLine(s.cites, film.sources);
      expect(shown[0]?.name, s.id).toBe("Sky Sports");
      expect(shown[0]?.when, s.id).toBeTruthy();
    }
  });
});

describe("the unfinished flag: the lights", () => {
  const film = must(filmById("the-unfinished-flag"));
  const { walls, tags } = buildWalls(timeScenes(film));

  it("lights exactly the number each label says", () => {
    for (const w of walls) expect(w.position).toHaveLength(w.places * 3);
    const lit = (scene: string) => walls.filter((w) => w.scene === scene).map((w) => w.lit);
    expect(lit("result")).toEqual([675, 484]);
    expect(lit("defeat")).toEqual([482, 700]);
    expect(lit("behind")).toEqual([247, 267]);
    expect(lit("bedingham")).toEqual([182]);
    expect(lit("total")).toEqual([428]);
    expect(lit("unfinished")).toEqual([217]);
    expect(lit("nortje")).toEqual([9, 8]);
    expect(walls.find((w) => w.scene === "unfinished")?.places).toBe(409);
    const shown = tags.map((t) => String(t.value));
    for (const n of [675, 484, 482, 700, 247, 267, 182, 428, 409, 217, 9, 8])
      expect(shown).toContain(String(n));
  });

  it("found no Bedingham in the first Test's team, and no higher total", () => {
    expect(teams.players["South Africa"]?.join()).not.toMatch(/Bedingham/);
    const totals = ["1st", "2nd"].flatMap((m) =>
      [1, 2].flatMap((t) =>
        [1, 2].map((i) => Number.parseInt(tourField(`${m} Test/score-team${t}-inns${i}`), 10)),
      ),
    );
    expect(Math.max(...totals)).toBe(428);
  });

  it("has a valid map of the ground", () => {
    expect(GroundData.safeParse(json("public/films/the-unfinished-flag/data.json")).success).toBe(
      true,
    );
  });
});

describe("placeLabel", () => {
  const screen = { w: 390, floor: 500 };
  const size = { w: 120, h: 50 };
  it("stands above its point", () => {
    expect(placeLabel([200, 300], size, screen, [])).toEqual({ x: 140, y: 242, ...size });
  });
  it("moves off the chapter name and off other labels, and stays on screen", () => {
    const chapter = { x: 250, y: 50, w: 120, h: 25 };
    const a = placeLabel([380, 90], size, screen, [chapter]);
    const b = placeLabel([380, 95], size, screen, [chapter, a]);
    expect(a.y).toBeGreaterThanOrEqual(chapter.y + chapter.h);
    expect(b.y).toBeGreaterThanOrEqual(a.y + a.h);
    for (const l of [a, b]) expect(l.x + l.w).toBeLessThanOrEqual(390);
  });
});
