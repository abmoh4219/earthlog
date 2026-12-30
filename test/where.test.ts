import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type Gazetteer, makePlacer } from "../scripts/news/place";
import { topicOf } from "../scripts/news/topic";
import { Country } from "../src/scene/schema";
import type { Topic } from "../src/scene/topics";

const root = join(__dirname, "..");
const read = (p: string): unknown => JSON.parse(readFileSync(join(root, p), "utf8"));
const placer = makePlacer(
  read("scripts/news/places.json") as Gazetteer,
  z.array(Country).parse(read("public/geo/countries.json")),
);
const where = (titles: string | string[], topic?: Topic) =>
  placer.where(typeof titles === "string" ? [titles] : titles, topic);

/**
 * Stories and cards of 24 to 29 December 2026 ("dev" and "held") and of 8 November ("november"),
 * each with the place a person gave it: a country's code, a town's or region's name, or "-" for
 * none. `also` is what would be right too, `in` the country of a town or region. The rules were
 * written on "dev"; "held" and "november" were scored once before anything was changed for them.
 */
const labelled = z
  .array(
    z.object({
      part: z.enum(["dev", "held", "november"]),
      place: z.string(),
      also: z.array(z.string()).default([]),
      in: z.string().optional(),
      headlines: z.array(z.tuple([z.string(), z.string()])).min(1),
    }),
  )
  .parse(read("test/fixtures/headline-places-2026-12.json"));

const plain = (s: string) => s.normalize("NFKD").replace(/[^\p{L}]/gu, "");
const isCode = (s: string) => /^[A-Z]{2}$/.test(s);

function score(part: string) {
  const out = { right: 0, exact: 0, vague: 0, wrong: [] as string[], missing: 0, all: 0 };
  for (const x of labelled.filter((l) => l.part === part)) {
    out.all++;
    const p = where(
      x.headlines.map(([, title]) => title),
      topicOf(x.headlines.map(([, title]) => ({ title }))),
    );
    const got = !p
      ? "-"
      : p.basis === "country" || p.country === "HK" || p.country === "SG"
        ? (p.country ?? p.name)
        : p.name;
    if ([x.place, ...x.also].some((o) => plain(o) === plain(got) && isCode(o) === isCode(got))) {
      out.right++;
      if (got !== "-" && !isCode(got)) out.exact++;
    } else if (!p) out.missing++;
    else if (p.basis === "country" && x.in === p.country) out.vague++;
    else out.wrong.push(`${got}, not ${x.place}: ${x.headlines[0]?.[1]}`);
  }
  return out;
}

describe("where stories happened, against places given by hand", () => {
  it.each([
    ["dev", 0.9],
    ["held", 0.9],
    ["november", 0.85],
  ])("%s: at most 2 in 100 wrong", (part, right) => {
    const s = score(part);
    expect(s.wrong.length / s.all, s.wrong.join("\n")).toBeLessThanOrEqual(0.02);
    expect(s.right / s.all).toBeGreaterThanOrEqual(right);
  });
});

