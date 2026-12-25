import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { clusterHeadlines } from "../scripts/news/cluster";
import { type Gazetteer, makePlacer } from "../scripts/news/place";
import { Headline } from "../src/scene/headlines";
import { Country, IsoUtc } from "../src/scene/schema";

const root = join(__dirname, "..");
const read = (p: string): unknown => JSON.parse(readFileSync(join(root, p), "utf8"));
const placer = makePlacer(
  read("scripts/news/places.json") as Gazetteer,
  z.array(Country).parse(read("public/geo/countries.json")),
);

// Recorded on 25 December 2026, when one story held 62 headlines about at least six events.
// The headlines of the mixed stories, plus every third other headline of the day: how rare a
// word is depends on everything else in the news.
const recorded = z
  .object({ generatedAt: IsoUtc, headlines: z.array(Headline.omit({ seen: true })) })
  .parse(read("test/fixtures/headlines-2026-12-25.json"));
const groups = clusterHeadlines(
  recorded.headlines.map((h) => ({ ...h, seen: recorded.generatedAt })),
  placer,
);
/** Which story holds the headline containing these words. */
const storyOf = (fragment: string): number => {
  const i = groups.findIndex((g) => g.headlines.some((h) => h.title.includes(fragment)));
  if (i < 0) throw new Error(`not in the fixture: ${fragment}`);
  return i;
};
const titlesWith = (fragment: string) =>
  groups[storyOf(fragment)]?.headlines.map((h) => h.title) ?? [];

describe("one story is one event (recorded, 25 December 2026)", () => {
  it("keeps the six events of the 62-headline story apart", () => {
    const events = [
      "Deadly Russian strikes hit Ukraine",
      "Israeli attacks kill at least five people in Gaza",
      "Fifth baby dies from cold as Israel restricts aid",
      "Trump meets Israel’s Eisenkot",
      "Macron pledges support for Lebanese reconstruction",
      "Palestinians mark a muted Christmas Eve",
      "Gaza’s Christians mark fourth Christmas",
      "International Stabilisation Force to deploy",
    ].map(storyOf);
    expect(new Set(events).size).toBe(events.length);
  });

  it("keeps the strikes on Ukraine and the truce they led up to together, and only them", () => {
    const titles = titlesWith("Russia strikes Kyiv ahead of Christmas ceasefire — mayor");
    for (const followUp of [
      "Russian strikes kill at least 20 across Ukraine before Christmas ceasefire",
      "Russian strikes kill at least 14 in Ukraine as Christmas ceasefire approaches",
      "Russian attacks on Ukraine kill at least 19 people before Christmas truce",
      "Russia, Ukraine begin Christmas ceasefire after a day of deadly strikes",
      "Ukraine: Christmas ceasefire begins after deadly Russian attacks",
    ])
      expect(titles).toContain(followUp);
    expect(titles.filter((t) => /Gaza|Israel|Eisenkot|Leban|Macron|Jerusalem/.test(t))).toEqual([]);
    expect(placer.place(titles)).toMatchObject({ country: "UA" });
  });

  it("keeps every report of the Trump and Eisenkot meeting in one story", () => {
    const titles = titlesWith("Gadi Eisenkot to meet with Trump in Florida");
    expect(titles).toContain("Trump meets new Israeli PM Eisenkot for first time");
    expect(titles.length).toBeGreaterThanOrEqual(15);
  });

  it("keeps the same kind of news from two countries apart", () => {
    const apart = (a: string, b: string) => expect(storyOf(a)).not.toBe(storyOf(b));
    apart("Death toll from Peru mudslide", "Death toll in Serbia blasts");
    apart("Death toll from Peru mudslide", "search for Ecuador flood victims");
    apart("Hezbollah supporters block roads in escalated", "India bans foreigners");
    apart("Senegal secures $2 billion IMF loan", "Ukraine: IMF releases");
    apart("ballistic warning system for Saudi Arabia", "Ukraine's new ballistic missile");
    apart("Ukraine: Christmas ceasefire begins", "Myanmar military announces Christmas ceasefire");
  });

  it("keeps every headline exactly once", () => {
    const ids = groups.flatMap((g) => g.headlines.map((h) => h.id));
    expect(new Set(ids).size).toBe(recorded.headlines.length);
    expect(ids).toHaveLength(recorded.headlines.length);
  });
});

