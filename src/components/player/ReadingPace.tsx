"use client";

import { ChevronDown } from "lucide-react";
import { usePlayer } from "@/player/store";
import { type ReadingPace as Pace, planLength, READING_PACES, wallAt } from "@/scene/pace";

const NAMES: Record<Pace, string> = { slow: "Slow", normal: "Normal", fast: "Fast" };

/**
 * How long the captions stay: one control that says its value in words. A native select,
 * because every phone and keyboard already knows how to work it.
 */
export function ReadingPace() {
  const reading = usePlayer((s) => s.reading);
  const setReading = usePlayer((s) => s.setReading);
  return (
    <span className="relative flex h-9 shrink-0 items-center gap-1 rounded-lg border border-dust/20 pr-1.5 pl-2 text-xs whitespace-nowrap text-dust transition focus-within:outline-2 focus-within:outline-dust hover:border-dust/45">
      <span aria-hidden>{NAMES[reading]} pace</span>
      <ChevronDown size={13} aria-hidden className="text-dust/70" />
      {/* Invisible over its label: iOS zooms the whole page into a field smaller than 16 px,
          and at 16 px a phone has no room left for the timeline. */}
      <select
        value={reading}
        aria-label="Reading pace"
        title="Reading pace: how long the captions stay (P)"
        onChange={(e) => {
          const pace = READING_PACES.find((p) => p === e.target.value);
          if (pace) setReading(pace);
          // Give the keys back to the player: Space should pause the film, not open this again.
          e.target.blur();
        }}
        className="absolute inset-0 w-full cursor-pointer appearance-none text-base opacity-0 [color-scheme:dark]"
      >
        {READING_PACES.map((p) => (
          <option key={p} value={p} className="bg-void text-moon">
            {NAMES[p]} pace
          </option>
        ))}
      </select>
    </span>
  );
}

/** "1:05" */
function minutes(wallMs: number): string {
  const s = Math.round(wallMs / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Where the film is and how long it really lasts, at the visitor's pace. */
export function FilmTime() {
  const total = usePlayer((s) => {
    if (!s.bundle) return "";
    // The replays' manual speeds ignore the plan.
    const length = s.clock.auto
      ? planLength(s.plan)
      : (s.window.end - s.window.start) / s.clock.speed;
    return minutes(length);
  });
  const now = usePlayer((s) =>
    minutes(
      s.clock.auto ? wallAt(s.plan, s.clock.t) : (s.clock.t - s.window.start) / s.clock.speed,
    ),
  );
  return (
    <span className="shrink-0 text-xs whitespace-nowrap text-dust/70 tabular-nums">
      <span className="hidden lg:inline">{now} / </span>
      {total}
    </span>
  );
}
