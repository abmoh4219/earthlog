// The line under a caption: names, order and dates, on evidence as the bakers write it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countsTheDead, earlyLine, sourceLine, sourceText } from "../src/player/source-line.ts";
import type { Evidence, Scene, Source } from "../src/scene/schema.ts";

const source = (id: string, name: string): Source => ({
  id,
  name,
  url: "https://example.org/",
  license: "x",
  attribution: name,
  retrievedAt: "2026-12-30T07:00:00Z",
});
const SOURCES = [
  source("outlet:aljazeera", "Al Jazeera"),
  source("outlet:npr", "NPR"),
  source("outlet:dw", "DW"),
  source("wikipedia", "Wikipedia, Current events"),
  source("wikipedia-article", "Wikipedia articles"),
  source("wikidata", "Wikidata"),
  source("worldbank", "World Bank Open Data (World Development Indicators)"),
  source("usgs", "USGS Earthquake Hazards Program (FDSN event service)"),
];
const T = "2026-12-29T00:00:00Z";
const report = (outlet: string, n: number, label = `${outlet}: news (09:10 UTC)`): Evidence => ({
  id: `news:${outlet}:${n}`,
  kind: "report",
  source: `outlet:${outlet}`,
  t: T,
  precision: "day",
  label,
  quote: "news",
  url: `https://${outlet}.example/${n}`,
});
const wiki: Evidence = {
  id: "wiki:rev:1:0",
  kind: "report",
  source: "wikipedia-article",
  t: T,
  precision: "day",
  label: 'Wikipedia, "Cuba" (revision of 2026-12-26 19:49 UTC)',
  quote: "Cuba is an island country.",
  url: "https://en.wikipedia.org/w/index.php?oldid=1",
};
const digest: Evidence = {
  ...wiki,
  id: "wiki:2026-12-29:5",
  source: "wikipedia",
  label: "Conflict: news",
  links: [
    { name: "BBC", url: "https://www.bbc.co.uk/news/articles/c6y44ped40gzo" },
    { name: "Sudan Tribune", url: "https://sudantribune.com/2026/12/28/article" },
  ],
};
const reading = (id: string, src: string, url: string): Evidence => ({
  id,
  kind: "sensor",
  source: src,
  t: T,
  precision: "day",
  label: `${id}, a reading`,
  url,
});
const bank = reading("wb:FP.CPI", "worldbank", "https://data.worldbank.org/indicator/FP.CPI");
const born = reading("wd:Q1:P569", "wikidata", "https://www.wikidata.org/wiki/Q1#P569");
const died = reading("wd:Q1:P570", "wikidata", "https://www.wikidata.org/wiki/Q1#P570");

const line = (evidence: Evidence[], text = "A caption.") =>
  sourceLine({ text, cites: evidence.map((e) => e.id) }, evidence, SOURCES);

describe("sourceLine", () => {
  it("names an outlet and its day, and opens its article", () => {
    const l = line([report("aljazeera", 1)]);
    expect(sourceText(l)).toBe("Al Jazeera, 29 December");
    expect(l.shown[0]?.url).toBe("https://aljazeera.example/1");
  });
  it("takes the outlet's own day over the film's", () => {
    expect(sourceText(line([report("dw", 1, "DW: news (2026-12-27 21:36 UTC)")]))).toBe(
      "DW, 27 December",
    );
  });
  it("puts the outlets a Wikipedia line links before Wikipedia, dated only if the link is", () => {
    const l = line([digest]);
    expect(sourceText(l)).toBe("BBC News; Sudan Tribune, 28 December and 1 more");
    expect(l.all.map((s) => s.name)).toEqual(["BBC News", "Sudan Tribune", "Wikipedia"]);
  });
  it("calls Wikipedia and Wikidata background, and says when they were read", () => {
    expect(sourceText(line([wiki]))).toBe("Background: Wikipedia, read 30 December");
    expect(sourceText(line([wiki, born]))).toBe(
      "Background: Wikipedia and Wikidata, read 30 December",
    );
    expect(sourceText(line([report("npr", 1), wiki]))).toBe(
      "NPR, 29 December; background: Wikipedia, read 30 December",
    );
    // Two statements about one thing are one page.
    const l = line([born, died]);
    expect(sourceText(l)).toBe("Background: Wikidata, read 30 December");
    expect(l.all).toHaveLength(1);
  });
  it("names the World Bank by its name, before outlets and Wikipedia", () => {
    expect(sourceText(line([wiki, report("npr", 1), bank]))).toBe(
      "World Bank, read 30 December; NPR, 29 December and 1 more",
    );
  });
  it("gives a measurement the day it was measured", () => {
    const { precision: _, ...quake } = reading("usgs:us1", "usgs", "https://usgs.example/us1");
    expect(sourceText(line([quake]))).toBe("US Geological Survey, 29 December");
  });
  it("says a shared day once, and counts the rest", () => {
    const l = line([
      report("aljazeera", 1),
      report("aljazeera", 2),
      report("npr", 1),
      report("dw", 1),
      wiki,
    ]);
    expect(sourceText(l)).toBe("Al Jazeera and NPR, 29 December and 3 more");
    expect(l.all).toHaveLength(5);
  });
  it("names a source without an address, and links nothing", () => {
    const { url: _, ...bare } = report("npr", 1);
    const l = line([bare]);
    expect(sourceText(l)).toBe("NPR, 29 December");
    expect(l.shown[0]?.url).toBeUndefined();
  });
});

