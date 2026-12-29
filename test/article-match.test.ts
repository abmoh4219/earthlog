import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { corrected } from "../scripts/edition/build";
import { editChapters } from "../scripts/lenses/editor";
import { withCoverage } from "../scripts/lenses/film";
import { privateInStory, withoutNames } from "../scripts/lenses/private-people";
import { cleanTitle, storyTitle, titleCredit, titleFromText } from "../scripts/lenses/title";
import { refusal } from "../scripts/news/context";
import { leadLine } from "../scripts/news/film";
import { type Gazetteer, makePlacer } from "../scripts/news/place";
import type { EditionStory } from "../src/scene/edition";
import { Country } from "../src/scene/schema";

const root = join(__dirname, "..");
const read = (p: string): unknown => JSON.parse(readFileSync(join(root, p), "utf8"));
const placer = makePlacer(
  read("scripts/news/places.json") as Gazetteer,
  z.array(Country).parse(read("public/geo/countries.json")),
);

// Recorded: stories of 11 to 25 December 2026 with the article each was given, its lead as read
// that day and the outlets' headlines. `right` is a person's judgement.
const cases = z
  .array(
    z.object({
      from: z.string(),
      title: z.string(),
      article: z.object({ title: z.string(), text: z.string() }),
      headlines: z.array(z.string()),
      right: z.boolean(),
    }),
  )
  .parse(read("test/fixtures/article-matches-2026-12.json"));

describe("is the article about the story?", () => {
  for (const c of cases)
    it(`${c.right ? "keeps" : "refuses"} "${c.article.title}" for "${c.title.slice(0, 60)}"`, () => {
      const refused = refusal(c.article, c.headlines, placer, 2026);
      if (c.right) expect(refused).toBeUndefined();
      else expect(refused?.why).toBeTruthy();
    });

  it("tells Thailand's People's Party from Egypt's People Party (29 December 2026)", () => {
    const headlines = ["People's Party members on city council downplay departures"];
    const egypt = {
      title: "People Party",
      text: "The People Party is an Islamist party in Egypt which is part of the Anti-Coup Alliance.",
    };
    expect(refusal(egypt, headlines, placer, 2026)?.why).toBe("a different name");
    const spain = {
      title: "People's Party (Spain)",
      text: "The People's Party is a conservative and Christian democratic political party in Spain.",
    };
    expect(refusal(spain, headlines, placer, 2026)?.why).toBe("another country's");
    const madrid = ["Spain's People's Party members walk out of Madrid council"];
    expect(refusal(spain, madrid, placer, 2026)?.why).not.toBe("another country's");
  });

  it("doesn't tell the life of the minister who only gave the news (Owerri, 29 December 2026)", () => {
    const keyamo = {
      title: "Festus Keyamo",
      text: "Festus Egwarewa Keyamo SAN (born 21 January 1970) is a Nigerian lawyer, columnist and human rights activist who serves as the minister of Aviation and Aerospace Development of Nigeria.",
    };
    const crash = [
      "Owerri Plane Crash: Ukrainian pilot, three female crew members killed – Keyamo",
      "Nigeria: Owerri Aircraft Crash - Search and Rescue Ongoing - Keyamo",
      "Nigeria: Imo Crash - Four Crew Members Killed, Female Co-Pilot Rescued - Keyamo",
      "Nigeria: One Dead, Three Missing As Aircraft Crashes Near Owerri Airport",
      "Four dead, one injured as aircraft crashes in Imo",
    ];
    expect(refusal(keyamo, crash, placer, 2026)?.why).toBe("a person the headlines don't name");
  });

  it("refuses everyday things by their initials, and an outlet that names itself", () => {
    const atm = {
      title: "ATM",
      text: "An automated teller machine (ATM) is an electronic telecommunications device that enables customers of financial institutions to perform financial transactions.",
    };
    const bank =
      "Court finds bank liable for discriminating against blind customer over ATM card issuance";
    expect(refusal(atm, [bank], placer, 2026)?.why).toBe("an everyday thing");
    const paper = {
      title: "Premium Times",
      text: "Premium Times is a Nigerian online newspaper based in Abuja, the capital of Nigeria.",
    };
    const letter =
      "Peter Obi’s Fake Account: PREMIUM TIMES releases authentic Fidelity Bank letter to EFCC";
    expect(refusal(paper, [letter], placer, 2026)?.why).toBe("the outlet itself");
  });

  it("offers a disease's or a summit's yearly event another search", () => {
    const ebola = cases.find((c) => c.article.title === "Ebola");
    expect(ebola && refusal(ebola.article, ebola.headlines, placer, 2026)?.broad).toBe(true);
  });
});

