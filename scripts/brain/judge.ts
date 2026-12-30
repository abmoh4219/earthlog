// The judge, report only (ADR-0034): reads every caption of the Now films against the words it
// cites and writes judge.json beside them, for a person to read. It changes no film, and nothing
// waits for it: a missing model, an error or a slow machine leaves the news as it was.
//
//   node scripts/brain/judge.ts public/now     reads films/, writes judge.json there
import { createHash } from "node:crypto";
import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { JUDGE } from "./models.ts";

/** How sure the model is, from 0 to 1, that the words support the caption or contradict it. */
export interface Answer {
  support: number;
  conflict: number;
}
export type Ask = (words: string, caption: string) => Promise<Answer>;

/** All of it: loading the model and reading. */
const LIMIT_MS = 55_000;
export const MAX_BYTES = 200 * 1024;
/** A week of flags is what we want to read; the films themselves stay three days. */
const KEEP_MS = 7 * 86_400_000;

const Item = z.object({
  id: z.string(),
  film: z.string(),
  caption: z.string(),
  cites: z.array(z.string()),
  words: z.array(z.string()),
  /**
   * same: the caption is the cited words. ok: they support it. conflict: they seem to say
   * otherwise. unsure: neither. no-words: its evidence has no exact words to read.
   */
  result: z.enum(["same", "ok", "unsure", "conflict", "no-words"]),
  support: z.number().optional(),
  conflict: z.number().optional(),
  /** Runs that first and last found this caption in a film. */
  first: z.string(),
  last: z.string(),
});
export type Item = z.infer<typeof Item>;
type Result = Item["result"];

const Report = z.object({
  version: z.literal(1),
  generatedAt: z.string(),
  model: z.string(),
  /** False when time ran out before every caption of this run was read. */
  complete: z.boolean(),
  tookMs: z.number(),
  /** Of the films there now: each distinct caption once, and those still to read. */
  now: z.object({
    films: z.number(),
    unreadableFilms: z.number(),
    captions: z.number(),
    unread: z.number(),
    results: z.record(z.string(), z.number()),
  }),
  /** Older captions left out to keep the file small. */
  dropped: z.number(),
  items: z.array(Item),
});
export type Report = z.infer<typeof Report>;

const Scene = z.object({
  beats: z.array(z.object({ text: z.string(), cites: z.array(z.string()) })),
});
const Evidence = z.array(z.object({ id: z.string(), quote: z.string().optional() }));
const Index = z.object({ films: z.array(z.object({ id: z.string(), current: z.boolean() })) });

export type Caption = Pick<Item, "id" | "film" | "caption" | "cites" | "words">;

const json = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

