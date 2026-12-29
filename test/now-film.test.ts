import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { statement } from "../scripts/lenses/event";
import {
  buildLensFilm,
  buildNowFilm,
  buildOutletStoryFilm,
  buildPlaceFilm,
} from "../scripts/news/film";
import { Cluster, Headline } from "../src/scene/headlines";
import { Country, Scene } from "../src/scene/schema";
import { validateBundle } from "../src/scene/validate";

// Every download answers from here: no network. An unknown page is missing, as on Wikipedia.
const pages = vi.hoisted(() => new Map<string, { revid: number; at: string; text: string }>());
const worldBank = vi.hoisted(() => ({ countries: null as unknown, inflation: null as unknown }));
vi.mock("../scripts/bake/lib.ts", async (original) => ({
  ...(await original<typeof import("../scripts/bake/lib")>()),
  fetchJson: async (url: string) => {
    const u = new URL(url);
    if (u.hostname === "api.worldbank.org")
      return u.pathname.includes("/indicator/") ? worldBank.inflation : worldBank.countries;
    if (u.hostname === "www.wikidata.org") return { entities: {} };
    const title = u.searchParams.get("titles") ?? "";
    const page = pages.get(title);
    if (!u.searchParams.get("prop")?.includes("revisions")) return { query: { pages: [] } };
    return {
      query: {
        pages: [
          page
            ? {
                title,
                revisions: [
                  {
                    revid: page.revid,
                    timestamp: page.at,
                    slots: { main: { content: page.text } },
                  },
                ],
              }
            : { title, missing: true },
        ],
      },
    };
  },
}));

const read = (p: string): unknown => JSON.parse(readFileSync(join(__dirname, "..", p), "utf8"));
const countries = z.array(Country).parse(read("public/geo/countries.json"));
const owerri = z
  .object({
    cluster: Cluster,
    headlines: z.array(Headline),
    others: z.array(Headline),
    currentEvents: z.object({
      title: z.string(),
      revid: z.number(),
      timestamp: z.string(),
      wikitext: z.string(),
    }),
  })
  .parse(read("test/fixtures/now-owerri-2026-12-29.json"));
const AT = "2026-12-29T09:01:53Z";
const byId = new Map([...owerri.headlines, ...owerri.others].map((h) => [h.id, h]));
const texts = (f: { scene: Scene } | undefined) => f?.scene.beats.map((b) => b.text) ?? [];

let n = 0;
/** A made-up story, for the rules the recorded one doesn't touch. */
function made(
  topic: Cluster["topic"],
  reports: [outlet: string, title: string, t: string][],
  more: Partial<Cluster> = {},
) {
  const hs: Headline[] = reports.map(([outlet, title, t]) => ({
    id: (++n).toString(16).padStart(12, "0"),
    outlet,
    title,
    url: `https://example.org/${n}`,
    t,
    seen: t,
  }));
  const sorted = [...hs].sort((a, b) => b.t.localeCompare(a.t));
  const cluster: Cluster = {
    id: hs[0]?.id ?? "",
    title: hs[0]?.title ?? "",
    headlines: sorted.map((h) => h.id),
    outlets: [...new Set(hs.map((h) => h.outlet))],
    first: sorted.at(-1)?.t ?? AT,
    last: sorted[0]?.t ?? AT,
    topic,
    heat: 50,
    breaking: false,
    ...more,
  };
  return { cluster, byId: new Map(hs.map((h) => [h.id, h])) };
}

beforeEach(() => pages.clear());

