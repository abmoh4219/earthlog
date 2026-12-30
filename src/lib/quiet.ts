"use client";

// Clicks first. Starting the 3D globe freezes the page for up to a second at a time (its code
// alone is 5 MB, and the graphics card compiles its programs one by one), and a click during
// a freeze seems to do nothing. So heavy work waits for a moment when nobody is about to
// click: the page has loaded, the pointer rests, no key or finger is down, no link is opening.

let lastInput = 0;
let leaving = false;
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  const note = () => {
    lastInput = performance.now();
  };
  for (const type of ["pointerdown", "pointermove", "pointerup", "keydown", "wheel", "scroll"])
    window.addEventListener(type, note, { capture: true, passive: true });
}

/** Told by <Going> when a link was pressed and when its page has opened. */
export function setLeaving(on: boolean) {
  leaving = on;
}

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A pointer resting on a link or button is about to press it. After 4 seconds it isn't. */
function aboutToClick(): boolean {
  if (performance.now() - lastInput > 4000) return false;
  if (!window.matchMedia("(hover: hover)").matches) return false;
  return document.querySelector("a:hover, button:hover") !== null;
}

/**
 * Resolves when the page has been left alone for `calmMs` and the browser is idle. `skip`
 * ends the wait at once, for when the visitor asked for the 3D themselves.
 */
export async function whenQuiet(calmMs: number, skip: () => boolean = () => false) {
  listen();
  const from = performance.now();
  while (!skip()) {
    const since = performance.now() - Math.max(lastInput, from);
    if (
      document.readyState === "complete" &&
      document.visibilityState === "visible" &&
      !leaving &&
      since >= calmMs &&
      !aboutToClick()
    )
      break;
    await pause(Math.min(200, Math.max(30, calmMs - since)));
  }
  await new Promise<void>((r) => {
    if ("requestIdleCallback" in window) requestIdleCallback(() => r(), { timeout: 500 });
    else setTimeout(r, 30);
  });
}

/** The visitor asked their browser to save data. */
export function savesData(): boolean {
  return (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
}

/**
 * Whether to hold back large downloads nobody asked for: the visitor saves data, or the
 * browser rates the connection 3G or worse. Browsers that don't say count as fast.
 */
export function slowConnection(): boolean {
  const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } })
    .connection;
  return c?.saveData === true || /^(slow-2g|2g|3g)$/.test(c?.effectiveType ?? "");
}
