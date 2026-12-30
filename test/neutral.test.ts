// Whose judgement a headline carries (scripts/lenses/neutral.ts), on headlines recorded from
// November and December 2026, whichever side they come from.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type Report, reader, tellEvent } from "../scripts/lenses/event.ts";
import { isLoaded, quoted } from "../scripts/lenses/neutral.ts";
import { titleCredit } from "../scripts/lenses/title.ts";
import { clusterHeadlines } from "../scripts/news/cluster.ts";
import { Country } from "../src/scene/schema.ts";

const read = reader(
  z
    .array(Country)
    .parse(
      JSON.parse(readFileSync(join(__dirname, "..", "public", "geo", "countries.json"), "utf8")),
    ),
);
const report = (outlet: string, title: string, t: string): Report => ({
  outlet,
  title,
  t,
  evidence: `news:${outlet}:${t}`,
});
const tell = (title: string, reports: Report[]) =>
  tellEvent({ title, date: "2026-12-29", attacks: false, reports, read });

const LOADED = "75,000 Palestinians killed in Israel’s genocidal war on Gaza";
const PLAIN = "Number of Palestinians killed in Gaza passes 75,000 as girl, 10, is latest victim";

describe("a judgement in the outlet's own voice", () => {
  it.each([
    LOADED,
    "Gaza’s Christians mark fourth Christmas amid genocide",
    "US strikes Cuba: Military response would be 'suicide' for regime",
    "Mozambique: Terrorists Raid Church During Religious Gathering in Niassa",
    "Hong Kong influencer Abby Choi's ex-husband and in-laws convicted of her brutal murder",
  ])("%s", (h) => expect(isLoaded(h)).toBe(true));

  // Made up, one word at a time: the same rule for every side.
  it.each([
    "Russian invaders pushed back near Kharkiv",
    "Kyiv puppet government rejects talks",
    "Israeli occupiers raid Jenin",
    "Hamas terrorists release two hostages",
    "Iranian regime tests new missile",
    "Funeral held for martyrs of Beirut strike",
    "Army massacres villagers in north",
    "So-called peace council meets in Geneva",
  ])("%s", (h) => expect(isLoaded(h)).toBe(true));
});

describe("a judgement the headline gives to someone, or a name", () => {
  it.each([
    PLAIN,
    "Myanmar committed genocide against Rohingya minority, top UN court rules",
    "ICJ to rule on Rohingya genocide case against Myanmar",
    "Iran designates Australian navy as terrorist organisation in political retaliation",
    "Sudan declares Ethiopia an aggressor state over alleged attacks",
    "US ambassador says Cuba's regime is 'shaky' as military activity draws attention",
    "Israeli settlers who set fire to West Bank churches condemned as 'terrorists'",
    'West Bank attacks: Opposition leader Eisenkot decries "Jewish terrorism"',
    "Cuba lashes out at US over ‘cowardly aggression’ in UN meeting",
    "Poland launches terrorism probe into mass shooting in Krakow",
    "EU agrees new sanctions regime",
    "Crowds gather in Martyrs' Square",
  ])("%s", (h) => expect(isLoaded(h)).toBe(false));
});

describe("a film", () => {
  const gaza = [
    report("aljazeera", LOADED, "2026-12-28T21:59:00Z"),
    report("guardian", PLAIN, "2026-12-29T21:16:00Z"),
  ];

  it("tells the plain report of the same fact, once, whichever the story is named after", () => {
    for (const title of [LOADED, PLAIN]) {
      const t = tell(title, gaza);
      expect(t?.title).toBe(PLAIN);
      expect(t?.opening.text).toBe(`${PLAIN} (The Guardian, 21:16 UTC).`);
      // One fact: no film is made of it.
      expect(t?.rest).toEqual([]);
    }
  });

  it("shows it as the outlet's quotation, credited, when nothing else reports it", () => {
    const t = tell(LOADED, gaza.slice(0, 1));
    expect(t?.opening.text).toBe(`Al Jazeera, 28 December, 21:59 UTC: “${LOADED}”`);
    expect(t?.title).toBe(`“${LOADED}”`);
    expect(titleCredit(t?.title ?? "", gaza)).toBe(" · headline from Al Jazeera");
  });

  it("does the same with another side's word", () => {
    const h = "US strikes Cuba: Military response would be 'suicide' for regime";
    const t = tell(h, [report("france24", h, "2026-12-29T10:00:00Z")]);
    expect(t?.opening.text).toBe("France 24: “Military response would be 'suicide' for regime”");
  });

  it("keeps quotation marks inside a quotation apart", () => {
    expect(quoted('He said "no" to “them”')).toBe("“He said ‘no’ to ‘them’”");
  });
});

