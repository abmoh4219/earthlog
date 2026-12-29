import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { reader, tellEvent } from "../scripts/lenses/event";
import { type StoryInput, storyErrors, tellStory, trimmed } from "../scripts/news/story";
import { Country } from "../src/scene/schema";

const json = (p: string): unknown => JSON.parse(readFileSync(join(__dirname, "..", p), "utf8"));
const read = reader(z.array(Country).parse(json("public/geo/countries.json")));
const Story = z.object({
  article: z.string(),
  revid: z.number(),
  headlines: z.array(z.string()),
  items: z.array(z.object({ id: z.string(), text: z.string() })),
  sentences: z.array(z.object({ section: z.string(), text: z.string(), index: z.number() })),
});
/** Recorded on 29 December 2026: Wikipedia's sentences and the outlets' headlines. */
const recorded = z
  .object({ cuba: Story, hasina: Story, owerri: Story })
  .parse(json("test/fixtures/stories-2026-12-29.json"));

const tell = (s: z.infer<typeof Story>, more: Partial<StoryInput> = {}) =>
  tellStory({
    ...s,
    own: true,
    date: "2026-12-29",
    read,
    reports: [...s.headlines, ...s.items.map((i) => i.text)].join(" . "),
    ...more,
  });
const belongs = (s: z.infer<typeof Story>) =>
  new Set([
    ...s.items.map((i) => i.id),
    ...s.sentences.map((x) => `wiki:rev:${s.revid}:${x.index}`),
  ]);
const jobs = (cs: { job: string }[]) => [...new Set(cs.map((c) => c.job))];
const text = (cs: { text: string }[]) => cs.map((c) => c.text).join("\n");

describe("three recorded events told as stories", () => {
  const cuba = tell(recorded.cuba, { countries: ["Cuba"] });
  const hasina = tell(recorded.hasina, { own: false });
  const item = recorded.owerri.items[0] ?? { id: "", text: "" };
  const owerri = tell(recorded.owerri, { opening: { text: item.text, cite: item.id } });

  it("the strikes on Cuba: what, both sides, why, the answer, what comes next", () => {
    expect(jobs(cuba)).toEqual(["happened", "who", "how", "changed", "next"]);
    expect(cuba[0]?.text).toMatch(/launched airstrikes on Havana Harbor/);
    // The claim first, then the side that denies it.
    const who = cuba.filter((c) => c.job === "who").map((c) => c.text);
    expect(who[0]).toMatch(/Hegseth/);
    expect(who[1]).toMatch(/^Cuba said the claims by Trump are fabricated/);
    expect(cuba.at(-1)?.text).toMatch(/until January 4/);
  });

  it("Sheikh Hasina: the event of 28 December, not an election of another 29 December", () => {
    expect(jobs(hasina)).toEqual(["happened", "who", "how", "changed"]);
    expect(text(hasina)).not.toMatch(/Khaleda Zia|Jatiya/);
    expect(text(hasina)).toMatch(/resigned on 5 August 2024[\s\S]*death sentence/);
  });

  it("the Owerri crash: one count of the dead, no names, and it ends on the coming report", () => {
    expect(jobs(owerri)).toEqual(["happened", "who", "how", "changed", "next"]);
    expect(owerri.filter((c) => /\b(?:killed|dead)\b/.test(c.text))).toHaveLength(1);
    expect(owerri.at(-1)?.text).toMatch(/preliminary report within a month/);
    // "The agency" is named right before.
    expect(owerri.at(-2)?.text).toMatch(/Safety Investigation Bureau/);
  });

  it("passes the check, and says only what its source says", () => {
    for (const [s, cs] of [
      [recorded.cuba, cuba],
      [recorded.hasina, hasina],
      [recorded.owerri, owerri],
    ] as const) {
      expect(storyErrors(cs, belongs(s))).toEqual([]);
      expect(cs.length).toBeGreaterThanOrEqual(5);
      expect(cs.length).toBeLessThanOrEqual(8);
      const all = [...s.sentences, ...s.items].map((x) => x.text).join(" ");
      // Only trimmed: every caption's words follow each other in the source.
      for (const c of cs) {
        const start = c.text.replace(/\.$/, "").slice(-40);
        expect(all.replace(/[\u2060]/g, "").replace(/, however,/g, "")).toContain(start);
      }
    }
  });
});