/** Every caption with the exact words it cites, this run's films first. */
export async function readCaptions(
  films: string,
): Promise<{ captions: Caption[]; films: number; unreadable: number }> {
  const index = await json(join(films, "index.json"))
    .then((x) => Index.parse(x).films)
    .catch(() => []);
  const current = new Set(index.filter((f) => f.current).map((f) => f.id));
  const dirs = (await readdir(films, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => Number(current.has(b)) - Number(current.has(a)) || a.localeCompare(b));
  const found = new Map<string, Caption>();
  let unreadable = 0;
  for (const film of dirs) {
    try {
      const { beats } = Scene.parse(await json(join(films, film, "scene.json")));
      const quotes = new Map(
        Evidence.parse(await json(join(films, film, "evidence.json"))).map((e) => [e.id, e.quote]),
      );
      for (const { text, cites } of beats) {
        const words = [...new Set(cites.flatMap((c) => quotes.get(c) ?? []))];
        const id = createHash("sha256")
          .update(JSON.stringify([text, words]))
          .digest("hex")
          .slice(0, 12);
        if (!found.has(id)) found.set(id, { id, film, caption: text, cites, words });
      }
    } catch {
      unreadable++;
    }
  }
  return { captions: [...found.values()], films: dirs.length, unreadable };
}

/**
 * What the caption says without what we add around it: the outlet's name before or after
 * ("AllAfrica: “…”", "… (Al Jazeera, 29 December)."). The words it cites never contain that, so
 * the model would flag every one.
 */
export function said(caption: string): string {
  const quoted = /^(?:[^:“”]{2,40}: )?“([^“”]+)”\.?$/.exec(caption)?.[1];
  return (quoted ?? caption.replace(/ \([^()]+\)\.$/, ".")).trim();
}

const plain = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const round = (n: number): number => Math.round(n * 100) / 100;

/** All the cited words together, then each source alone: one that says it all is enough. */
export async function judge(
  c: Pick<Caption, "caption" | "words">,
  ask: Ask,
): Promise<Pick<Item, "result" | "support" | "conflict">> {
  const text = said(c.caption);
  if (!c.words.length) return { result: "no-words" };
  if (c.words.some((w) => plain(w) === plain(text))) return { result: "same" };
  const all = await ask(c.words.join(" "), text);
  let { support } = all;
  if (support <= 0.5 && c.words.length > 1)
    for (const w of c.words) support = Math.max(support, (await ask(w, text)).support);
  const result: Result = support > 0.5 ? "ok" : all.conflict > 0.5 ? "conflict" : "unsure";
  return { result, support: round(support), conflict: round(all.conflict) };
}

/** One item a line, so a person and `git diff` can read it. */
export function print(r: Report): string {
  const { items, ...head } = r;
  const lines = items.map((i) => JSON.stringify(i)).join(",\n");
  return `${JSON.stringify(head).slice(0, -1)},"items":[\n${lines}\n]}\n`;
}

/** Fits the file: what passed goes first, oldest first, then the oldest flags. */
export function toSize(r: Report, max = MAX_BYTES): Report {
  const passed = (i: Item) => i.result === "ok" || i.result === "same";
  const worth = [...r.items].sort(
    (a, b) =>
      Number(passed(a)) - Number(passed(b)) ||
      b.last.localeCompare(a.last) ||
      a.id.localeCompare(b.id),
  );
  // The head has a few numbers that change length: leave it room.
  let left = max - Buffer.byteLength(print({ ...r, items: [] })) - 32;
  const kept: Item[] = [];
  for (const i of worth) {
    left -= Buffer.byteLength(JSON.stringify(i)) + 2;
    if (left < 0) break;
    kept.push(i);
  }
  return { ...r, items: kept, dropped: r.items.length - kept.length };
}

class OutOfTime extends Error {}

export interface Options {
  /** The folder with films/, where judge.json is read and written. */
  dir: string;
  load: () => Promise<Ask>;
  limitMs?: number;
  now?: Date;
}

/** Never throws for the model's sake: it says what happened and the news goes on. */
export async function runJudge({ dir, load, limitMs = LIMIT_MS, now = new Date() }: Options) {
  const started = performance.now();
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new OutOfTime(`more than ${limitMs / 1000} s`)), limitMs);
  });
  late.catch(() => {});
  const inTime = <T>(p: Promise<T>): Promise<T> => Promise.race([p, late]);
  try {
    const model = `${JUDGE.repo}@${JUDGE.revision}`;
    const at = now.toISOString().replace(/\.\d+Z$/, "Z");
    const path = join(dir, "judge.json");
    // A first run, another model or a broken file: every caption is read again.
    const before = await json(path)
      .then((x) => Report.parse(x))
      .then((r) => (r.model === model ? r.items : []))
      .catch(() => []);
    const known = new Map(before.map((i) => [i.id, i]));
    const { captions, films, unreadable } = await readCaptions(join(dir, "films"));

    const items = new Map(
      before
        .filter((i) => now.getTime() - Date.parse(i.last) < KEEP_MS)
        .map((i) => [i.id, i] as const),
    );
    const results: Record<string, number> = {};
    let ask: Ask | undefined;
    let trouble: unknown;
    const answer: Ask = async (words, caption) => {
      // One failure and the rest would fail too, or it is late: only what needs no model goes on.
      if (trouble) throw trouble;
      ask ??= await inTime(load());
      return inTime(ask(words, caption));
    };
    let unread = 0;
    for (const c of captions) {
      const old = known.get(c.id);
      let verdict: Pick<Item, "result" | "support" | "conflict"> | undefined = old;
      if (!verdict)
        try {
          verdict = await judge(c, answer);
        } catch (err) {
          trouble = err;
        }
      if (!verdict) {
        unread++;
        continue;
      }
      const { result, support, conflict } = verdict;
      results[result] = (results[result] ?? 0) + 1;
      items.set(c.id, {
        ...c,
        result,
        ...(support === undefined ? {} : { support }),
        ...(conflict === undefined ? {} : { conflict }),
        first: old?.first ?? at,
        last: at,
      });
    }
    const report = toSize({
      version: 1,
      generatedAt: at,
      model,
      complete: unread === 0,
      tookMs: Math.round(performance.now() - started),
      now: { films, unreadableFilms: unreadable, captions: captions.length, unread, results },
      dropped: 0,
      items: [...items.values()],
    });
    await writeFile(`${path}.part`, print(report));
    await rename(`${path}.part`, path);
    return { report, trouble };
  } finally {
    clearTimeout(timer);
  }
}

if (import.meta.main) {
  const dir = process.argv[2];
  try {
    if (!dir) throw new Error("which folder? node scripts/brain/judge.ts <folder with films/>");
    const { report, trouble } = await runJudge({
      dir,
      load: async () => (await import("./nli.ts")).loadJudge(),
    });
    const { captions, films, results, unread } = report.now;
    const seconds = (report.tookMs / 1000).toFixed(1);
    console.log(
      `✓ the judge read ${captions - unread} of ${captions} captions in ${films} films in ${seconds} s: ${JSON.stringify(results)}`,
    );
    if (trouble)
      console.log(
        `::warning::the judge stopped early: ${trouble instanceof Error ? trouble.message : trouble}`,
      );
  } catch (err) {
    console.log(`::warning::no judge this run: ${err instanceof Error ? err.message : err}`);
  }
  // A question still running in the model must not keep the job waiting.
  process.exit(0);
}
