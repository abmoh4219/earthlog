// Asks a worker to load and build places, and does it on the page if no worker can.
import type { PlaceDesk, PlaceInfo, PlaceParts } from "./place-desk.ts";
import type { Answer, Question } from "./place-worker.ts";

/** What a promise rejects with when something newer has overtaken it. */
export const overtaken = () => new DOMException("No longer wanted.", "AbortError");

/** The parts of a Worker used here. */
export type Helper = Pick<Worker, "postMessage" | "terminate" | "onmessage" | "onerror">;

const startWorker = (): Helper =>
  new Worker(new URL("./place-worker.ts", import.meta.url), { type: "module" });

/** Only fetched when no worker can start. */
const loadDesk = async () => (await import("./place-desk.ts")).createDesk();

type Task = { load: string } | { build: Parameters<PlaceDesk["build"]>[0] };

interface Waiting {
  task: Task;
  resolve: (value: PlaceInfo | PlaceParts) => void;
  reject: (error: unknown) => void;
}

export interface PlaceBuilder extends PlaceDesk {
  dispose(): void;
}

export function createPlaceBuilder(
  start = startWorker,
  makeDesk: () => Promise<PlaceDesk> = loadDesk,
): PlaceBuilder {
  let helper: Helper | undefined;
  /** Set once no worker can do it: everything happens on the page from then on. */
  let here: Promise<PlaceDesk> | undefined;
  let id = 0;
  const waiting = new Map<number, Waiting>();

  const doHere = (desk: Promise<PlaceDesk>, { task, resolve, reject }: Waiting) => {
    desk
      .then(
        (d): Promise<PlaceInfo | PlaceParts> =>
          "load" in task ? d.load(task.load) : d.build(task.build),
      )
      .then(resolve, reject);
  };

  const giveUp = (why: string) => {
    if (here) return;
    console.warn(`Earthlog: places are built on the page, because the worker failed: ${why}`);
    helper?.terminate();
    here = makeDesk();
    for (const w of waiting.values()) doHere(here, w);
    waiting.clear();
  };

  const begin = (): Helper | undefined => {
    try {
      helper = start();
    } catch (error) {
      giveUp(String(error));
      return undefined;
    }
    helper.onmessage = ({ data }: MessageEvent<Answer>) => {
      const w = waiting.get(data.id);
      if (!w) return; // Overtaken.
      if ("error" in data) {
        if (data.broken) return giveUp(data.error);
        w.reject(new Error(data.error));
      } else w.resolve("info" in data ? data.info : data.parts);
      waiting.delete(data.id);
    };
    helper.onerror = (event) => giveUp(typeof event === "string" ? event : "it can't run");
    return helper;
  };

  const ask = (task: Task) =>
    new Promise<PlaceInfo | PlaceParts>((resolve, reject) => {
      const w = { task, resolve, reject };
      const to = here ? undefined : (helper ?? begin());
      if (here) return doHere(here, w);
      const question: Question = { id: ++id, ...task };
      waiting.set(id, w);
      to?.postMessage(question);
    });

  const abort = (which: (task: Task) => boolean) => {
    for (const [key, w] of waiting)
      if (which(w.task)) {
        waiting.delete(key);
        w.reject(overtaken());
      }
  };

  return {
    async load(url) {
      const info = await ask({ load: url });
      if ("buildings" in info) return info;
      throw new Error("the worker answered something else");
    },
    /** A newer build overtakes the one before. */
    async build(order) {
      abort((task) => "build" in task);
      const parts = await ask({ build: order });
      if ("blocks" in parts) return parts;
      throw new Error("the worker answered something else");
    },
    forget(url) {
      here?.then((desk) => desk.forget(url)).catch(() => {}); // `load` reports it.
      const question: Question = { id: 0, forget: url };
      if (!here) helper?.postMessage(question);
    },
    dispose() {
      abort(() => true);
      helper?.terminate();
    },
  };
}
