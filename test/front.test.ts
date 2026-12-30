import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type FlagRules,
  FrontFile,
  freshFront,
  lightWord,
  localTime,
  placeIsSaid,
  restOfNow,
} from "../src/scene/front.ts";
import type { Cluster, ClusterPlace, Headline, NowFile } from "../src/scene/headlines.ts";

const FRONT = join(import.meta.dirname, "..", "public", "front");
const file = FrontFile.parse(JSON.parse(readFileSync(join(FRONT, "front.json"), "utf8")));
const HOUR = 3_600_000;

describe("front.json", () => {
  it("has five stories with their own id, flag picture and still", () => {
    expect(new Set(file.stories.map((s) => s.id)).size).toBe(5);
    for (const s of file.stories) {
      if (s.flag)
        expect(existsSync(join(FRONT, "flags", `${s.flag.toLowerCase()}.webp`))).toBe(true);
      if (s.still) expect(existsSync(join(FRONT, s.still))).toBe(true);
    }
  });

  it("refuses a flag over deaths, a bare /now, and a sentence without its quote", () => {
    const [story] = file.stories;
    if (!story) throw new Error("no story");
    const with_ = (change: object) =>
      FrontFile.safeParse({ version: 1, stories: [{ ...story, ...change }] }).success;
    expect(with_({})).toBe(true);
    expect(with_({ grave: true, flag: "US" })).toBe(false);
    expect(with_({ action: { label: "Read", href: "/now" } })).toBe(false);
    expect(with_({ source: { ...story.source, quote: "" } })).toBe(false);
    expect(with_({ zone: "Mars/Base" })).toBe(false);
  });
});

describe("a front story leaves after 24 hours", () => {
  const at = Date.parse(file.stories[0]?.at ?? "");
  it("stays until then, and goes just after", () => {
    const one = file.stories.slice(0, 1);
    expect(freshFront(one, at + 24 * HOUR)).toHaveLength(1);
    expect(freshFront(one, at + 24 * HOUR + 1000)).toHaveLength(0);
  });
  it("leaves none two days later, so the page falls back to Now", () => {
    expect(freshFront(file.stories, at + 48 * HOUR)).toEqual([]);
  });
});

const NOW = Date.parse("2026-12-30T12:00:00Z");
const iso = (h: number) => new Date(NOW - h * HOUR).toISOString().replace(".000Z", "Z");
let n = 0;
const head = (outlet: string, title: string, hours: number): Headline => ({
  id: (++n).toString(16).padStart(12, "0"),
  outlet,
  title,
  url: "https://example.org/a",
  t: iso(hours),
  seen: iso(hours),
});
const cluster = (id: string, title: string, hs: Headline[], place?: ClusterPlace): Cluster => ({
  id,
  title,
  headlines: hs.map((h) => h.id),
  outlets: hs.map((h) => h.outlet),
  first: hs.at(-1)?.t ?? iso(0),
  last: hs[0]?.t ?? iso(0),
  topic: "world",
  heat: 0,
  breaking: false,
  ...(place ? { place } : {}),
});
const now = (...stories: [Cluster, Headline[]][]): NowFile => ({
  version: 1,
  generatedAt: iso(0),
  outlets: [],
  headlines: stories.flatMap(([, hs]) => hs),
  clusters: stories.map(([c]) => c),
});
const flags: FlagRules = { codes: ["NG", "MN", "UA", "IL"], disputed: [[35.2, 31.8]] };
const nigeria: ClusterPlace = {
  name: "Nigeria",
  lon: 8,
  lat: 9.5,
  country: "NG",
  basis: "country",
};

