import { describe, expect, it } from "vitest";
import countries from "../public/geo/countries.json";
import {
  commonWords,
  type LoneContext,
  MAX_CARDS,
  MAX_PER_OUTLET,
  mayNamePrivate,
  pickCards,
  toldElsewhere,
  whyNoCard,
} from "../scripts/news/lone";
import { type Gazetteer, makePlacer } from "../scripts/news/place";
import places from "../scripts/news/places.json";
import type { Cluster, Headline } from "../src/scene/headlines";
import { Country } from "../src/scene/schema";
import type { Topic } from "../src/scene/topics";

// Real headlines of 26 to 29 December 2026.
const placer = makePlacer(places as unknown as Gazetteer, Country.array().parse(countries));
const ctx: LoneContext = {
  common: commonWords([
    "Court finds bank liable for discriminating against blind customer over ATM card issuance",
    "Four dead as storms leave families homeless while schools face a deadline",
    "Two dead, houses damaged as storm hits coast",
  ]),
  mask: (t) => placer.mask(t),
  country: (t) => placer.place([t])?.country,
};
const why = (
  title: string,
  {
    url = "https://example.org/news/a",
    section,
    topic = "world",
  }: { url?: string; section?: string; topic?: Topic } = {},
) => whyNoCard({ title, url, section }, topic, ctx);

describe("which lone reports are hard news about one event", () => {
  it.each([
    "Tourist bus overturns, 11 passengers injured",
    "Gunmen kill at least 21 in Nigeria’s northwest ahead of election rally",
    "Thailand’s Supreme Court suspends 25 senators in alleged vote-rigging case",
    "Qatari gas carrier struck by unidentified objects in Strait of Hormuz",
    "Five arrested after illegal worker dies in landslide at Hong Kong village",
    "Uruguay floods: more than 600 displaced as Uruguay river keeps rising in Paysandú",
    "Poundstretcher nears administration, putting thousands of jobs at risk",
    "Haiti bars two former presidents and slain leader’s widow from 2027 elections",
    "Nigeria: NDLEA Busts Cocaine Export Ring, Intercepts 21.45kg Shipment Hidden in Dried Fish",
    "Peru mudslide death toll rises to 73",
  ])("keeps: %s", (title) => {
    expect(why(title)).toBeUndefined();
  });

  it.each([
    ["Why did Trump strike Cuba now?", "explains or lists"],
    [
      "How Berlin is trying to get ahead of New Year's Eve fireworks accidents",
      "explains or lists",
    ],
    [
      "Five key takeaways from Donald Trump’s speech about the US strikes in Cuba",
      "explains or lists",
    ],
    ["Tuesday briefing: What happened in Cuba, and what comes next?", "explains or lists"],
    ["🔴 Live: Trump says US military objective ‘has been accomplished’", "explains or lists"],
    ["Was 2026 the year that bitcoin ran out of hype? | Nils Pratley", "explains or lists"],
    ["Photos: See the aftermath and reaction to U.S. strikes on Cuba", "explains or lists"],
    ["Quiz: It's our good news in global health exam!", "explains or lists"],
    [
      "Zelensky warns of potential 'massive' Russian strikes ahead of next ceasefire",
      "a statement or a plan",
    ],
    ["Nigeria: Atiku Mourns Imo Plane Crash Victims, Prays for Survivor", "a statement or a plan"],
    [
      "Africa: Increasing Attacks Against LGBTIQ+ People Harm Us All - UN Rights Chief",
      "a statement or a plan",
    ],
    ["‘It never ended’: former imperial powers accused of perpetuating colonialism", "a quote"],
    ["Liberia: Weah Storms Central Monrovia", "explains or lists"],
    [
      "Victoria’s Coalition is ditching the ban on gas appliances. But that won’t fix the state’s looming energy problem",
      "explains or lists",
    ],
    ["Virginia zoo welcomes birth of baby pygmy hippo", "no event"],
    ["UPDATED: US attacks Cuba", "too vague"],
  ])("leaves out: %s", (title, reason) => {
    expect(why(title)).toBe(reason);
  });

  it("leaves out videos, opinion pages, sport and showbiz by their address, section or topic", () => {
    const title = "Building in Istanbul collapses onto highway during demolition";
    expect(why(title)).toBeUndefined();
    expect(why(title, { url: "https://www.aljazeera.com/video/newsfeed/2026/12/28/x" })).toBe(
      "not a news page",
    );
    expect(why(title, { url: "https://www.aljazeera.com/opinions/2026/12/28/x" })).toBe(
      "not a news page",
    );
    expect(why(title, { section: "News Analysis" })).toBe("not a news section");
    expect(why(title, { topic: "sports" })).toBe("sport or culture");
  });

  it("never carries a private person's name tied to a crime or a death", () => {
    expect(
      why(
        "Steven Rogers-Irvine, 52, charged with murder after 92-year-old’s body found in freezer in NSW Snowy Mountains",
      ),
    ).toBe("may name a private person");
    // In Title Case, any word that isn't known from ordinary text may be a name.
    expect(mayNamePrivate("Zimbabwe: A Bullet to the Head Shut Matinyarare for Good", ctx)).toBe(
      true,
    );
    // Hidden places and everyday words are not names.
    expect(mayNamePrivate("Mozambique: Two Dead, 550 Houses Damaged As Storm Hits Gaza", ctx)).toBe(
      false,
    );
  });
});

