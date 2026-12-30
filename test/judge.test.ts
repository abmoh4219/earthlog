import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type Ask,
  judge,
  print,
  type Report,
  runJudge,
  said,
  toSize,
} from "../scripts/brain/judge.ts";
import { fetchModel, type Model, wrongFiles } from "../scripts/brain/models.ts";

// No model and no network here: the model is a function we pass in.
let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "judge-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const film = async (id: string, beats: [caption: string, ...words: string[]][]) => {
  const at = join(dir, "films", id);
  await mkdir(at, { recursive: true });
  const evidence = beats.flatMap(([, ...words], b) =>
    words.map((quote, w) => ({ id: `${id}:${b}:${w}`, quote })),
  );
  const scene = {
    beats: beats.map(([text, ...words], b) => ({
      text,
      cites: words.length ? words.map((_, w) => `${id}:${b}:${w}`) : ["none"],
    })),
  };
  await writeFile(join(at, "scene.json"), JSON.stringify(scene));
  await writeFile(join(at, "evidence.json"), JSON.stringify(evidence));
};
const saved = async (): Promise<Report> =>
  JSON.parse(await readFile(join(dir, "judge.json"), "utf8"));
const says =
  (support: number, conflict: number): Ask =>
  async () => ({ support, conflict });
const never = () => new Promise<never>(() => {});

const BUS = "Four people are killed when a bus collides with a truck in Nadi, Fiji.";

describe("one caption", () => {
  it("is read without the outlet's name around it", () => {
    expect(said("AllAfrica: “Somalia Urges U.S. Not to Proceed”")).toBe(
      "Somalia Urges U.S. Not to Proceed",
    );
    expect(said("Putin admits missile crossed into Finland (Sky News, 28 December).")).toBe(
      "Putin admits missile crossed into Finland.",
    );
    expect(said("Trump says: “no deal” with Cuba.")).toBe("Trump says: “no deal” with Cuba.");
  });

  it("needs no model when it is the cited words, or cites none", async () => {
    const words = ["Putin admits Russian missile crossed into Finland"];
    const caption = "Putin admits Russian missile crossed into Finland.";
    expect(await judge({ caption, words }, never)).toEqual({ result: "same" });
    expect(await judge({ caption, words: [] }, never)).toEqual({ result: "no-words" });
  });

  it("passes when one of its sources says it all", async () => {
    const ask: Ask = async (w) => ({ support: w === BUS ? 0.9 : 0.1, conflict: 0.7 });
    const c = { caption: "A crash killed four in Fiji.", words: ["Rain fell.", BUS] };
    expect(await judge(c, ask)).toEqual({ result: "ok", support: 0.9, conflict: 0.7 });
  });

  it("is a conflict or unsure when its words don't support it", async () => {
    const c = { caption: "A crash killed twelve in Fiji.", words: [BUS] };
    expect((await judge(c, says(0.02, 0.96))).result).toBe("conflict");
    expect((await judge(c, says(0.3, 0.3))).result).toBe("unsure");
  });
});

