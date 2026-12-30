// The freshest headlines the browser can reach (ADR-0018): the file on the repository's
// now-data branch, else the copy bundled with the deploy. Several parts of a page ask for it
// (ticker, stories, search), so one download is shared, and it always ends: a try is given up
// after 8 seconds without a byte.
import { NOW_DATA_BASE, NOW_DATA_URL } from "@/config";
import { fetchJson, firstOf, HttpError } from "@/lib/fetch-json";
import { FilmsIndex, NowFile } from "@/scene/headlines";
import { LiveFile } from "@/scene/live";

/** A file this young is used again instead of downloaded again. */
const FRESH_MS = 2 * 60_000;
const HEAD_START_MS = 4000;

/** One download at a time, its answer kept for FRESH_MS. Never rejects. */
function shared<T>(load: () => Promise<T | undefined>) {
  let at = 0;
  let current: Promise<T | undefined> | undefined;
  return () => {
    if (current && Date.now() - at < FRESH_MS) return current;
    at = Date.now();
    current = load().catch(() => undefined);
    current.then((v) => {
      // A failure is not remembered: the next one to ask tries again.
      if (v === undefined) current = undefined;
    });
    return current;
  };
}

/** Whether the news job already writes the small file; until then the full one is read. */
let small = true;
async function fromBranch(signal: AbortSignal, onAnswer: () => void): Promise<NowFile> {
  if (small)
    try {
      return NowFile.parse(await fetchJson(`${NOW_DATA_BASE}now-24h.json`, { signal, onAnswer }));
    } catch (error) {
      if (!(error instanceof HttpError && error.status === 404)) throw error;
      small = false;
    }
  return NowFile.parse(await fetchJson(NOW_DATA_URL, { signal, onAnswer }));
}

/** The newest headlines file the browser can reach, side branch or deploy. */
export const latestNow = shared<NowFile>(() =>
  firstOf<NowFile>(
    [fromBranch, async (signal) => NowFile.parse(await fetchJson("/now/now.json", { signal }))],
    HEAD_START_MS,
  ),
);

/** All 72 hours, for a story that has left the last day. */
export const allNow = shared<NowFile>(async () => NowFile.parse(await fetchJson(NOW_DATA_URL)));

/** Every film of Now that can be opened, with its age (undefined when there is no list). */
export const filmsIndex = shared<FilmsIndex>(async () =>
  FilmsIndex.parse(await fetchJson(`${NOW_DATA_BASE}films/index.json`)),
);

/** A newer file than `current`, or undefined if there is none. */
export async function fresherNow(current: NowFile): Promise<NowFile | undefined> {
  const next = await latestNow();
  return next && next.generatedAt > current.generatedAt ? next : undefined;
}

const latestLive = shared<LiveFile>(() =>
  firstOf<LiveFile>(
    [
      async (signal, onAnswer) =>
        LiveFile.parse(await fetchJson(`${NOW_DATA_BASE}live.json`, { signal, onAnswer })),
      async (signal) => LiveFile.parse(await fetchJson("/now/live.json", { signal })),
    ],
    HEAD_START_MS,
  ),
);

/** A newer living-Earth file than `current` (ADR-0022), from the same two places. */
export async function fresherLive(current?: LiveFile): Promise<LiveFile | undefined> {
  const next = await latestLive();
  return next && (!current || next.generatedAt > current.generatedAt) ? next : undefined;
}
