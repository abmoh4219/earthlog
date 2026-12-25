import { describe, expect, it } from "vitest";
import { cellLines, conflictFigures } from "../scripts/lenses/conflict-figures.ts";

/** Sentences a film would say for an infobox's fields. */
const say = (fields: Record<string, string>) => {
  const f = conflictFigures(new Map(Object.entries(fields)));
  return { sides: f.sides?.text, casualties: f.casualties?.text };
};
const NOTHING = { sides: undefined, casualties: undefined };

// Recorded from the Wikipedia revisions the films cite (CC BY-SA), references shortened.
describe("casualties of an event without sides", () => {
  it("names the dead and the injured, and the ministry the infobox credits (revision 1392188249)", () => {
    const gaza = {
      deaths:
        "74,000+{{efn|text=The casualty numbers are provided by [[Gaza Health Ministry]]<ref>{{cite web|title=x}}</ref>}}",
      injuries: "176,000+",
      perpetrators: "{{flag|Israel}}\n* {{air force|Israel}}",
    };
    expect(say(gaza)).toEqual({
      sides: undefined,
      casualties:
        "Casualties, as Wikipedia records them from the Gaza Health Ministry: 74,000+ dead and 176,000+ injured.",
    });
    const rows = conflictFigures(new Map(Object.entries(gaza))).casualties?.rows;
    expect(rows?.map((r) => [r.label, r.text])).toEqual([
      ["Dead", "74,000+"],
      ["Injured", "176,000+"],
    ]);
    expect(rows?.[0]?.quote).toContain("The casualty numbers are provided by Gaza Health Ministry");
  });

  it("tells a shooting without sides, and leaves out a count of zero (revisions 1391066543, 1391222806)", () => {
    expect(say({ deaths: "2 (including the perpetrator)", injuries: "1" }).casualties).toBe(
      "Casualties, as Wikipedia records them from its sources: 2 dead (including the perpetrator) and 1 injured.",
    );
    expect(
      say({
        deaths: "3 (including the perpetrator)",
        injuries: "0 (one wounded, died after attack)",
      }).casualties,
    ).toBe(
      "Casualties, as Wikipedia records them from its sources: 3 dead (including the perpetrator).",
    );
  });

  it("keeps who the dead were (Strait of Hormuz, revision 1391160878)", () => {
    expect(say({ deaths: "24 seafarers<br />1 port worker", injuries: "35+<ref>x</ref>" })).toEqual(
      {
        sides: undefined,
        casualties:
          "Casualties, as Wikipedia records them from its sources: 24 seafarers and 1 port worker dead and 35+ injured.",
      },
    );
  });

  it("tells a 'casualties' field only when it says what it counts", () => {
    expect(
      say({ casualties: "621+ civilians killed<ref>x</ref><br />unknown military deaths" })
        .casualties,
    ).toBe("Casualties, as Wikipedia records them from its sources: 621+ civilians killed.");
    expect(say({ casualties: "120" })).toEqual(NOTHING);
    expect(say({ casualties: "12 killed and wounded" })).toEqual(NOTHING);
  });

  it("says nothing when the deaths can't be read, or would name a person", () => {
    expect(say({ deaths: "Disputed", injuries: "12" })).toEqual(NOTHING);
    expect(say({ deaths: "12<br />14", injuries: "3" })).toEqual(NOTHING);
    expect(say({ deaths: "1 (Name)" })).toEqual(NOTHING);
    expect(say({ deaths: "1 Given Name" })).toEqual(NOTHING);
    expect(say({ deaths: "3 missing" })).toEqual(NOTHING);
  });
});