describe("the story's name", () => {
  it("is the plain headline when there is one", () => {
    const hs = [LOADED, "75,000 Palestinians killed in Israel's war on Gaza, ministry says"].map(
      (title, i) => ({
        id: `${i}`.padStart(12, "0"),
        outlet: ["aljazeera", "bbc"][i] ?? "",
        title,
        url: "https://example.org/a",
        t: `2026-12-29T0${i}:00:00Z`,
        seen: "2026-12-29T03:00:00Z",
      }),
    );
    expect(clusterHeadlines(hs).map((c) => c.title)).toEqual([hs[1]?.title]);
  });
});

describe("one fact in other words is no second fact (films of 30 December 2026)", () => {
  it.each([
    [
      "Eleven-year-old becomes Mongolia's top Buddhist leader",
      "An 11-year-old takes Mongolia's highest Buddhist throne",
    ],
    [
      "Pope welcomes Chow Chow puppy Max to Vatican",
      "Pope Leo XIV gets a Chow Chow puppy named Max, breaking Vatican tradition",
    ],
    [
      "South Africa beat England by 191 runs in second Test to level the series",
      "South Africa blow away England to win 2nd Test and square series",
    ],
    [
      "Argentina raises price of ‘golden passport’ offering investors citizenship",
      "Argentina hikes price tag for golden passports to US$500,000",
    ],
    [
      "Thousands flee Sudan border fighting as Ethiopia tensions rise",
      "Sudan: Escalating Violence Forces Thousands to Flee in Sudan",
    ],
    [
      "Trump says US military launched strike on Cuba",
      "US launches long-threatened attack on Cuban military targets",
    ],
    [
      "US strikes on Cuba divide Latin America",
      "Trump’s attack on Cuba widens rift among Latin American leaders",
    ],
    [
      "Homes evacuated on Hawaii as fast-moving fire threatens neighbourhoods",
      "Brush fire on Hawaii’s Big Island threatens homes and forces evacuations",
    ],
    [
      "Astronauts restore ISS functionality on third spacewalk to repair station’s cooling system",
      "Astronauts conduct third spacewalk to fix International Space Station pump",
    ],
  ])("%s", (a, b) => {
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const) {
      const t = tell(x, [
        report("bbc", x, "2026-12-29T12:00:00Z"),
        report("dw", y, "2026-12-29T09:00:00Z"),
      ]);
      expect(t?.rest).toEqual([]);
    }
  });

  it("drops a warning of what would happen once it has happened", () => {
    const t = tell("Sheikh Hasina denied Bangladesh entry in first attempt since 2024 exile", [
      report(
        "guardian",
        "Bangladesh’s ousted PM Sheikh Hasina faces ‘immediate’ arrest if she returns Monday, prosecutor warns",
        "2026-12-27T07:15:00Z",
      ),
      report(
        "aljazeera",
        "Sheikh Hasina denied Bangladesh entry in first attempt since 2024 exile",
        "2026-12-28T14:06:00Z",
      ),
      report(
        "aljazeera",
        "Protesters demolish party office of ousted Bangladeshi PM Sheikh Hasina",
        "2026-12-28T14:11:00Z",
      ),
    ]);
    const all = [t?.opening, ...(t?.rest ?? [])].map((c) => c?.text).join("\n");
    expect(all).not.toMatch(/faces/);
    expect(all).toMatch(/denied Bangladesh entry/);
    expect(all).toMatch(/demolish party office/);
  });
});
