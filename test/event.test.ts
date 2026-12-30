import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  deathToll,
  lexicon,
  type Report,
  reader,
  sameEvent,
  tellEvent,
  unexplained,
} from "../scripts/lenses/event";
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
  tellEvent({ title, attacks, reports, read });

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
    expect(t?.rest.map((c) => c.text)).toEqual(["Egypt and Turkey join Greece ferry search."]);
  });

  it("ends when such a report is too long to be a caption, and does not count it as told", () => {
    const long = `${hidden} ${"on Monday and on Tuesday and ".repeat(9)}`;
    const t = tell("Ferry sinks off Greece", [
      ferry,
      report(long, "2026-12-28T03:00:00Z", "dw"),
      report("Coast guard finds ferry survivors on Greece shore", "2026-12-28T02:00:00Z"),
    ]);
    expect(t?.rest.map((c) => c.text)).toEqual([
      "Coast guard finds ferry survivors on Greece shore.",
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

describe("saying a thing once (headlines of 29 December 2026)", () => {
  it("drops a second report of the same storm and the same dead", () => {
    const t = tell("At least three killed as powerful storm batters US east coast", [
      report(
        "At least three killed as powerful storm batters US east coast",
        "2026-12-28T03:00:00Z",
      ),
      report(
        "Storm kills at least three on US East Coast, strands drivers in heavy snow",
        "2026-12-28T04:00:00Z",
        "aljazeera",
      ),
    ]);
    expect(t?.rest).toEqual([]);
  });

  it("drops the leaders' condemnation told again around a quote", () => {
    const t = tell("World leaders condemn US strike on Cuba", [
      report("World leaders condemn US strike on Cuba", "2026-12-28T08:00:00Z", "dw"),
      report(
        "US ‘may go all the way’, says Trump as world leaders condemn strikes on Cuba",
        "2026-12-28T20:00:00Z",
        "guardian",
      ),
    ]);
    expect(t?.rest).toEqual([]);
  });

  it.each([
    [
      "Britain cannot support US strike on Cuba, Foreign Secretary says",
      "UK ‘can’t support’ US attack on Cuba as Trump threatens further strikes",
    ],
    [
      "Chad says 56 soldiers killed in Boko Haram attack",
      "Boko Haram kills 56 Chad soldiers near Niger border, army says",
    ],
  ])("drops the same news from a second outlet: %s", (a, b) => {
    const t = tell(a, [
      report(a, "2026-12-28T09:00:00Z", "aljazeera"),
      report(b, "2026-12-28T15:00:00Z"),
    ]);
    expect(t?.rest).toEqual([]);
  });

  it("keeps a report that adds more than it repeats", () => {
    const t = tell("Putin admits Russian missile crossed into Finland", [
      report("Putin admits Russian missile crossed into Finland", "2026-12-28T08:00:00Z", "sky"),
      report(
        "Putin blames 'malfunction', accepts 'responsibility' for Russian missile incursion into Finland",
        "2026-12-28T09:00:00Z",
        "france24",
      ),
    ]);
    expect(t?.rest).toHaveLength(1);
  });
});

describe("a name a stranger can't place", () => {
  const hour = [
    [
      "premiumtimes",
      "Owerri Plane Crash: Ukrainian pilot, three female crew members killed – Keyamo",
    ],
    ["bbc", "Rescuers search the crash site as families mourn victims"],
    ["dw", "Allies meet Trump in Florida"],
    ["sky", "Judge rebukes Trump over tariffs"],
    ["guardian", "Why allies fear Trump"],
  ].map(([outlet = "", title = ""]) => ({ outlet, title }));
  const lex = lexicon(hour, [], ["Bethlehem"]);
  const name = (h: string, explained = "") => unexplained(h, lex, read, explained);

  it.each([
    ["Nigeria: Atiku Mourns Imo Plane Crash Victims, Prays for Survivor", "Atiku"],
    ["Nigeria: 2027 - Atiku, ADC Dismiss Claims of Phone Ban At Polling Units", "Atiku"],
    ["Keyamo releases names of four victims, identifies sole survivor", "Keyamo"],
    ["Finland downed suspected Russian cruise missile, Stubb says", "Stubb"],
    ["Manchester United need 'warriors' in January transfer window: Pochettino", "Pochettino"],
  ])("%s", (headline, who) => expect(name(headline)).toBe(who));

  it.each([
    "Trump says US military launched strike on Cuba",
    "Finland's president Stubb says missile was Russian",
    "Cars torched as unrest grows in border town",
    "Bethlehem celebrates Christmas with hope of better future",
    "Escalating Violence Forces Thousands to Flee in Sudan",
    "NEMA confirms recovery of four bodies near airport",
  ])("passes: %s", (headline) => expect(name(headline)).toBeUndefined());

  it("passes a name the story itself introduces", () => {
    expect(name("Keyamo releases names of four victims", "Festus Keyamo")).toBeUndefined();
  });

  it("is never told: the headline is not used", () => {
    const t = tellEvent({
      title: "Four dead as aircraft crashes near Owerri",
      attacks: false,
      read,
      unclear: (h) => !!name(h),
      reports: [
        report("Four dead as aircraft crashes near Owerri", "2026-12-28T05:00:00Z"),
        report(
          "Nigeria: Atiku Mourns Owerri Plane Crash Victims, Prays for Survivor",
          "2026-12-28T06:00:00Z",
        ),
      ],
    });
    expect(t?.rest).toEqual([]);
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
    expect(t?.opening.text).toMatch(/kill 4 and cut power/);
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
    expect(t?.opening.text).toBe("Peru bus crash death toll rises to 9 in Lima.");
    expect(t?.title).toMatch(/rises to 9/);
    expect(t?.rest.map((c) => c.text)).toEqual(["Driver in Peru had worked 20 hours."]);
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

describe("a second outlet is a second source (headlines of 30 December 2026)", () => {
  const cites = (c?: { cites: string[] }) => c?.cites.map((x) => x.split(":")[1]);

  it("stands beside the first one when it says the same", () => {
    const t = tell("Putin admits Russian missile crossed into Finland", [
      report("Putin admits Russian missile crossed into Finland", "2026-12-28T18:39:00Z", "sky"),
      report(
        "Putin admits Russian cruise missile entered Finnish airspace",
        "2026-12-28T20:03:00Z",
        "bbc",
      ),
      report(
        "Putin admits Russian missile crossed into Finland in an 'unintentional' incident",
        "2026-12-29T06:29:00Z",
        "npr",
      ),
    ]);
    expect(t?.rest).toEqual([]);
    expect(cites(t?.opening)?.sort()).toEqual(["bbc", "npr", "sky"]);
  });

  it("reads 'eleven' and '11' as one number", () => {
    const t = tell("Mongolia names 11-year-old boy as its highest Buddhist leader", [
      report(
        "Mongolia names 11-year-old boy as its highest Buddhist leader",
        "2026-12-30T09:00:00Z",
        "aljazeera",
      ),
      report(
        "Eleven-year-old becomes Mongolia's top Buddhist leader",
        "2026-12-30T02:07:00Z",
        "bbc",
      ),
    ]);
    expect(t?.rest).toEqual([]);
    expect(cites(t?.opening)).toEqual(["aljazeera", "bbc"]);
  });

  it.each([
    // Another number, another speaker, the opposite.
    ["Russian strikes kill at least 12 in Ukraine", "Russian strikes kill at least 4 in Ukraine"],
    [
      "Cuba warns UN Security Council that US strikes threaten regional security",
      "China, Russia slam US attack on Cuba at UN Security Council",
    ],
    [
      "Peru court lets ex-leader Castillo leave Lima prison",
      "Peru court does not let ex-leader Castillo leave Lima prison",
    ],
  ])("is never named for what it doesn't say: %s", (a, b) => {
    const t = tell(a, [
      report(a, "2026-12-28T10:00:00Z", "bbc"),
      report(b, "2026-12-28T09:00:00Z", "dw"),
    ]);
    const own = [t?.opening, ...(t?.rest ?? [])].find((c) => cites(c)?.includes("bbc"));
    expect(cites(own)).toEqual(["bbc"]);
  });

  it.each([
    [
      "Philomena Lee, whose search for her son inspired Oscar-nominated film, dies aged 93",
      "Adoption rights campaigner Philomena Lee dies",
    ],
    [
      "Dune to show in China after premiere cancelled over Dalai Lama row",
      "Dune: Part Three gets China release despite row over Dalai Lama remarks",
    ],
    [
      "South Korea set to end year with no foreign adoptions, for first time in 70 years",
      "For first time in decades, South Korea's foreign adoptions are at zero",
    ],
  ])("is no second caption: %s", (a, b) => {
    const t = tell(a, [
      report(a, "2026-12-30T10:00:00Z", "guardian"),
      report(b, "2026-12-30T09:00:00Z", "bbc"),
    ]);
    expect(t?.rest).toEqual([]);
  });
});

describe("when the last survivor dies", () => {
  it("opens on that, and tells no count or rescue from before", () => {
    const t = tell("Only survivor of Imo aircraft crash is dead – Minister", [
      report("Four dead, one injured as aircraft crashes in Imo", "2026-12-29T04:44:00Z"),
      report(
        "NEMA confirms recovery of four bodies, rescue of survivor in Imo aircraft crash",
        "2026-12-29T11:44:00Z",
        "dw",
      ),
      report(
        "Only survivor of Imo aircraft crash is dead – Minister",
        "2026-12-30T08:49:00Z",
        "premiumtimes",
      ),
    ]);
    expect(t?.opening.text).toBe(
      "Only survivor of Imo aircraft crash is dead, according to the minister.",
    );
    expect(t?.rest).toEqual([]);
    expect(t?.counted && t.noneLeft).toBe(true);
  });
});