describe("the grouping rules, one by one", () => {
  /** Unrelated headlines, so that the words under test are as rare as on a real day. */
  const filler = [
    "Orchestra unveils forgotten symphony",
    "Chess champion defends crown",
    "Vaccine trial shows promise",
    "Airline cancels hundreds of flights",
    "Painter wins lifetime award",
    "Retailer warns of falling profits",
    "Marathon record broken again",
    "Volcano researchers publish findings",
  ];
  const group = (titles: string[], times: string[] = []) =>
    clusterHeadlines(
      [...titles, ...filler].map((title, i) => ({
        id: i.toString(16).padStart(12, "0"),
        outlet: "bbc",
        title,
        url: `https://example.org/${i}`,
        t: times[i] ?? "2026-12-20T12:00:00Z",
        seen: "2026-12-20T13:00:00Z",
      })),
      placer,
    );
  const together = (titles: string[], times?: string[]) =>
    group(titles, times).some((g) => titles.every((t) => g.headlines.some((h) => h.title === t)));

  it("different countries are different events, however alike the words", () => {
    expect(together(["Factory blast death toll rises", "Factory blast death toll climbs"])).toBe(
      true,
    );
    expect(
      together([
        "Factory blast death toll rises in Peru",
        "Factory blast death toll rises in Serbia",
      ]),
    ).toBe(false);
  });

  it("two far cities of one country are two events, two near ones may be one", () => {
    expect(together(["Drones strike depot in Lviv", "Drones strike depot in Kharkiv"])).toBe(false);
    // Magdeburg is about 125 km from Berlin.
    expect(
      together(["Floods close stations in Berlin", "Floods close stations in Magdeburg"]),
    ).toBe(true);
  });

  it("a headline that mentions both events does not join them", () => {
    const g = group([
      "Drones strike bridge in Crimea",
      "Fresh drones strike bridge in Crimea",
      "Missiles kill four in Zaporizhzhia",
      "Missiles kill four people in Zaporizhzhia",
      "Missiles kill four in Zaporizhzhia; drones strike bridge in Crimea",
    ]);
    const crimea = g.find((x) => x.headlines.some((h) => h.title.startsWith("Fresh")));
    expect(crimea?.headlines.some((h) => h.title === "Missiles kill four in Zaporizhzhia")).toBe(
      false,
    );
  });

  it("one city and a word only its story uses join reports told in different words", () => {
    const same = [
      "Krakow gunman had posted threats online",
      "Two officers who stopped Kraków gunman",
    ];
    expect(together(same)).toBe(true);
    // The same words, but used just as much elsewhere, tell nothing.
    const elsewhere = ["Oslo gunman trial opens", "Lima gunman flees", "Cairo gunman held"];
    const g = group([...same, ...elsewhere]);
    expect(g.some((x) => x.headlines.length > 1)).toBe(false);
  });

  it("a demonym is a place, not a word two stories share", () => {
    expect(together(["Israeli students shave heads", "Israeli banks raise fees"])).toBe(false);
  });

  it("reads both places in a hyphenated pair", () => {
    expect(
      together(["Russia-Ukraine ceasefire extended", "Myanmar ceasefire extended by generals"]),
    ).toBe(false);
  });

  it("joins reports of one event only when they are close in time", () => {
    const titles = ["Gunman attacks market in Krakow", "Gunman attacks market in Krakow again"];
    expect(together(titles)).toBe(true);
    expect(together(titles, ["2026-12-18T00:00:00Z", "2026-12-20T00:00:00Z"])).toBe(false);
  });
});