describe("losses by side", () => {
  const LEAGUE = `{{tree list}}
* {{flagicon image|League.svg}} [[Awami League]]
** {{flagicon image|Chhatra.svg}} [[Bangladesh Chhatra League|Chhatra League]]
{{Tree list/end}}`;

  it("says nothing of Bangladesh's losses, which contradict the same infobox's total (revision 1391871048)", () => {
    expect(
      say({
        side1: `{{Tree list}}
* [[Government of Bangladesh]]
** {{flagicon image|Police.svg}} [[Bangladesh Police]]
*** [[Special Response Battalion]]
* {{flagicon image|BNP.svg}} [[Bangladesh Nationalist Party]]
** [[Jubo Dal]]
{{Tree list/end}}`,
        side2: LEAGUE,
        side3: `{{tree list}}
* [[11 Party Alliance]]
** [[National Citizen Party]]
* {{flagicon image|AB.png}} [[Amar Bangladesh Party]]
{{Tree list/end}}`,
        casualties1: "At least 9 killed\n* {{flagicon image|BNP.svg}} 2 killed\n1 injured",
        casualties2:
          "At least 6 killed\n* {{flagicon image|League.svg}} 4\n* {{flagicon image|Jubo.svg}} 1\n4 injured\n<br />11,772 arrested<ref>x</ref>",
        casualties3: "N/A",
        injuries: "101 people",
      }),
    ).toEqual({
      sides:
        "The article lists three sides: Government of Bangladesh and Bangladesh Nationalist Party; Awami League; 11 Party Alliance and Amar Bangladesh Party.",
      casualties: undefined,
    });
  });

  it("doesn't tell a side that lumps several groups together (Bangladesh, revisions 1390841662, 1392469188)", () => {
    expect(
      say({
        side1:
          "{{Tree list}}\n* [[Government of Bangladesh]]\n{{Tree list/end}}\n<hr>\n'''[[Parliamentary opposition|Opposition]]'''\n* [[11 Party Alliance]]",
        side2: LEAGUE,
        casualties1: "At least 9 killed\n* 2 Jubo Dal killed\n6 injured",
        casualties2: "At least 4 killed\n4 injured",
        casualties3: "N/A",
        injuries: "144 people",
        fatalities: "2",
      }),
    ).toEqual(NOTHING);
  });

  const ARMY =
    "{{flagicon|Colombia}} [[Military Forces of Colombia|Army and Police]]: <br />4,908 killed since 2004<br />20,001 injured since 2004";
  const AUC =
    "{{flagicon image|AUC.svg}} [[United Self-Defense Forces of Colombia|AUC]]:<br /> 2,200 killed <br /> 35,000 demobilized<br />[[Paramilitarism|BACRIM]]:<br />222 killed<br />18,506 captured <br /> [[Medellín Cartel]]: <br /> 2,100 killed";

  it("says nothing of Colombia: two more cells hold losses it can't tell (revision 1391514290)", () => {
    expect(
      say({
        combatant1:
          "* {{flagicon|Colombia}} '''[[Colombia]]'''\n* '''Supported by:'''\n* {{flag|Peru}}",
        combatant2:
          "{{ubl|'''[[Drug cartel|Colombian cartels]] and paramilitaries:'''}}\n* [[La Oficina]] (1993–)",
        combatant3:
          "* '''[[Guerrilla movements|Colombian rebel guerrilla groups]]:'''\n* [[FARC dissidents]] (2016–)",
        casualties1: ARMY,
        casualties2: AUC,
        casualties3:
          "[[FARC]],<br />[[ELN]] and other '''irregular military groups:''' <br /> 11,484 killed since 2004 <br /> 26,648 demobilized since 2002",
        casualties4: "Civilians killed: 177,307<br />People abducted: 27,023",
      }),
    ).toEqual(NOTHING);
  });

  it("names losses by the cells' own headings", () => {
    // The first two Colombian cells alone.
    expect(say({ casualties1: ARMY, casualties2: AUC }).casualties).toBe(
      "Losses, as Wikipedia records them from its sources: for Army and Police, 4,908 killed since 2004 and 20,001 injured since 2004; for AUC, 2,200 killed; for BACRIM, 222 killed; for Medellín Cartel, 2,100 killed.",
    );
    expect(say({ casualties1: ARMY, casualties2: "Total:<br />5 killed" })).toEqual(NOTHING);
  });

  it("says nothing of Lebanon rather than one side's losses, and calls no peacekeeper a side (revision 1392565513)", () => {
    const israel =
      "{{flagicon|Israel|tsahal}} 41 soldiers and 1 demolition worker killed{{efn|Forty-one on-duty soldiers.<ref>x</ref>}}<br/>{{flagicon|Israel|tsahal}} 1,468 soldiers wounded";
    expect(
      say({
        combatant1:
          "{{tree list}}\n* {{flag|Hezbollah}}\n* [[Amal Movement]]{{efn|Active.<ref>x</ref>}}\n* [[SSNP-L]] volunteers<hr/>\n* '''Attacked by Israel:'''\n* {{flag|Hamas}}\n{{tree list/end}}",
        combatant2: "{{flag|Israel}}",
        combatant3:
          "{{flag|Lebanon}}<br/>{{flagicon|United Nations}} [[UNIFIL]]<hr/>'''Attacked by Hezbollah and Israel:'''<br/>{{flag|Syria}}",
        casualties1:
          "{{UBL|style=nowrap|{{flagicon|Hezbollah}} 1,000+ fighters killed (per independent estimates)\n| {{flagicon|Hezbollah}} 2,500 fighters killed and 10,000 injured (per Israel)\n}}",
        casualties2: israel,
        casualties3: "{{flagicon|Lebanon|army}} 27+ soldiers killed, and 6 injured",
        casualties4: "4,390 killed, 12,429 injured, and 1.2 million+ displaced in Lebanon",
      }),
    ).toEqual(NOTHING);
    expect(
      say({ combatant1: "{{flag|Israel}}", combatant2: "{{flag|Lebanon}}<br/>[[UNIFIL]]" }),
    ).toEqual(NOTHING);
  });

  // Made-up sides: no recorded article above has two readable cells.
  const war = {
    combatant1: "{{flag|Northland}}",
    combatant2: "{{flag|Southland}}<br>{{flag|Eastland}} (from 2026)",
    casualties1: "12 soldiers killed<br>30 wounded",
    casualties2: "{{flagicon|Southland}} At least 5 killed, 9 wounded",
  };
  it("says whose losses they are when every side reads cleanly", () => {
    expect(say(war)).toEqual({
      sides: "The article lists two sides: Northland; Southland and Eastland (from 2026).",
      casualties:
        "Losses, as Wikipedia records them from its sources: for Northland, 12 soldiers killed and 30 wounded; for Southland and Eastland (from 2026), at least 5 killed and 9 wounded.",
    });
  });

  it("tells every side's losses or none", () => {
    for (const casualties2 of ["", "Unknown", "9", "5 killed<br>7 killed", "{{mystery|5 killed}}"])
      expect(say({ ...war, casualties2 }).casualties).toBeUndefined();
    expect(say({ ...war, casualties3: "40 civilians killed" }).casualties).toBeUndefined();
  });
});

