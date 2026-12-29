"use client";

import { AnimatePresence, motion } from "motion/react";
import { usePlayer } from "@/player/store";
import { activeBeatIndex } from "@/scene/beats";

const MAX_CHIPS = 3;
const CHIP =
  // A footnote, not a badge: small and quiet, brighter on hover where the source shows.
  "pointer-events-auto ml-1 cursor-help text-[0.5em] font-medium text-dust/85 tabular-nums transition hover:text-dust";

/** Where the caption sits and how it is set: its shade below must take exactly the same room. */
const PLACE =
  "pointer-events-none absolute inset-x-0 bottom-[calc(9vh+7.5rem)] flex justify-center px-6";
const TEXT = "max-w-3xl text-center text-lg leading-snug font-medium md:text-2xl";

/**
 * The dark the caption stands on: it rises from the foot of the picture to just above the first
 * line, however many lines there are, and has no edge. Dark enough for 4.5:1 over pure white,
 * because the country behind may be filled with a white flag. A hidden copy of the text gives
 * the height, so nothing has to be measured.
 */
function Shade({ index, text, notes }: { index: number; text: string; notes: string }) {
  return (
    <div aria-hidden className={`${PLACE} z-[6]`}>
      <AnimatePresence>
        <motion.div
          key={index}
          className="absolute inset-x-0 bottom-0 flex justify-center px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeInOut" }}
        >
          <div className="absolute inset-x-0 -top-20 -bottom-[calc(9vh+7.5rem)] bg-[linear-gradient(to_bottom,transparent,rgb(4_6_10/0.1)_1.25rem,rgb(4_6_10/0.34)_2.75rem,rgb(4_6_10/0.6)_4.25rem,rgb(4_6_10/0.68)_5rem)]" />
          <p className={`${TEXT} invisible`}>
            {text}
            <sup className="ml-1 text-[0.5em]">{notes}</sup>
          </p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Narration captions. Every beat carries numbered citation chips (Phase 3 opens the evidence drawer). */
export function Captions() {
  const bundle = usePlayer((s) => s.bundle);
  const index = usePlayer((s) =>
    s.bundle ? activeBeatIndex(s.clock.t, s.bundle.scene.beats) : -1,
  );
  const beat = bundle && index >= 0 ? bundle.scene.beats[index] : undefined;
  const evidenceById = new Map(bundle?.evidence.map((e) => [e.id, e]));
  // Chips are numbered within the sentence; long lists collapse to "+n" (all stay in the tooltip).
  const shown = beat?.cites.slice(0, MAX_CHIPS) ?? [];
  const hidden = beat?.cites.slice(MAX_CHIPS) ?? [];

  return (
    <>
      {beat && <Shade index={index} text={beat.text} notes={"1 ".repeat(shown.length)} />}
      <div className={`${PLACE} z-20`}>
        <AnimatePresence mode="wait">
          {beat && (
            <motion.p
              key={index}
              className={`${TEXT} text-moon [text-shadow:0_2px_18px_rgb(0_0_0/0.9)]`}
              initial={{ opacity: 0, y: 12, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
              {beat.text}
              {shown.map((id, i) => (
                <sup key={id} title={evidenceById.get(id)?.label ?? id} className={CHIP}>
                  {i + 1}
                </sup>
              ))}
              {hidden.length > 0 && (
                <sup
                  title={hidden.map((id) => evidenceById.get(id)?.label ?? id).join("\n")}
                  className={CHIP}
                >
                  +{hidden.length}
                </sup>
              )}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