describe("the report", () => {
  it("has each caption with its cited words and result, and leaves the films alone", async () => {
    await film("a", [["Twelve died in Fiji.", BUS]]);
    const before = await readFile(join(dir, "films", "a", "scene.json"), "utf8");
    await runJudge({ dir, load: async () => says(0.01, 0.98) });
    const r = await saved();
    expect(r.complete).toBe(true);
    expect(r.now).toMatchObject({ films: 1, captions: 1, unread: 0, results: { conflict: 1 } });
    expect(r.items[0]).toMatchObject({
      film: "a",
      caption: "Twelve died in Fiji.",
      words: [BUS],
      result: "conflict",
    });
    expect(await readFile(join(dir, "films", "a", "scene.json"), "utf8")).toBe(before);
  });

  it("reads this run's films first", async () => {
    await film("a", [["Old.", BUS]]);
    await film("b", [["New.", BUS]]);
    await writeFile(
      join(dir, "films", "index.json"),
      JSON.stringify({
        films: [
          { id: "a", current: false },
          { id: "b", current: true },
        ],
      }),
    );
    const read: string[] = [];
    const ask: Ask = async (_, c) => {
      read.push(c);
      return { support: 1, conflict: 0 };
    };
    await runJudge({ dir, load: async () => ask });
    expect(read).toEqual(["New.", "Old."]);
  });

  it("reads a caption once, remembers it a week, then forgets it", async () => {
    await film("a", [["Twelve died in Fiji.", BUS]]);
    const day = (n: number) => new Date(Date.UTC(2026, 11, 30 + n));
    await runJudge({ dir, load: async () => says(0, 1), now: day(0) });
    // Known already: the model isn't even loaded.
    const { trouble } = await runJudge({ dir, load: never, now: day(1) });
    expect(trouble).toBeUndefined();
    expect((await saved()).items[0]).toMatchObject({
      first: "2026-12-30T00:00:00Z",
      last: "2026-12-31T00:00:00Z",
    });
    await rm(join(dir, "films", "a"), { recursive: true });
    await runJudge({ dir, load: never, now: day(6) });
    expect((await saved()).items).toHaveLength(1);
    await runJudge({ dir, load: never, now: day(9) });
    expect((await saved()).items).toHaveLength(0);
  });

  it("skips a film it can't read and says so", async () => {
    await film("a", [["Twelve died in Fiji.", BUS]]);
    await mkdir(join(dir, "films", "broken"));
    await writeFile(join(dir, "films", "broken", "scene.json"), "{");
    await runJudge({ dir, load: async () => says(1, 0) });
    expect((await saved()).now).toMatchObject({ films: 2, unreadableFilms: 1, captions: 1 });
  });

  it("stays under 200 KB, and keeps the flags longest", () => {
    const item = (n: number, result: "ok" | "conflict") => ({
      id: `${result}${n}`,
      film: "a",
      caption: "é".repeat(200),
      cites: ["x"],
      words: ["y".repeat(200)],
      result,
      first: "2026-12-30T00:00:00Z",
      last: "2026-12-30T00:00:00Z",
    });
    const n = [...Array(200).keys()];
    const r = toSize({
      version: 1,
      generatedAt: "2026-12-30T00:00:00Z",
      model: "m",
      complete: true,
      tookMs: 1,
      now: { films: 1, unreadableFilms: 0, captions: 400, unread: 0, results: {} },
      dropped: 0,
      items: [...n.map((i) => item(i, "ok")), ...n.map((i) => item(i, "conflict"))],
    });
    expect(Buffer.byteLength(print(r))).toBeLessThanOrEqual(200 * 1024);
    expect(Buffer.byteLength(print(r))).toBeGreaterThan(190 * 1024);
    expect(r.items.filter((i) => i.result === "conflict")).toHaveLength(200);
    expect(r.dropped).toBe(400 - r.items.length);
    expect(JSON.parse(print(r))).toEqual(r);
  });
});

describe("when the model is no help", () => {
  const two = () =>
    film("a", [
      ["Twelve died in Fiji.", BUS],
      ["A bus and a truck collided.", BUS],
    ]);

  it("goes on when it is missing, with what needs no model", async () => {
    await two();
    await film("b", [[BUS, BUS]]);
    const load = () => Promise.reject(new Error("model files missing"));
    const { report, trouble } = await runJudge({ dir, load });
    expect(trouble).toMatchObject({ message: "model files missing" });
    expect(report.complete).toBe(false);
    expect(report.now).toMatchObject({ captions: 3, unread: 2, results: { same: 1 } });
  });

  it("stops when it is slow, and keeps what it read", async () => {
    await two();
    let n = 0;
    const slow: Ask = () => (n++ ? never() : Promise.resolve({ support: 0, conflict: 1 }));
    const { report, trouble } = await runJudge({ dir, load: async () => slow, limitMs: 60 });
    expect(trouble).toBeInstanceOf(Error);
    expect(report.now).toMatchObject({ unread: 1, results: { conflict: 1 } });
    // What was missed is read next time.
    await runJudge({ dir, load: async () => says(1, 0) });
    expect((await saved()).now).toMatchObject({ unread: 0, results: { conflict: 1, ok: 1 } });
  });

  it("stops when loading hangs or a question fails", async () => {
    await two();
    expect((await runJudge({ dir, load: never, limitMs: 40 })).report.now.unread).toBe(2);
    const fails: Ask = () => Promise.reject(new Error("out of memory"));
    expect((await runJudge({ dir, load: async () => fails })).report.now.unread).toBe(2);
  });
});

describe("the pinned files", () => {
  const good = Buffer.from("model");
  const m: Model = {
    repo: "someone/tiny",
    revision: "abc",
    files: { "onnx/m.onnx": createHash("sha256").update(good).digest("hex") },
  };

  it("are downloaded once, at the exact revision", async () => {
    const urls: string[] = [];
    const get = async (url: string) => {
      urls.push(url);
      return good;
    };
    expect(await fetchModel(m, dir, get)).toBe(1);
    expect(await fetchModel(m, dir, get)).toBe(0);
    expect(urls).toEqual(["https://huggingface.co/someone/tiny/resolve/abc/onnx/m.onnx"]);
    expect(await wrongFiles(m, dir)).toEqual([]);
  });

  it("are refused when they aren't the ones we checked", async () => {
    await expect(fetchModel(m, dir, async () => Buffer.from("other"))).rejects.toThrow(
      /another hash/,
    );
    expect(await wrongFiles(m, dir)).toEqual(["onnx/m.onnx"]);
    await mkdir(join(dir, "tiny", "onnx"), { recursive: true });
    await writeFile(join(dir, "tiny", "onnx", "m.onnx"), "changed on disk");
    expect(await wrongFiles(m, dir)).toEqual(["onnx/m.onnx"]);
  });
});