describe("titles", () => {
  it("cleans an outlet's headline and still credits it", () => {
    const maradona =
      "🔴 Members of Maradona's medical team given prison terms of up to 10 years over football icon's death";
    const clean = cleanTitle(maradona);
    expect(clean).toMatch(/^Members of Maradona's/);
    expect(titleCredit(clean, [{ outlet: "france24", title: maradona }])).toBe(
      " · headline from France 24",
    );
    expect(cleanTitle("LIVE: US House overwhelmingly votes to override Trump veto")).toBe(
      "US House overwhelmingly votes to override Trump veto",
    );
    expect(cleanTitle("Arsenal vs Manchester United LIVE: Premier League")).toBe(
      "Arsenal vs Manchester United: Premier League",
    );
    expect(
      cleanTitle(
        "G20 begins with notable absences. And, teen to be charged as adult in Liang killing",
      ),
    ).toBe("G20 begins with notable absences");
    expect(cleanTitle("Israeli strike kills four UN peacekeepers in Syria: What we know")).toBe(
      "Israeli strike kills four UN peacekeepers in Syria",
    );
  });

  it("never cuts inside a number, before the verb or with an ellipsis", () => {
    expect(
      titleFromText(
        "Australian hardware chain Bunnings announces 70,000 customers' records have been hacked.",
      ),
    ).toBe(
      "Australian hardware chain Bunnings announces 70,000 customers' records have been hacked",
    );
    expect(
      titleFromText(
        "Four people, including three Iranians, are killed and one was injured in an alleged United States drone strike on a car on Highway 6 in Iraq.",
      ),
    ).toMatch(/^Four people are killed and one was injured/);
    expect(
      titleFromText(
        "The district court in Amsterdam, Netherlands, bans sales of Meta smart glasses in the country over privacy concerns and prohibits the company from using recordings of Dutch residents to train artificial intelligence models.",
      ),
    ).toBe(
      "The district court in Amsterdam bans sales of Meta smart glasses in the country over privacy concerns",
    );
    expect(
      titleFromText(
        "Luigi Mangione is sentenced to over 35 years in United States federal prison for the stalking and murder of UnitedHealthcare CEO Brian Thompson in 2024. Mangione remains subject to additional charges.",
      ),
    ).toBe("Luigi Mangione is sentenced to over 35 years in United States federal prison");
  });

  it("says what happened rather than a bare name, unless the name is the event", () => {
    expect(
      storyTitle({
        article: "Clint Eastwood",
        own: true,
        headlines: [
          "Clint Eastwood dead at 96",
          "Clint Eastwood dies at 96",
          "Clint Eastwood, Oscar-winning director and actor, dies at 96",
        ],
      }),
    ).toMatch(/dies at 96$/);
    expect(
      storyTitle({
        article: "2026 Barič explosion",
        own: true,
        news: "Serbia begins three days of national mourning.",
        headlines: [],
      }),
    ).toBe("2026 Barič explosion");
    // Coverage can hold another story's headline (recorded, 24 December).
    expect(
      storyTitle({
        news: "In Singapore, the personal information of 1.1 million NHG Health customers was accessed without authorisation, including their names, contact details, and National Registration Identity Card numbers.",
        headlines: ["Singapore bus driver shot dead by police after dramatic expressway chase"],
      }),
    ).toMatch(/NHG Health customers was accessed without authorisation$/);
    expect(storyTitle({ article: "Ray Gunn", own: true, headlines: [] })).toBe("Ray Gunn");
  });
});

describe("the film of 21 December about a private person", () => {
  const story = (
    read("public/editions/2026-12-21/edition.json") as { stories: EditionStory[] }
  ).stories.find((s) => s.slug === "british-court-sentences-man-to-life-for-raping-ex-wife-in-pe");
  const young = cases.find((c) => c.article.title === "Joanne Young");
  if (!story?.coverage || !young) throw new Error("fixture");
  const title = "British court sentences man to life for raping ex-wife in Pelicot-like case";
  const guardian = young.headlines.find((h) => h.startsWith("Joanne Young")) ?? "";
  const shot = { lon: 0, lat: 0, range: 1e6 };
  const chapter = { title: "What happened", seconds: 10, shot, beats: [] };

  it("knows her from the headlines alone, once the article is refused", () => {
    expect(privateInStory({ title }, young.headlines)).toEqual(["Joanne Young"]);
  });

  it("quotes the other outlets, and keeps the fourth as a link", () => {
    const out = withCoverage([chapter], story).at(-1);
    expect(out?.beats).toHaveLength(3);
    expect(JSON.stringify(out?.beats)).not.toMatch(/Joanne|Young/);
    expect(out?.panels?.[0]?.kind === "facts" && out.panels[0].items).toHaveLength(4);
    const only = { ...story, coverage: story.coverage?.filter((c) => c.title === guardian) };
    expect(withCoverage([chapter], only as EditionStory).at(-1)?.beats[0]?.text).toBe(
      "Reported by The Guardian.",
    );
  });

  it("drops the judge's sentence, which uses only her first name", () => {
    const beats = [
      `The judge, Sir Pushpinder Saini, called Joanne a "hero of our times" when sentencing her former husband to life imprisonment, with a minimum term of 25 years, on 21 December 2026.`,
      young.article.text,
    ].map((text) => ({ text, cites: ["a"] }));
    const out = editChapters([{ ...chapter, beats }], { lens: "person", title });
    expect(out[0]?.beats).toEqual([]);
  });

  it("keeps the exact words of the headline that don't name her", () => {
    const e = withoutNames({ label: `The Guardian: ${guardian}`, quote: guardian }, [
      "Joanne Young",
    ]);
    expect(e.quote).not.toMatch(/Joanne|Young/);
    expect(guardian).toContain(e.quote);
    expect(e.label).not.toMatch(/Joanne|Young/);
  });

  it("refilming takes the article off", () => {
    const wrong = {
      ...story,
      title,
      about: young.article.text,
      article: { title: "Joanne Young", url: "https://en.wikipedia.org/wiki/Joanne_Young" },
      lens: "person",
    } as EditionStory;
    const right = corrected(wrong, placer, "2026-12-21");
    expect(right.article).toBeUndefined();
    expect(right.about).toBeUndefined();
    expect(right.lens).toBe("general");
  });
});

it("the lead caption carries no emoji", () => {
  const h = {
    id: "aaaaaaaaaaaa",
    outlet: "france24",
    title: "🔴 Israeli military 'inadvertently' hit UN post in Syria, killing four peacekeepers",
    url: "https://example.org/a",
    t: "2026-12-16T10:00:00Z",
    seen: "2026-12-16T10:00:00Z",
  };
  expect(leadLine([h])?.text).toMatch(/^Israeli military/);
});

describe("matches a wider search would wrongly find (recorded, 25 December)", () => {
  const refused = (title: string, text: string, headlines: string[]) =>
    refusal({ title, text }, headlines, placer, 2026)?.why;

  it("refuses a surname that fits anyone, and a prize only mentioned", () => {
    // Leads shortened by hand; the headlines are recorded.
    expect(
      refused("Ravi Kishan", "Ravi Kishan (born 17 July 1969) is an Indian actor and politician.", [
        "India beat Sri Lanka by 30 runs LIVE: Second T20 cricket international",
        "Kishan hits 82 as India beat Sri Lanka by 30 runs to seal T20 series 2-0",
      ]),
    ).toBeTruthy();
    expect(
      refused("Lionel Messi", "Lionel Messi (born 24 June 1987) is an Argentine footballer.", [
        "Messi ad agency VCCP to land Goldman as investor",
      ]),
    ).toBeTruthy();
    expect(
      refused("2026 Nobel Peace Prize", "The 2026 Nobel Peace Prize was announced in Oslo.", [
        "Nobel Peace Prize laureate discusses Christmas in Ukraine amid ongoing war",
      ]),
    ).toBeTruthy();
  });
});