describe("the list under the first screen", () => {
  it("never shows a title older than its 24 hours", () => {
    const hs = [
      head("bbc", "Deadly strikes ahead of ceasefire", 1),
      head("dw", "Capital attacked", 8),
      head("aljazeera", "Attacks kill at least 13", 67),
    ];
    const f = now([cluster("a", "Attacks kill at least 13", hs), hs]);
    expect(restOfNow(f, NOW, [], flags)[0]?.title).toBe("Deadly strikes ahead of ceasefire");
  });

  it("names a place, with its flag, only when a headline names it", () => {
    const guess = [head("premiumtimes", "Brazil and Mexico urge calm", 1), head("bbc", "Calm", 2)];
    const said = [head("premiumtimes", "Nigeria opens a new port", 1), head("bbc", "Port", 2)];
    const f = now(
      [cluster("guess", "Calm", guess, nigeria), guess],
      [cluster("said", "Nigeria opens a new port", said, nigeria), said],
    );
    const rows = Object.fromEntries(restOfNow(f, NOW, [], flags).map((r) => [r.id, r]));
    expect(rows.guess).not.toHaveProperty("place");
    expect(rows.guess).not.toHaveProperty("flag");
    expect(rows.said).toMatchObject({ place: "Nigeria", flag: "NG" });
  });

  it("puts no flag over deaths, near disputed ground, or without a picture", () => {
    const dead = [head("bbc", "Nigeria crash kills four", 1), head("dw", "x", 2)];
    const city = [head("bbc", "Jerusalem marathon opens", 1), head("dw", "y", 2)];
    const none = [head("bbc", "Peru votes", 1), head("dw", "z", 2)];
    const at = (name: string, lon: number, lat: number, country: string): ClusterPlace => ({
      name,
      lon,
      lat,
      country,
      basis: "city",
    });
    const f = now(
      [cluster("dead", "Nigeria crash kills four", dead, nigeria), dead],
      [cluster("city", "Jerusalem marathon opens", city, at("Jerusalem", 35.2, 31.8, "IL")), city],
      [cluster("none", "Peru votes", none, at("Peru", -76, -10, "PE")), none],
    );
    const rows = restOfNow(f, NOW, [], flags);
    expect(rows).toHaveLength(3);
    for (const r of rows) {
      expect(r.place).toBeDefined();
      expect(r).not.toHaveProperty("flag");
    }
    expect(rows.find((r) => r.id === "dead")?.grave).toBe(true);
  });

  it("puts no flag over what others say about a place, and ignores AllAfrica's filing", () => {
    const talk = [head("bbc", "Trump promises a new Nigeria policy", 1), head("dw", "p", 2)];
    const filed = [head("allafrica", "Nigeria: Mexico urges calm", 1), head("dw", "q", 2)];
    const f = now(
      [cluster("talk", "Trump promises a new Nigeria policy", talk, nigeria), talk],
      [cluster("filed", "Nigeria: Mexico urges calm", filed, nigeria), filed],
    );
    const rows = Object.fromEntries(restOfNow(f, NOW, [], flags).map((r) => [r.id, r]));
    expect(rows.talk?.place).toBe("Nigeria");
    expect(rows.talk).not.toHaveProperty("flag");
    expect(rows.filed).not.toHaveProperty("place");
  });

  it("doesn't tell a front story twice", () => {
    const [story] = file.stories;
    const id = story?.now[0] ?? "";
    const hs = [head("bbc", "Same", 1), head("dw", "Same news", 2)];
    const f = now([cluster(id, "Same", hs), hs]);
    expect(restOfNow(f, NOW, file.stories, flags)).toEqual([]);
    expect(restOfNow(f, NOW, [], flags)).toHaveLength(1);
  });

  it("knows the United States by its short names, not by the word us", () => {
    const usa = "United States of America";
    expect(placeIsSaid(usa, [{ title: "US jets collide" }])).toBe(true);
    expect(placeIsSaid(usa, [{ title: "U.S. defends strikes" }])).toBe(true);
    expect(placeIsSaid(usa, [{ title: "They told us so" }])).toBe(false);
  });
});

describe("time and light there", () => {
  it("writes the local time", () => {
    expect(localTime("Asia/Ulaanbaatar", NOW)).toBe("20:00");
    expect(localTime("America/Phoenix", NOW)).toBe("05:00");
  });
  it("names the light", () => {
    expect([40, 3, -5, -20].map(lightWord)).toEqual(["daylight", "low sun", "twilight", "night"]);
  });
});