describe("an article that wanders", () => {
  it("leaves out facts about the place, other counts of the dead and rules of law", () => {
    const lines: [string, string][] = [
      ["", "On 28 December 2026, a crowd crush occurred at a food handout in Bauchi, Nigeria."],
      ["", "The crush followed a week of rising rice prices and long queues in the city."],
      ["Background", "Bauchi is a predominantly Muslim state in north-eastern Nigeria."],
      ["Background", "Freedom House rated Nigeria partly free in 2026, with a score of 44."],
      ["Aftermath", "The state police command later confirmed 21 deaths after checking hospitals."],
      [
        "Aftermath",
        "In response to the crush, the state banned food handouts without a police permit.",
      ],
      [
        "Aftermath",
        "If a permit is refused, an appeal must be made within two days of the ruling.",
      ],
    ];
    const cs = tellStory({
      article: "2026 Bauchi crowd crush",
      revid: 1,
      own: true,
      date: "2026-12-29",
      read,
      reports: "At least 20 killed in crowd crush at food handout in Bauchi, Nigeria",
      opening: { text: "At least 20 killed in crowd crush in Bauchi (DW, 19:00 UTC).", cite: "a" },
      sentences: lines.map(([section, line], index) => ({ section, text: line, index })),
    });
    expect(text(cs)).not.toMatch(/Muslim|Freedom House|21 deaths|appeal/);
    expect(text(cs)).toMatch(/rising rice prices[\s\S]*banned food handouts/);
  });
});

describe("the check refuses", () => {
  const ok = { job: "happened" as const, text: "A bridge fell in Oslo.", cite: "a", index: 0 };
  const evidence = new Set(["a", "b"]);
  it.each([
    ["evidence of another event", [{ ...ok, cite: "x" }], /not about this event/],
    ["a caption without a job", [ok, { ...ok, text: "B.", job: "mood" as never }], /has no job/],
    [
      "jobs out of order",
      [ok, { ...ok, job: "next" as const, text: "B." }, { ...ok, job: "who" as const, text: "C." }],
      /comes after next/,
    ],
    ["a film that opens on the background", [{ ...ok, job: "how" as const }], /what happened/],
    ["the same caption twice", [ok, ok], /repeats/],
    ["a caption cut short", [{ ...ok, text: "A bridge fell…" }], /cut or too long/],
    [
      "a sentence whose start is missing",
      [ok, { ...ok, text: "The attempt failed.", index: 5 }],
      /leans on/,
    ],
  ])("%s", (_, captions, error) => {
    expect(storyErrors(captions, evidence).join("; ")).toMatch(error);
  });
});

describe("trimming a sentence", () => {
  const long = "The ministry in the capital announced on Tuesday the start of work on a new bridge";
  it("drops a closing side clause only when the sentence is too long", () => {
    expect(trimmed(`${long}, which spans the river.`)).toBe(`${long}, which spans the river.`);
    expect(trimmed(`${long}, which spans the river.`, 100)).toBe(`${long}.`);
  });
  it("never drops a denial, a doubt or who said it", () => {
    for (const end of [
      "which the mayor denied",
      "which has not been confirmed",
      "while police said it was unsafe",
    ])
      expect(trimmed(`${long}, ${end}.`, 100)).toBeUndefined();
  });
});

describe("what gets no film", () => {
  it("a look back at the year", () => {
    const title = "Choking fires, deadly heat and devastating floods: 2026 in extreme weather";
    const reports = [{ outlet: "guardian", title, t: "2026-12-28T08:00:00Z", evidence: "a" }];
    expect(tellEvent({ title, date: "2026-12-28", attacks: false, reports, read })).toBeUndefined();
  });
});
