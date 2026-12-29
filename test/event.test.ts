import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { deathToll, type Report, reader, sameEvent, tellEvent } from "../scripts/lenses/event";
import { Country } from "../src/scene/schema";

const read = reader(
  z
    .array(Country)
    .parse(
      JSON.parse(readFileSync(join(__dirname, "..", "public", "geo", "countries.json"), "utf8")),
    ),
);
const report = (title: string, t: string, outlet = "bbc"): Report => ({
  outlet,
  title,
  t,
  evidence: `news:${outlet}:${t}`,
});
const tell = (title: string, reports: Report[], attacks = false) =>
  tellEvent({ title, date: "2026-12-28", attacks, reports, read });

describe("the number of dead a headline gives", () => {
  it.each([
    ["Four dead, one injured as aircraft crashes in Imo", 4],
    ["Death Toll in Ebonyi, Cross River, Bauchi Stampedes Hits 52", 52],
    ["At least 20 dead as Nigeria suffers second Christmas crush in two days", 20],
    ["Extreme snowfall kills at least nine in Kashmir region", 9],
    ["Ukrainian pilot among four killed in plane crash near Nigerian airport", 4],
    ["Ukrainian pilot, three female crew members killed – Keyamo", undefined],
    ["Ten injured in crash", undefined],
  ])("%s", (title, n) => expect(deathToll(title)).toBe(n));
});

describe("text from outside", () => {
  // Both came from the same fault: a chosen report stayed in the pool when an invisible
  // character hid its words, so it was chosen again (for ever, when too long for a caption).
  const hidden = "Egypt\u200b and Turkey\u200b join Greece ferry search";
  const ferry = report("Ferry sinks off Greece", "2026-12-28T01:00:00Z");

  it("tells a report once when invisible characters are stuck to its words", () => {
    const t = tell("Ferry sinks off Greece", [ferry, report(hidden, "2026-12-28T02:00:00Z", "dw")]);
    expect(t?.rest.map((c) => c.text)).toEqual(["Egypt and Turkey join Greece ferry search (DW)."]);
  });

  it("ends when such a report is too long to be a caption, and does not count it as told", () => {
    const long = `${hidden} ${"on Monday and on Tuesday and ".repeat(9)}`;
    const t = tell("Ferry sinks off Greece", [
      ferry,
      report(long, "2026-12-28T03:00:00Z", "dw"),
      report("Coast guard finds ferry survivors on Greece shore", "2026-12-28T02:00:00Z"),
    ]);
    expect(t?.rest.map((c) => c.text)).toEqual([
      "Coast guard finds ferry survivors on Greece shore (BBC News).",
    ]);
  });

  it("reads hostile headlines quickly", () => {
    const nasty = [
      "(".repeat(20_000),
      `${"a ".repeat(10_000)}killed`,
      `${"1,".repeat(10_000)} dead`,
      `Ferry${" ".repeat(20_000)}sinks`,
      `Ferry sinks${".".repeat(20_000)}x`,
      `Ferry sinks off Greece ${"- A".repeat(7000)}`,
      `pilot, three ${"é-".repeat(10_000)}`,
    ];
    const from = performance.now();
    for (const n of nasty)
      tell("Ferry sinks off Greece", [ferry, report(n, "2026-12-28T02:00:00Z", "dw")]);
    expect(performance.now() - from).toBeLessThan(1000);
  });
});

describe("what opens a film", () => {
  it("is the event, not what others said of it", () => {
    const t = tell("Trump says US military launched strike on Cuba", [
      report(
        "US launches long-threatened attack on Cuban military targets",
        "2026-12-28T08:00:00Z",
      ),
      report("Iran condemns US 'military aggression' against Cuba", "2026-12-28T12:00:00Z", "dw"),
      report("World leaders condemn US strike on Cuba", "2026-12-28T13:00:00Z", "sky"),
    ]);
    expect(t?.opening.text).toMatch(/^US launches long-threatened attack/);
  });

  it("is the story's own title when only reactions came since", () => {
    const t = tell("Trump threatens US remittance ban to stop alleged Somali 'scammers'", [
      report(
        "Trump threatens US remittance ban to stop alleged Somali 'scammers'",
        "2026-12-26T08:00:00Z",
      ),
      report("IGAD calls for US-Somalia talks over remittances", "2026-12-28T08:00:00Z", "dw"),
    ]);
    expect(t?.opening.text).toMatch(/^Trump threatens/);
    expect(t?.rest[0]?.text).toMatch(/^IGAD calls/);
  });
});