describe("the Owerri plane crash (recorded, 29 December 2026)", () => {
  const film = () => {
    const c = owerri.currentEvents;
    pages.set(c.title, { revid: c.revid, at: c.timestamp, text: c.wikitext });
    return buildPlaceFilm(owerri.cluster, byId, [], countries, AT);
  };

  it("passes the schema and the validator, and lasts as long as its captions need", async () => {
    const f = await film();
    expect(f).toBeDefined();
    if (!f) return;
    expect(Scene.safeParse(f.scene).success).toBe(true);
    expect(validateBundle(f)).toEqual([]);
    const seconds = (Date.parse(f.scene.window.end) - Date.parse(f.scene.window.start)) / 1000;
    expect(seconds).toBeGreaterThanOrEqual(20);
    expect(seconds).toBeLessThanOrEqual(50);
    // The place on the map, and no panel or column left without its chapter.
    expect(f.layers.map((l) => l.kind)).toEqual(["places", "regions"]);
    expect(f.scene.panels).toEqual([]);
  });

  it("has no caption that isn't about the crash", async () => {
    const f = await film();
    const own = new Set(owerri.headlines.map((h) => h.id));
    const cites = f?.scene.beats.flatMap((b) => b.cites) ?? [];
    // What happened and who died; not Atiku or Keyamo, whom nobody explains, nor the count again.
    expect(cites).toHaveLength(2);
    expect(texts(f)[1]).toMatch(/^Ukrainian pilot among four killed/);
    for (const id of cites)
      expect(own.has(id.split(":")[2] ?? "") || id === "wiki:2026-12-28:2").toBe(true);
    const all = texts(f).join(" ");
    expect(all).not.toMatch(
      /inflation|econom|unemployment|Sahara|Cuba|scholar|election|West Africa|stampede|crush|people read|Also reported|headlined|Sources:/i,
    );
  });

  it("opens on what happened with the newest toll, never an old one", async () => {
    const f = await film();
    expect(texts(f)[0]).toBe(
      "Four occupants are killed and the remaining survivor is injured after an Embraer 145 crashes near the Sam Mbakwe Airport, Owerri, Nigeria (The Punch, 28 December).",
    );
    expect(texts(f).join(" ")).not.toMatch(/One Dead|Three Missing|Ongoing/i);
  });

  it("without the Current events page, opens on an outlet's toll with its time", async () => {
    const f = await buildPlaceFilm(owerri.cluster, byId, [], countries, AT);
    expect(texts(f)[0]).toMatch(/\b(?:four|Four)\b.*\([^)]*\d\d:\d\d UTC\)\.$/);
    expect(f && validateBundle(f)).toEqual([]);
  });

  it("keeps every outlet's report in the evidence and the sources", async () => {
    const f = await film();
    for (const h of owerri.headlines)
      expect(f?.evidence.some((e) => e.id === `news:${h.outlet}:${h.id}`)).toBe(true);
    for (const o of owerri.cluster.outlets)
      expect(f?.sources.some((s) => s.id === `outlet:${o}`)).toBe(true);
  });
});

