import { describe, expect, it, vi } from "vitest";
import type { PlaceLook } from "../src/world/place.ts";
import { createPlaceBuilder, type Helper } from "../src/world/place-builder.ts";
import { createDesk, type PlaceDesk, type PlaceParts } from "../src/world/place-desk.ts";
import type { Answer, Question } from "../src/world/place-worker.ts";

const look = { land: "#000" } as unknown as PlaceLook;
const order = (url: string) => ({ url, look, typicalHeight: 10 });
const parts = (lat: number): PlaceParts => ({
  lat,
  lon: 0,
  ground: { S: 1, G: 2, h: new Float32Array(4) },
  colours: { size: 0, pixels: new Uint8ClampedArray(0) },
  marks: { size: 0, pixels: new Uint8ClampedArray(0) },
  blocks: [],
});

/** A worker that answers when the test says so. */
class FakeWorker implements Helper {
  asked: Question[] = [];
  stopped = false;
  onmessage: Helper["onmessage"] = null;
  onerror: Helper["onerror"] = null;
  postMessage(question: Question) {
    this.asked.push(question);
  }
  terminate() {
    this.stopped = true;
  }
  answer(data: Answer) {
    this.onmessage?.call(this as unknown as Worker, new MessageEvent("message", { data }));
  }
  fail() {
    this.onerror?.call(this as unknown as Worker, new Event("error") as ErrorEvent);
  }
}

const setUp = () => {
  const worker = new FakeWorker();
  const desk: PlaceDesk = {
    load: vi.fn(async () => ({ buildings: 1, estimatedHeights: 1 })),
    build: vi.fn(async () => parts(99)),
    forget: vi.fn(),
  };
  return {
    worker,
    desk,
    builder: createPlaceBuilder(
      () => worker,
      async () => desk,
    ),
  };
};

describe("building places in a worker", () => {
  it("gives each question its own answer", async () => {
    const { worker, builder } = setUp();
    const [load, build] = [builder.load("a"), builder.build(order("a"))];
    worker.answer({ id: 2, parts: parts(5) });
    worker.answer({ id: 1, info: { buildings: 7, estimatedHeights: 3 } });
    expect((await build).lat).toBe(5);
    expect(await load).toEqual({ buildings: 7, estimatedHeights: 3 });
  });

  it("lets a newer build overtake an older one, but not a load", async () => {
    const { worker, builder } = setUp();
    const load = builder.load("b");
    const old = builder.build(order("a"));
    const late = expect(old).rejects.toMatchObject({ name: "AbortError" });
    const next = builder.build(order("b"));
    await late;
    // The answer to the old question still comes, and is nobody's.
    worker.answer({ id: 2, parts: parts(1) });
    worker.answer({ id: 3, parts: parts(2) });
    worker.answer({ id: 1, info: { buildings: 0, estimatedHeights: 0 } });
    expect((await next).lat).toBe(2);
    await expect(load).resolves.toBeDefined();
  });

  it("passes on what is wrong with a place, and keeps the worker", async () => {
    const { worker, builder, desk } = setUp();
    const load = builder.load("none");
    worker.answer({ id: 1, error: "404 for none", broken: false });
    await expect(load).rejects.toThrow("404 for none");
    expect(worker.stopped).toBe(false);
    expect(desk.load).not.toHaveBeenCalled();
  });

  it.each<[string, (w: FakeWorker) => void]>([
    ["its file can't be loaded", (w) => w.fail()],
    ["it can't paint", (w) => w.answer({ id: 1, error: "no 2D canvas", broken: true })],
  ])("builds on the page when %s", async (_, fail) => {
    const quiet = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { worker, builder } = setUp();
    const build = builder.build(order("a"));
    fail(worker);
    expect((await build).lat).toBe(99);
    expect((await builder.build(order("b"))).lat).toBe(99);
    expect(worker.stopped).toBe(true);
    expect(quiet).toHaveBeenCalledTimes(1);
    quiet.mockRestore();
  });

  it("builds on the page when no worker can be made at all", async () => {
    const quiet = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { desk } = setUp();
    const builder = createPlaceBuilder(
      () => {
        throw new Error("no workers");
      },
      async () => desk,
    );
    expect((await builder.build(order("a"))).lat).toBe(99);
    quiet.mockRestore();
  });

  it("ends everything on dispose", async () => {
    const { worker, builder } = setUp();
    const both = Promise.allSettled([builder.load("a"), builder.build(order("a"))]);
    builder.dispose();
    for (const one of await both)
      expect(one).toMatchObject({ status: "rejected", reason: { name: "AbortError" } });
    expect(worker.stopped).toBe(true);
  });
});

describe("loading a place", () => {
  const good = {
    id: "a",
    lat: 0,
    lon: 0,
    S: 1000,
    mapDate: "2026-12-30",
    buildings: [[0, 0, [[[0, 0, 20, 0, 20, 20]]]]],
    estimatedHeights: 1,
    water: [],
    green: [],
    wood: [],
    sand: [],
    roads: [],
    rails: [],
    runways: [],
    G: 2,
    h: [0, 0, 0, 0],
    filledGround: 0,
  };

  it("fetches once, and again after it was forgotten", async () => {
    const get = vi.fn(async () => Response.json(good));
    const desk = createDesk(get);
    const [first] = await Promise.all([desk.load("a"), desk.load("a")]);
    expect(first).toEqual({ buildings: 1, estimatedHeights: 1 });
    expect(get).toHaveBeenCalledTimes(1);
    desk.forget("a");
    await desk.load("a");
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("refuses a bad file, and tries again the next time", async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(Response.json({ ...good, estimatedHeights: 0 }))
      .mockResolvedValueOnce(Response.json(good));
    const desk = createDesk(get);
    await expect(desk.load("a")).rejects.toThrow("404 for a");
    await expect(desk.load("a")).rejects.toThrow();
    await expect(desk.load("a")).resolves.toBeDefined();
  });
});