describe("an event other outlets tell isn't 'reported by one outlet'", () => {
  it("doubts it from two telling words", () => {
    expect(
      toldElsewhere(
        "Death toll in Gaza Strip reaches 75,000, health ministry says",
        ["Palestinian death toll from the Israel-Hamas war has reached 75,000"],
        ctx,
      ),
    ).toBe(true);
    expect(
      toldElsewhere(
        "Boat accident in Ecuador kills at least six during El Nino-fuelled storms",
        [
          "Helicopter crash kills four in Nepal",
          "At least three killed as powerful storm batters US east coast",
        ],
        ctx,
      ),
    ).toBe(false);
    // "Hong Kong" is one place, not two words in common.
    expect(
      toldElsewhere(
        "Five arrested after illegal worker dies in landslide at Hong Kong village",
        ["Hong Kong adult film actor dies during Phuket holiday"],
        ctx,
      ),
    ).toBe(false);
  });
});

describe("how many cards", () => {
  const now = Date.parse("2026-12-29T08:00:00Z");
  let n = 0;
  const make = (outlet: string, title: string, hoursAgo = 1, place?: Cluster["place"]) => {
    const t = new Date(now - hoursAgo * 3_600_000).toISOString().replace(".000Z", "Z");
    const h: Headline = {
      id: (n++).toString(16).padStart(12, "0"),
      outlet,
      title,
      url: "https://example.org/news/a",
      t,
      seen: t,
    };
    const c: Cluster = {
      id: h.id,
      title,
      headlines: [h.id],
      outlets: [outlet],
      first: t,
      last: t,
      topic: "disaster",
      heat: 0,
      breaking: false,
      ...(place ? { place } : {}),
    };
    return { h, c };
  };
  const pick = (all: { h: Headline; c: Cluster }[]) =>
    pickCards(
      all.map((x) => x.c),
      all.map((x) => x.h),
      ctx,
      now,
    );
  // Different events, so that none counts as another's.
  const things = ["quarry", "tunnel", "harbour", "market", "factory", "stadium", "warehouse"];
  const event = (i: number) => `Explosion at ${things[i]} kills ${i + 2}`;

  it("caps each outlet and the whole list", () => {
    expect(pick(Array.from({ length: 6 }, (_, i) => make("dw", event(i))))).toHaveLength(
      MAX_PER_OUTLET,
    );
    const many = ["bbc", "dw", "npr", "sky", "hkfp", "guardian", "france24"].flatMap((o, k) =>
      Array.from({ length: 4 }, (_, i) =>
        make(o, `Fire kills 3 at depot${k}x${i} near mill${k}y${i}`),
      ),
    );
    expect(pick(many)).toHaveLength(MAX_CARDS);
  });

  it("gives an agency report several outlets carried a card, even when it is a statement", () => {
    const title = "SpaceX says it slowed Starlink in Ukraine over unauthorized drone use";
    const a = make("france24", title);
    const b = make("guardian", title.replace("unauthorized", "unauthorised"));
    const both = { ...a.c, headlines: [a.h.id, b.h.id], outlets: ["france24", "guardian"] };
    expect(pick([a])).toEqual([]);
    expect(pickCards([both], [a.h, b.h], ctx, now)).toEqual([both]);
  });

  it("prefers the fresh and the many affected, and drops what is over a day old", () => {
    const old = make("bbc", "Flood leaves village without bridge", 30);
    const small = make("bbc", "Tourist bus overturns on mountain road", 10);
    const big = make("dw", "Ferry sinks off island, 60 dead", 10);
    expect(pick([old, small, big])).toEqual([big.c, small.c]);
  });

  it("shows one card for one event, and none where the feed and the map disagree", () => {
    const a = make("dw", "Cholera outbreak closes schools in Abuja");
    const b = make("dw", "Schools in Abuja shut by cholera outbreak, dozens sick", 2);
    expect(pick([a, b])).toHaveLength(1);
    const gaza = { name: "Gaza Strip", lon: 34.4, lat: 31.4, basis: "region" as const };
    const storm = "Mozambique: Two Dead, 550 Houses Damaged As Storm Hits Gaza";
    expect(pick([make("allafrica", storm, 1, gaza)])).toHaveLength(0);
    expect(pick([make("allafrica", storm)])).toHaveLength(1);
  });
});