describe("where: mistakes seen on Now, December 2026", () => {
  it("reads states and towns, and never a people or a man as a town", () => {
    expect(where("India news: Seven Naga men shot dead in Manipur")).toMatchObject({
      name: "Manipur",
      country: "IN",
    });
    expect(where("Man held over Chinese kidnap attempt")).toBeUndefined();
    expect(
      where("New acting administrator takes charge in West New Britain ahead of election year"),
    ).toMatchObject({ name: "West New Britain", country: "PG" });
    expect(
      where("Germany news: Several still missing after Leverkusen building collapse"),
    ).toMatchObject({ name: "Leverkusen", country: "DE" });
    expect(where("Yemeni army commander killed in Taiz")).toMatchObject({
      name: "Taiz",
      country: "YE",
    });
    expect(where("South Africa: Police Probe Killings of 13 Ekurhuleni Women")).toMatchObject({
      name: "Ekurhuleni",
      country: "ZA",
    });
    expect(
      where("Out-of-control bushfires rage in Victoria and SA as Melbourne bakes"),
    ).toMatchObject({ name: "Victoria", country: "AU" });
    expect(
      where("Five arrested after illegal worker dies in landslide at Hong Kong village"),
    ).toMatchObject({ country: "HK" });
  });

  it("does not read a place inside another name", () => {
    expect(
      where("Trump invokes the Monroe Doctrine to justify attacking Cuba. Here's its history"),
    ).toBeUndefined();
    expect(
      where("Man City’s Maresca defends under-fire Donnarumma as Newcastle trip looms", "sports"),
    ).toBeUndefined();
    expect(where("Manchester United beat Nottingham Forest 2-0", "sports")).toBeUndefined();
    const chile = where([
      "Did Anglo American bosses hide the cause of Chile’s toxic river spill?",
      "Santiago governor says Anglo American should lose mining licence over toxic chemical spill",
    ]);
    expect(chile?.country).toBe("CL");
  });

  it("gives no place when the feed's country and the headline's disagree", () => {
    expect(
      where("South Sudan: Jubaland Forces Launch Operation Against Al-Shabaab in Lower Juba"),
    ).toBeUndefined();
    // Gaza is also a province of Mozambique.
    expect(where("Mozambique: Two Dead, 550 Houses Damaged As Storm Hits Gaza")).toBeUndefined();
  });

  it("tells the scene from who acts, who is blamed and what it is about", () => {
    expect(where("‘No joy’: Russia steps up attacks on Ukrainians, economy")?.country).toBe("UA");
    expect(
      where("Trump refuses to sign US Congress’s effort to restrict chip sales to China")?.country,
    ).not.toBe("CN");
    expect(where("Trump blames Cuba for funding Black Lives Matter protests")).toBeUndefined();
    expect(
      where("Spain withdraws from Eurovision over Gaza for second consecutive year")?.country,
    ).toBe("ES");
    expect(
      where("Bangladesh accuses Indian authorities of role in Hasina's return bid"),
    ).toBeUndefined();
    expect(where("Thousands rally in Europe against US strikes on Cuba")).toBeUndefined();
    expect(where("US and China agree to extend trade truce by six months")).toBeUndefined();
  });

  it("needs the headlines to agree: one of three about the UK is not the UK", () => {
    expect(
      where([
        "Climate change linked to 19 of 24 extreme weather events in 2026: Report",
        "Choking fires, deadly heat and devastating floods: 2026 in extreme weather",
        "Land of fire and drought: how extreme weather affected UK wildlife in 2026",
      ]),
    ).toBeUndefined();
  });

  it("places no live page and no match or transfer without its ground", () => {
    expect(
      where("Iran war live: Araghchi calls US a threat to global peace; Hormuz ships hit"),
    ).toBeUndefined();
    expect(
      where("Richarlison leaves Tottenham to join Trabzonspor, links up with Salah", "sports"),
    ).toBeUndefined();
  });

  it("asks for the country when a name is two places", () => {
    expect(where("Floods in Punjab kill 20")).toBeUndefined();
    expect(where("Pakistan: Floods in Punjab kill 20")).toMatchObject({ country: "PK" });
    expect(where("Storm in Georgia kills two")).toBeUndefined();
  });

  it("gives towns in disputed areas no country", () => {
    for (const [title, name] of [
      ["Attack in Srinagar", "Srinagar"],
      ["Fire in Sevastopol", "Sevastopol"],
      ["Thousands gather for Christmas in Bethlehem", "Bethlehem"],
    ] as const) {
      expect(where(title)?.name).toBe(name);
      expect(where(title)?.country).toBeUndefined();
    }
  });

  it("falls back to the country when headlines name three towns", () => {
    expect(
      where(
        "Nigeria: Rice Stampede - Nigeria Mourns As Deaths in Ebonyi, Bauchi, Cross River Reach 50",
      ),
    ).toMatchObject({ basis: "country", country: "NG" });
  });
});

describe("whose country it is (headlines of 28 to 30 December 2026)", () => {
  it("is not the country of the paper that wrote it", () => {
    expect(
      where([
        "Nigeria: Canada, Brazil, Mexico Express 'Deep Concern' About U.S. Strikes On Cuba",
        "Cuba strike: Argentina and Colombia back it, Brazil and Mexico condemn it",
        "Brazil, Canada and Mexico urge US to halt further strikes on Cuba",
      ]),
    ).toBeUndefined();
    // Its own affairs keep the label.
    expect(where("Nigeria: Tinubu Presents N69.38 Trillion 2027 Appropriation Bill")?.country).toBe(
      "NG",
    );
    expect(where("Somalia: IGAD Calls for U.S.-Somalia Talks Over Remittances")?.country).toBe(
      "SO",
    );
  });

  it("is none when it happens all over the world", () => {
    expect(
      where([
        "Protests erupt across US against attack on Cuba",
        "Thousands protest worldwide against US strikes on Cuba",
        "Photos: Protests erupt worldwide in solidarity with Cuba against US strikes",
      ]),
    ).toBeUndefined();
  });

  it("is an island a fire burns on", () => {
    expect(where("Brush fire on Hawaii’s Big Island threatens homes")?.name).toBe("Hawaii");
  });
});

describe("the topic (headlines of 28 to 30 December 2026)", () => {
  it.each<[string, Topic[]]>([
    ["US and Cuba trade verbal blows in tense UN security council meeting", ["politics"]],
    ["U.N. Security Council members condemn U.S. strikes on Cuba", ["conflict", "politics"]],
    ["US strikes Havana port, Trump says Cuban drone programme destroyed", ["conflict"]],
    ["Two F-16 fighter jets collide on tarmac at US airport in Arizona", ["disaster"]],
    ["UK house price growth flatlined in 2026 as Iran war drove up borrowing costs", ["business"]],
    ["Dune to show in China after premiere cancelled over Dalai Lama row", ["culture"]],
  ])("%s", (title, topics) => expect(topics).toContain(topicOf([{ title }])));

  it("is not war when a temple is attacked", () => {
    expect(topicOf([{ title: "One dead in attack on a Sikh temple" }])).not.toBe("conflict");
  });
});