describe("sides", () => {
  it("keeps the names flags stand for (Houthi–Saudi conflict, revision 1391581799)", () => {
    expect(
      say({
        combatant1:
          "{{flag|Saudi Arabia}}<br>{{flag|Syria}} (from 2026)<ref>x</ref><br>{{flag|Greece}} (from 2021)",
        combatant2:
          "{{tree list}}\n* {{flag|Houthis}}\n** [[Supreme Political Council]] (SPC)\n{{tree list end}}",
      }).sides,
    ).toBe(
      "The article lists two sides: Saudi Arabia, Syria (from 2026) and Greece (from 2021); Houthis.",
    );
  });

  it("doesn't tell a list with headings or templates it can't read", () => {
    const b = "{{flag|Israel}}";
    for (const a of [
      "'''As of April 2026:'''<br />[[Government of National Unity]]",
      "* {{flag|Russia}}\n* '''Supplied by''':\n* For details, see [[suppliers]]",
      "{{flag|Hamas}}<br>{{collapsible list|title=Allies:|{{flag|PIJ}}}}",
    ])
      expect(say({ combatant1: a, combatant2: b })).toEqual(NOTHING);
  });

  it("reads a cell whole or not at all", () => {
    expect(cellLines("{{flag|Ba'athist Iraq|name = Iraq|1991}}")).toEqual(["Iraq"]);
    expect(cellLines("{{unknown|x}}<br>Two")).toBeUndefined();
    expect(cellLines("<!-- none -->")).toEqual([]);
  });
});
