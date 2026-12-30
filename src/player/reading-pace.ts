// The visitor's reading pace, kept in their browser (localStorage) and nowhere else.
import { READING_PACES, type ReadingPace } from "@/scene/pace";

const KEY = "earthlog.reading-pace";

/** Undefined when nothing was chosen, or when it cannot be known. */
export function readReadingPace(): ReadingPace | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    return READING_PACES.find((p) => p === raw);
  } catch {
    // Blocked storage, or no browser at all (tests).
    return undefined;
  }
}

export function writeReadingPace(pace: ReadingPace) {
  try {
    localStorage.setItem(KEY, pace);
  } catch {
    // Blocked storage: the choice lasts for this visit only.
  }
}
