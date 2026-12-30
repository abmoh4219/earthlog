// Where the labels go: above their point, inside the screen, never over each other and never
// over the page's own words (the chapter, the count, the caption).
import { clamp } from "./math.ts";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const EDGE = 10;
const GAP = 6;

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;

/**
 * Tries the wanted place, then steps up from whatever is in the way, then down. `taken` holds
 * the words already on the page and every label placed before this one.
 */
export function placeLabel(
  point: readonly [number, number],
  size: { w: number; h: number },
  screen: { w: number; floor: number },
  taken: readonly Box[],
): Box {
  const low = Math.max(EDGE, screen.floor - size.h);
  const want: Box = {
    x: clamp(point[0] - size.w / 2, EDGE, Math.max(EDGE, screen.w - size.w - EDGE)),
    y: clamp(point[1] - size.h - 8, EDGE, low),
    ...size,
  };
  for (const up of [true, false]) {
    let box = want;
    for (let n = 0; n <= taken.length; n++) {
      const hit = taken.find((q) => overlaps(q, box));
      if (!hit) {
        if (box.y >= EDGE && box.y <= low) return box;
        break;
      }
      box = { ...box, y: up ? hit.y - size.h - GAP : hit.y + hit.h + GAP };
    }
  }
  return want;
}
