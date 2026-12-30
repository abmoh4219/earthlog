"use client";

// Starts a 3D globe without freezing the page under a visitor's finger: in pieces, each one
// only when the page is quiet (src/lib/quiet.ts).
import { useSyncExternalStore } from "react";
import { whenQuiet } from "@/lib/quiet";

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** A frame above this still compiles something; below it the globe runs. */
const SLOW_FRAME_MS = 70;

/** Cesium's code, by itself: it takes about half a second just to run. */
export async function loadCesium() {
  window.CESIUM_BASE_URL = "/cesium/";
  await import("cesium");
}

/**
 * Lets a new globe draw its first frames one at a time, with room for clicks between them.
 * Cesium draws nothing while its element has no size, so hiding the element pauses it.
 */
export async function warmUp(
  el: HTMLElement,
  opts: { calmMs: number; skip?: () => boolean; stopped: () => boolean },
) {
  let easy = 0;
  for (let i = 0; i < 14 && easy < 3; i++) {
    if (opts.stopped()) return;
    el.style.display = "";
    const t = performance.now();
    // The globe draws in the first frame; the second one comes when it is done.
    await nextFrame();
    await nextFrame();
    const slow = performance.now() - t > SLOW_FRAME_MS;
    easy = slow ? 0 : easy + 1;
    if (slow && !opts.stopped()) {
      el.style.display = "none";
      await whenQuiet(opts.calmMs, opts.skip);
    }
  }
  el.style.display = "";
}

// Whether a globe is on screen, for the caption that says how it is lit.
let live = false;
const hearers = new Set<() => void>();
function setLive(on: boolean) {
  live = on;
  for (const f of hearers) f();
}
export function useGlobeLive(): boolean {
  return useSyncExternalStore(
    (f) => {
      hearers.add(f);
      return () => hearers.delete(f);
    },
    () => live,
    () => false,
  );
}

/**
 * Makes a globe in `el`: waits for quiet, loads the code, waits, builds it, then warms it up.
 * Returns the cleanup for an effect, which is safe to call at any moment.
 */
export function startGlobe<T extends { destroy: () => void }>(
  el: HTMLElement,
  make: () => Promise<T>,
  on: {
    /** The globe exists, not yet shown: give it what it should draw. */
    made?: (globe: T) => void;
    /** It runs smoothly and can be shown. */
    ready?: () => void;
    failed?: () => void;
  },
  calmMs = 700,
): () => void {
  let stopped = false;
  let globe: T | undefined;
  const end = (g: T) => {
    try {
      g.destroy();
    } catch (error) {
      // A globe that fails to clean up must not take the next page down with it. Its graphics
      // memory is freed by hand; browsers allow about 16 globes at once.
      console.warn("Earthlog: a globe did not close cleanly.", error);
      el.querySelector("canvas")
        ?.getContext("webgl2")
        ?.getExtension("WEBGL_lose_context")
        ?.loseContext();
    }
  };
  const run = async () => {
    await whenQuiet(calmMs);
    if (stopped) return;
    await loadCesium();
    await whenQuiet(calmMs);
    if (stopped) return;
    const g = await make();
    if (stopped) return end(g);
    globe = g;
    on.made?.(g);
    await warmUp(el, { calmMs: Math.min(calmMs, 300), stopped: () => stopped });
    if (stopped) return;
    setLive(true);
    on.ready?.();
  };
  run().catch(() => {
    if (!stopped) on.failed?.();
  });
  return () => {
    stopped = true;
    setLive(false);
    el.style.display = "";
    if (globe) end(globe);
  };
}