describe("what a film of Now holds", () => {
  it("gives an economy story its country's numbers", async () => {
    const wb = z
      .object({ countries: z.unknown(), inflation: z.unknown() })
      .parse(read("test/fixtures/worldbank-2026-11-04.json"));
    worldBank.countries = wb.countries;
    worldBank.inflation = wb.inflation;
    const place = {
      name: "Australia",
      lon: 134,
      lat: -24,
      country: "AU",
      basis: "country" as const,
    };
    const reports: [string, string, string][] = [
      [
        "guardian",
        "Australia inflation rises to 3.8% as power rebates end",
        "2026-12-28T02:00:00Z",
      ],
      ["bbc", "Inflation in Australia climbs to 3.8%", "2026-12-28T03:00:00Z"],
    ];
    const story = made("business", reports, { place });
    const f = await buildPlaceFilm(story.cluster, story.byId, [], countries, AT);
    expect(texts(f).some((t) => /^Inflation in Australia was /.test(t))).toBe(true);
    expect(f?.scene.panels.length).toBeGreaterThan(0);
    expect(f?.sources.some((s) => s.id === "worldbank")).toBe(true);
    expect(f && validateBundle(f)).toEqual([]);
    // The same country, another story: no numbers.
    const fire = made(
      "disaster",
      [
        [
          "guardian",
          "Bushfire near Melbourne in Australia destroys 40 homes",
          "2026-12-28T02:00:00Z",
        ],
        [
          "bbc",
          "Thousands evacuated as Melbourne bushfire in Australia spreads",
          "2026-12-28T03:00:00Z",
        ],
      ],
      { place },
    );
    const g = await buildPlaceFilm(fire.cluster, fire.byId, [], countries, AT);
    expect(texts(g)).toHaveLength(2);
    expect(texts(g).join(" ")).not.toMatch(/Inflation|economy/);
  });

  it("makes no film of one fact, however many outlets repeat it", async () => {
    const { cluster, byId: ids } = made("politics", [
      ["bbc", "Minister resigns over leaked letter in Norway", "2026-12-28T02:00:00Z"],
      ["dw", "Norway: Minister resigns over leaked letter", "2026-12-28T03:00:00Z"],
    ]);
    expect(await buildNowFilm(cluster, ids, AT)).toBeUndefined();
  });

  it("leaves an edition story of one fact without a film, and films one with two", async () => {
    const story = (titles: string[]) => ({
      slug: "harbour-bridge",
      lens: "general" as const,
      title: titles[0] ?? "",
      summary: titles[0] ?? "",
      heat: 40,
      sources: titles.length,
      related: [],
      evidence: [],
      foundBy: "outlets" as const,
      coverage: titles.map((title, i) => ({
        outlet: ["bbc", "dw"][i] ?? "sky",
        title,
        url: `https://example.org/${i}`,
        t: `2026-12-28T0${i + 7}:00:00Z`,
        evidence: `news:${["bbc", "dw"][i]}:00000000000${i}`,
      })),
    });
    const film = (titles: string[]) =>
      buildOutletStoryFilm(story(titles), "2026-12-28", countries, AT);
    const one = "Oslo opens new harbour bridge";
    expect(await film([one, "New harbour bridge opens in Oslo"])).toBeUndefined();
    // No place is known: the film still has its three chapters, closing on the day.
    const two = await film([one, "Cyclists block Oslo harbour bridge over missing bike lane"]);
    expect(texts(two)).toHaveLength(2);
    expect(two?.scene.chapters.at(-1)?.title).toBe("28 December 2026");
    expect(two && validateBundle(two)).toEqual([]);
  });

  it("never names a private person tied to a violent death", async () => {
    const { cluster, byId: ids } = made(
      "crime",
      [
        ["bbc", "Two killed in Oslo shooting, police in Norway say", "2026-12-28T02:00:00Z"],
        ["dw", "Kari Nordmann charged with murder after Oslo shooting", "2026-12-28T03:00:00Z"],
        ["guardian", "Oslo shooting: gunman fled by boat, witnesses say", "2026-12-28T04:00:00Z"],
      ],
      { place: { name: "Oslo", lon: 10.7, lat: 59.9, country: "NO", basis: "city" } },
    );
    const f = await buildPlaceFilm(cluster, ids, [], countries, AT);
    expect(texts(f)).toHaveLength(2);
    expect(JSON.stringify(f)).not.toContain("Nordmann");
  });

  it("uses an article about the event, and only this event from an article about a person", async () => {
    pages.set("Ana Silva", {
      revid: 7,
      at: "2026-12-28T12:00:00Z",
      text: "'''Ana Silva''' (born 3 May 1970) is a Portuguese politician who led the city of Porto until 2025.\n\nOn 27 December 2026, she was denied entry to Spain at the Badajoz border crossing and returned to Lisbon by train.\n\nOn 26 December 2026, she opened a new library in the town of Braga with the mayor.\n",
    });
    const { cluster, byId: ids } = made(
      "politics",
      [["bbc", "Spain denies entry to Ana Silva at border crossing", "2026-12-28T02:00:00Z"]],
      {
        context: {
          title: "Ana Silva",
          url: "https://en.wikipedia.org/wiki/Ana_Silva",
          text: "Ana Silva is a Portuguese politician.",
        },
      },
    );
    const f = await buildLensFilm(cluster, ids, countries, AT);
    expect(texts(f)).toEqual([
      "Spain denies entry to Ana Silva at border crossing (BBC News).",
      "Ana Silva is a Portuguese politician who led the city of Porto until 2025.",
      "On 27 December 2026, she was denied entry to Spain at the Badajoz border crossing and returned to Lisbon by train.",
    ]);
    expect(f?.scene.chapters.length).toBeGreaterThanOrEqual(3);
  });

  it("takes nothing from an article that only names a holiday or a player's other match", async () => {
    pages.set("Boxing Day", {
      revid: 8,
      at: "2026-12-28T12:00:00Z",
      text: "'''Boxing Day''' is a holiday celebrated on 28 December, after Christmas Day.\n\nSaint Stephen's Day, a religious holiday, also falls on 28 December.\n",
    });
    pages.set("Leo Costa", {
      revid: 9,
      at: "2026-12-28T12:00:00Z",
      text: "'''Leo Costa''' (born 3 May 1999) is an Italian goalkeeper who plays for City.\n\nOn 26 December 2026, he helped lead Milan to a win in the cup final after a shoot-out against Roma.\n",
    });
    const film = (title: string, headline: string) => {
      const { cluster, byId: ids } = made("sports", [["bbc", headline, "2026-12-28T09:00:00Z"]], {
        context: { title, url: "https://en.wikipedia.org/wiki/X", text: title },
      });
      return buildLensFilm(cluster, ids, countries, AT);
    };
    expect(
      await film("Boxing Day", "Fewer shoppers expected for Boxing Day sales"),
    ).toBeUndefined();
    expect(
      await film("Leo Costa", "City win against Newcastle despite Costa howler"),
    ).toBeUndefined();
  });

  it("tells the event from its own article, once, and not the march against it", async () => {
    pages.set("Portal:Current events/2026 December 28", {
      revid: 20,
      at: "2026-12-28T20:00:00Z",
      text: "'''Armed conflicts and attacks'''\n*[[2026 raid on Lisbon port]]\n**Spain launches a raid on the port of [[Lisbon]], [[Portugal]], damaging two warehouses. [https://example.org/raid (Reuters)]\n",
    });
    pages.set("2026 raid on Lisbon port", {
      revid: 21,
      at: "2026-12-28T21:00:00Z",
      text: "On 28 December 2026, Spain launched a raid on the port of Lisbon, Portugal.\n\nThe raid followed a year of disputes over fishing rights between the two countries.\n\n== Aftermath ==\nIn response to the raid, Portugal closed its border and recalled its ambassador from Madrid.\n\n== Investigation ==\nThe Security Council is scheduled to meet on the raid on 30 December 2026.\n",
    });
    const place = {
      name: "Portugal",
      lon: -8,
      lat: 39.5,
      country: "PT",
      basis: "country" as const,
    };
    const story = (title: string) =>
      made(
        "politics",
        [
          ["bbc", title, "2026-12-28T10:00:00Z"],
          ["dw", title, "2026-12-28T11:00:00Z"],
        ],
        { place },
      );
    const raid = story("Spain launches raid on Lisbon port in Portugal");
    const f = await buildPlaceFilm(raid.cluster, raid.byId, [], countries, AT);
    expect(f?.scene.chapters.map((c) => c.title)).toEqual([
      "What happened",
      "How it came to this",
      "What changed",
      "What comes next",
    ]);
    expect(f && validateBundle(f)).toEqual([]);
    // The same event under another headline doesn't get the same film again.
    const again = story("Spanish raid launched on port of Lisbon, Portugal");
    expect(await buildPlaceFilm(again.cluster, again.byId, [], countries, AT)).toBeUndefined();
    const march = story("Thousands march in Portugal to condemn raid on Lisbon port");
    const m = await buildPlaceFilm(march.cluster, march.byId, [], countries, AT);
    expect(texts(m).join(" ")).not.toMatch(/fishing rights/);
  });
});

describe("a headline as a caption", () => {
  it("drops a label and says who said it", () => {
    expect(statement("Ukraine: Russian strikes leave hundreds of thousands without power")).toBe(
      "Russian strikes leave hundreds of thousands without power",
    );
    expect(statement("Owerri Plane Crash: Ukrainian pilot killed – Keyamo")).toBe(
      "Ukrainian pilot killed, according to Keyamo",
    );
    expect(statement("No ban on video recording at polling units in Lagos – Police")).toBe(
      "No ban on video recording at polling units in Lagos, according to police",
    );
  });
});