describe("a caption that already names its outlet", () => {
  const al = report("aljazeera", 1);
  const text = (t: string, e: Evidence[] = [al]) => {
    const l = line(e, t);
    return [l.text, sourceText(l)];
  };
  it("says it once", () => {
    const once = ["Rain fell.", "Al Jazeera, 29 December"];
    expect(text("Rain fell (Al Jazeera, 29 December).")).toEqual(once);
    expect(text("Rain fell (Al Jazeera).")).toEqual(once);
  });
  it("keeps the hour, and a day only the caption knows", () => {
    expect(text("Rain fell (Al Jazeera, 09:10 UTC).")[1]).toBe(
      "Al Jazeera, 29 December, 09:10 UTC",
    );
    expect(text("Rain fell (BBC News, 28 December).", [digest])).toEqual([
      "Rain fell.",
      "BBC News and Sudan Tribune, 28 December and 1 more",
    ]);
  });
  it("leaves every other bracket alone", () => {
    for (const t of [
      "Rain fell (NPR, 29 December).",
      "Rain fell (Al Jazeera, 27 December).",
      "Most read in French (8,579).",
      "Founded long ago (1990).",
    ])
      expect(text(t)[0]).toBe(t);
  });
});

describe("the cover of a film", () => {
  it("names the outlets before the evidence is there, and Wikipedia only with it", () => {
    const early = (cites: string[]) => sourceText(earlyLine({ text: "A caption.", cites }));
    expect(early(["news:aljazeera:1", "news:aljazeera:2", "news:npr:1"])).toBe(
      "Al Jazeera and NPR",
    );
    expect(early(["wiki:rev:1:0"])).toBe("");
  });
  it("reads its sources from this line, in the caption and in the text version", () => {
    const cover = readFileSync("src/components/film/FilmStage.tsx", "utf8");
    expect(cover).toMatch(/sourceLine\(beat, bundle\.evidence, bundle\.sources\)/);
    expect(cover.match(/<Line /g)).toHaveLength(2);
  });
});

describe("a caption that counts the dead", () => {
  const dw = report("dw", 1, "DW: news (2026-12-30 12:31 UTC)");
  it("says the hour of each report", () => {
    expect(sourceText(line([dw], "The death toll rises to 73."))).toBe(
      "DW, 30 December, 12:31 UTC",
    );
    const both = line([dw, report("npr", 1), wiki], "At least 21 people are killed.");
    expect(sourceText(both)).toBe(
      "DW, 30 December, 12:31 UTC; NPR, 29 December, 09:10 UTC and 1 more",
    );
    expect(both.all.map((s) => s.when)).toEqual([
      "30 December, 12:31 UTC",
      "29 December, 09:10 UTC",
      "read 30 December",
    ]);
    expect(sourceText(line([dw], "The mayor resigned."))).toBe("DW, 30 December");
  });
  it("says it once when the caption gives it too, and still takes the credit out", () => {
    for (const credit of ["(DW, 30 December, 12:31 UTC)", "(DW, 12:31 UTC)", "(DW, 30 December)"]) {
      const l = line([dw], `Four people were killed ${credit}.`);
      expect(l.text).toBe("Four people were killed.");
      expect(sourceText(l)).toBe("DW, 30 December, 12:31 UTC");
    }
  });
  it("knows a count of the dead from other deaths", () => {
    for (const t of [
      "Boko Haram kills 56 Chadian soldiers",
      "Four Crew Members Killed",
      "Several dead and many missing after floods",
      "A crush killed at least 21 people.",
      "Israeli attacks result in the deaths of eight Palestinians",
      "Hundreds of people are feared dead.",
      "Sudan gold mine collapse kills at least 30 people",
      "Casualties: 74,000+ dead and 176,000+ injured.",
    ])
      expect(countsTheDead(t), t).toBe(true);
    for (const t of [
      "Clint Eastwood dead at 96",
      "Kolinka died in Paris on 9 December 2026, aged 101.",
      "9 November: Inside the French drug gangs recruiting children to kill",
      "Israel kills Hezbollah chief of staff",
      "The court sentenced him to death.",
    ])
      expect(countsTheDead(t), t).toBe(false);
  });
});

describe("the committed films", () => {
  it("name a source under every caption", () => {
    const dirs = [
      ...readdirSync("public/scenes", { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => `public/scenes/${d.name}`),
      ...readdirSync("public/editions", { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .flatMap((d) => {
          const stories = `public/editions/${d.name}/stories`;
          return (existsSync(stories) ? readdirSync(stories) : []).map((s) => `${stories}/${s}`);
        }),
      ...readdirSync("public/now/films").map((d) => `public/now/films/${d}`),
    ];
    const read = <T>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
    const bad: string[] = [];
    let n = 0;
    for (const d of dirs) {
      let scene: Scene;
      try {
        scene = read<Scene>(`${d}/scene.json`);
      } catch {
        continue;
      }
      const evidence = read<Evidence[]>(`${d}/evidence.json`);
      const sources = read<Source[]>(`${d}/sources.json`);
      for (const b of scene.beats) {
        n++;
        const l = sourceLine(b, evidence, sources);
        if (!l.shown.length || /undefined|Invalid/.test(sourceText(l)) || !l.text)
          bad.push(`${d}: ${b.text}`);
      }
    }
    expect(n).toBeGreaterThan(1000);
    expect(bad).toEqual([]);
  });
});
