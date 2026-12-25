import { describe, expect, it } from "vitest";
import { editChapters } from "../scripts/lenses/editor.ts";
import type { ChapterDraft } from "../scripts/lenses/film.ts";
import { namesAny, privatePeople } from "../scripts/lenses/private-people.ts";

/** Whether a film would drop this sentence. */
const drops = (text: string, title = "A story") => namesAny(text, privatePeople([text], title));

// Recorded from the films of 11 to 24 December 2026.
const FITTERER =
  "The Milwaukee Police Department named 19-year-old Kaiden S. Fitterer (February 2007 – December 11, 2026) as the perpetrator of the shooting.";
const OCHOA =
  "On December 15, 2026, Hennepin County attorney Mary Moriarty filed charges against Jesus Ochoa, accusing him of intentional second-degree murder and unintentional second-degree murder…";
const OCHOA_AGAIN =
  "In December 2026, Hennepin County charged Ochoa with two counts of second-degree murder in Pretti's killing.";
const GENDRON =
  "21 December: Far-right white supremacist and neo-Nazi Payton Gendron, the perpetrator of the 2022 shooting in Buffalo, New York, United States, is convicted of federal hate crimes.";
const MANGIONE =
  "18 December: Luigi Mangione is sentenced to over 35 years in United States federal prison for the stalking and murder of UnitedHealthcare CEO Brian Thompson in 2024.";

describe("private people", () => {
  it("drops sentences that name a perpetrator, an accused or a convict", () => {
    for (const s of [FITTERER, OCHOA, OCHOA_AGAIN, GENDRON, MANGIONE]) expect(drops(s)).toBe(true);
    expect(privatePeople([OCHOA], "A story")).toEqual(["Jesus Ochoa"]);
  });

  it("drops sentences that name a victim", () => {
    // Recorded, but with another title: under her own name the story is left alone (below).
    expect(
      drops(
        "Joanne Young (born 1977) is a British woman from Swindon, Wiltshire, who was drugged and raped over more than 13 years by her then-husband Philip Young and sexually abused by other men he recruited online.",
        "British court sentences man to life",
      ),
    ).toBe(true);
    // Made up.
    expect(drops("Officers shot and killed 41-year-old Maria Lopez outside her home.")).toBe(true);
    expect(drops("Maria Lopez, a nurse from Swindon, was killed in the attack.")).toBe(true);
  });

  it("keeps public figures, and people accused of something that isn't a crime", () => {
    for (const s of [
      "In December 2026, left-wing investigative publication Mediapart accused Mélenchon of posting antisemetic content and conspiracy theories on his social media accounts.",
      "9 December: One person is killed and another injured in an attempted drone attack on the helicopter of Colombian president Abelardo de la Espriella in Pasto, Nariño Department.",
      "The Epstein files are a collection of documents related to the activities of American financier and convicted child sex offender Jeffrey Epstein…",
      "Lee Majors died on December 12, 2026, in Houston, at the age of 87.",
      "John Bolton, former national security adviser to United States president Donald Trump, is sentenced to six months imprisonment for leaking classified information.",
      "Russell Edward Brand is an English convicted rapist, comedian, actor and media personality.",
    ])
      expect(drops(s)).toBe(false);
  });

  it("keeps sentences without a name, and places and bodies that look like one", () => {
    for (const s of [
      "They include the perpetrator of a stabbing at the Sri Lankan embassy in Amman that killed one security officer in November…",
      "In December 2026, Hennepin County charged two agents with second-degree murder.",
      "Two people, including the perpetrator, are killed and another person is injured after a shooting at an Islamic center in Milwaukee, Wisconsin, United States.",
      "Indonesia terminates the search for 14 missing miners after flooding at an unauthorized gold mine in Bogor Regency, West Java, killed 13 people.",
      "Six people are killed and two others are injured after a fire razes a residential area in Santa Rosa, Nueva Ecija, Philippines.",
      "Israeli attacks across the Gaza Strip kill at least six Palestinians, including a pregnant woman and her husband in al-Mawasi, Khan Younis, and several in Jabalia.",
    ])
      expect(drops(s)).toBe(false);
  });

  it("leaves alone the person a story's title names", () => {
    const pretti =
      "On January 24, 2026, Alex Jeffrey Pretti, a 37-year-old American intensive care nurse for the United States Department of Veterans Affairs, was shot and killed by two United States Customs…";
    expect(drops(pretti, "Killing of Alex Pretti")).toBe(false);
    expect(drops(pretti, "Shooting in Minneapolis")).toBe(true);
  });

  it("doesn't confuse people who share a surname", () => {
    const people = ["Alice Huang"];
    expect(namesAny("Founded in 1993 by Jensen Huang and Curtis Priem.", people)).toBe(false);
    expect(namesAny("Prosecutors said Huang had left.", people)).toBe(true);
  });
});

describe("editChapters and private people", () => {
  const shot = { lon: 0, lat: 0, range: 1e6 };
  const edit = (c: Partial<ChapterDraft>, title = "Luis Example") =>
    editChapters([{ title: "What happened", seconds: 20, shot, beats: [], ...c }], {
      lens: "person",
      title,
    })[0];
  const beat = (text: string) => ({ text, cites: ["a"] });

  it("drops the sentence, and the 'He' after it, which would now mean the film's subject", () => {
    const out = edit({
      beats: [
        beat(FITTERER),
        beat("He had bought the weapon in November, police said."),
        // Recorded after the Ochoa sentence, 16 December.
        beat(
          "Texan governor-elect Gina Hinojosa stated on 17 December that she would support efforts to have him extradited to Minnesota if he did not surrender himself.",
        ),
        beat("The mosque reopened on Sunday with a service for its members."),
      ],
    });
    expect(out?.beats.map((b) => b.text)).toEqual([
      "The mosque reopened on Sunday with a service for its members.",
    ]);
  });

  it("drops a later mention by surname, and keeps an outlet's exact headline", () => {
    const headline = "BBC News headlined it: “Jesus Ochoa charged with murder”";
    const out = edit({
      beats: [beat(OCHOA), beat("The agency said Ochoa had joined in 2018."), beat(headline)],
    });
    expect(out?.beats.map((b) => b.text)).toEqual([headline]);
  });

  it("drops panel rows that name them, and a panel left empty", () => {
    const panel = (id: string, ...texts: string[]) => ({
      id,
      kind: "facts" as const,
      title: "Related",
      items: texts.map((text) => ({ label: "21 December", text, cites: ["a"] })),
    });
    const out = edit({
      beats: [beat("Snow closed two airports on Thursday morning.")],
      panels: [panel("a", GENDRON, "Snow closes two airports."), panel("b", GENDRON)],
    });
    expect(out?.panels).toEqual([panel("a", "Snow closes two airports.")]);
  });
});
