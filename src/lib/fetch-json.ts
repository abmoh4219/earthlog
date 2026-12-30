// Fetching a JSON file on a bad connection. A plain fetch() has no time limit: when a server
// stops answering, the page waits for minutes. Here a try ends after STALL_MS without a single
// new byte, so a slow download that is still arriving is never thrown away.

export const STALL_MS = 8000;

/** The server answered, but not with the file. 404 means it is not there. */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

/** Nothing arrived for STALL_MS. */
export class StalledError extends Error {}

export async function fetchJson(
  url: string,
  opts: {
    signal?: AbortSignal | undefined;
    cache?: RequestCache;
    stallMs?: number;
    /** Called when the server has answered and the file is on its way. */
    onAnswer?: (() => void) | undefined;
  } = {},
): Promise<unknown> {
  const { signal, cache = "default", stallMs = STALL_MS, onAnswer } = opts;
  const ctl = new AbortController();
  const stop = () => ctl.abort(signal?.reason);
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctl.abort(new StalledError(url)), stallMs);
  };
  alive();
  try {
    const res = await fetch(url, { cache, signal: ctl.signal });
    if (!res.ok) throw new HttpError(res.status);
    alive();
    onAnswer?.();
    if (!res.body) return await res.json();
    const reader = res.body.getReader();
    const text = new TextDecoder();
    let out = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      out += text.decode(value, { stream: true });
    }
    return JSON.parse(out + text.decode()) as unknown;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

/**
 * The first of several copies to arrive. The first copy starts at once; the next one starts
 * when the one before it fails, or is `headStartMs` old without having called `going()`.
 * The losers are cancelled. Rejects with every error, in the order of the copies.
 */
export function firstOf<T>(
  copies: ((signal: AbortSignal, going: () => void) => Promise<T>)[],
  headStartMs: number,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const ctls = copies.map(() => new AbortController());
    const errors: unknown[] = [];
    let failed = 0;
    let started = 0;
    let over = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startNext = () => {
      clearTimeout(timer);
      const i = started;
      const copy = copies[i];
      const ctl = ctls[i];
      if (over || !copy || !ctl) return;
      started++;
      // This copy is on its way: a second download would only slow it down.
      const going = () => {
        if (started === i + 1) clearTimeout(timer);
      };
      timer = setTimeout(startNext, headStartMs);
      copy(ctl.signal, going).then(
        (value) => {
          if (over) return;
          over = true;
          clearTimeout(timer);
          ctls.forEach((c, k) => {
            if (k !== i) c.abort();
          });
          resolve(value);
        },
        (error: unknown) => {
          if (over) return;
          errors[i] = error;
          failed++;
          if (failed === copies.length) {
            over = true;
            reject(new AggregateError(errors));
          } else if (started === i + 1) startNext();
        },
      );
    };
    startNext();
  });
}