describe("one event", () => {
  it("tells of a march in Havana, not of the strike it protests against", () => {
    const strike = {
      id: "wiki:2026-12-28:1",
      date: "2026-12-28",
      source: "CNN",
      text: "The United States launches an attack on Havana Harbor in Havana, Cuba, triggering international concern.",
    };
    const film = (title: string, name: string) =>
      tellEvent({
        title,
        date: "2026-12-28",
        attacks: false,
        place: { name, country: "CU" },
        read,
        items: [strike],
        reports: [report(title, "2026-12-28T09:00:00Z")],
      })?.opening.text;
    expect(film("Thousands march in Havana to condemn US military strikes", "Havana")).toMatch(
      /^Thousands march/,
    );
  });

  it("leaves out another country's event of the same kind", () => {
    const t = tell("Leading Cuban dissident detained after US strike", [
      report("Leading Cuban dissident detained after US strike", "2026-12-28T09:00:00Z"),
      report(
        "Indian students detained during protest against US strike on Cuba",
        "2026-12-28T07:00:00Z",
        "dw",
      ),
    ]);
    expect(t?.rest).toEqual([]);
  });

  it("does not count naming the place again as a second fact", () => {
    const t = tellEvent({
      title: "Pakistan bans Al Jazeera from operating in country",
      date: "2026-12-28",
      attacks: false,
      place: { name: "Pakistan", country: "PK" },
      read,
      reports: [
        report("Broadcaster Al Jazeera banned from operating in country", "2026-12-28T08:00:00Z"),
        report(
          "Al Jazeera network banned from operating in Pakistan",
          "2026-12-28T07:00:00Z",
          "dw",
        ),
      ],
    });
    expect(t?.rest).toEqual([]);
  });

  it("is not joined to another by its country or by 'strikes' and 'kill'", () => {
    const crash = read("Four dead as aircraft crashes near Owerri airport in Nigeria");
    expect(sameEvent(read("Nigeria's inflation falls to 23%"), crash)).toBe(false);
    expect(sameEvent(read("Gunmen kill at least 21 in Nigeria's northwest"), crash)).toBe(false);
    expect(
      sameEvent(read("Russian strikes kill 12 in Ukraine"), read("US strikes kill 3 in Cuba")),
    ).toBe(false);
  });

  it("keeps the second and the third stampede apart", () => {
    const t = tell("Third stampede in Nigeria kills 12", [
      report("Third stampede in Nigeria kills 12", "2026-12-28T01:00:00Z"),
      report("At least 20 women killed in second Nigeria stampede", "2026-12-27T19:00:00Z", "dw"),
    ]);
    expect(t?.opening.text).toMatch(/kills 12/);
    expect(t?.rest).toEqual([]);
  });

  it("keeps strikes of two days apart", () => {
    const t = tell(
      "Russian strikes on Kyiv kill 1 after ceasefire ends",
      [
        report("Russian strikes on Kyiv kill 1 after ceasefire ends", "2026-12-26T21:00:00Z"),
        report("Russian strikes kill 4 and cut power in Kyiv", "2026-12-28T17:00:00Z", "dw"),
        report("Kyiv hit with missiles after ceasefire ends, mayor says", "2026-12-26T14:00:00Z"),
      ],
      true,
    );
    expect(t?.opening.text).toMatch(/kill 4 .*17:00 UTC/);
    expect(t?.rest).toEqual([]);
  });
});

describe("the telling", () => {
  it("opens on the newest toll, drops the old one and corrects an outdated title", () => {
    const t = tell("Two dead in Lima bus crash in Peru", [
      report("Two dead in Lima bus crash in Peru", "2026-12-28T02:00:00Z"),
      report("Peru bus crash death toll rises to 9 in Lima", "2026-12-28T09:00:00Z", "dw"),
      report("Lima bus crash: driver in Peru had worked 20 hours", "2026-12-28T10:00:00Z"),
    ]);
    expect(t?.opening.text).toBe("Peru bus crash death toll rises to 9 in Lima (DW, 09:00 UTC).");
    expect(t?.title).toMatch(/rises to 9/);
    expect(t?.rest.map((c) => c.text)).toEqual(["Driver in Peru had worked 20 hours (BBC News)."]);
  });

  it("leaves out questions, features and headlines that lean on a dropped label", () => {
    const t = tell("Brazil and Mexico urge US to halt strikes on Cuba", [
      report("Brazil and Mexico urge US to halt strikes on Cuba", "2026-12-28T02:00:00Z"),
      report(
        "Cuba strike: Argentina and Colombia back it, Brazil condemns it",
        "2026-12-28T03:00:00Z",
      ),
      report("Why has the US launched strikes on Cuba?", "2026-12-28T04:00:00Z"),
      report("Five key takeaways from the US strikes on Cuba", "2026-12-28T05:00:00Z"),
    ]);
    expect(t?.rest).toEqual([]);
  });
});
