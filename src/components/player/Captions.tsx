"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { type SourceLine, sourceLine } from "@/player/source-line";
import { usePlayer } from "@/player/store";
import { activeBeatIndex } from "@/scene/beats";
import { SourceList, SourceNames } from "./Sources";

/** Where the caption sits and how it is set: its shade below must take exactly the same room. */
const PLACE =
  "pointer-events-none absolute inset-x-0 bottom-[calc(9vh+4.9rem)] flex flex-col items-center px-5 md:bottom-[calc(9vh+5.5rem)]";
const TEXT = "max-w-3xl text-center text-lg leading-snug font-medium md:text-2xl";
/** Always this high, whatever the sources: the caption above it stands still. */
const NAMES = "mt-2 h-10 max-w-3xl text-center text-sm leading-5 md:h-5";

/**
 * The dark the caption stands on: it rises from the foot of the picture to just above the first
 * line, however many lines there are, and has no edge. Dark enough for 4.5:1 over pure white,
 * because the country behind may be filled with a white flag. A hidden copy of the text gives
 * the height, so nothing has to be measured.
 */
function Shade({ index, text }: { index: number; text: string }) {
  return (
    <div aria-hidden className={`${PLACE} z-[6]`}>
      <AnimatePresence>
        <motion.div
          key={index}
          className="absolute inset-x-0 bottom-0 flex flex-col items-center px-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeInOut" }}
        >
          <div className="absolute inset-x-0 -top-20 -bottom-[calc(9vh+5.5rem)] bg-[linear-gradient(to_bottom,transparent,rgb(4_6_10/0.1)_1.25rem,rgb(4_6_10/0.34)_2.75rem,rgb(4_6_10/0.6)_4.25rem,rgb(4_6_10/0.68)_5rem)]" />
          <p className={`${TEXT} invisible`}>{text}</p>
          <div className={NAMES} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Narration captions, each with who says it and when: every name opens that exact page. */
export function Captions() {
  const bundle = usePlayer((s) => s.bundle);
  const index = usePlayer((s) =>
    s.bundle ? activeBeatIndex(s.clock.t, s.bundle.scene.beats) : -1,
  );
  const [open, setOpen] = useState<SourceLine>();
  const beat = bundle && index >= 0 ? bundle.scene.beats[index] : undefined;
  const line = bundle && beat ? sourceLine(beat, bundle.evidence, bundle.sources) : undefined;
  const showAll = (all: SourceLine) => {
    const { clock, togglePlay } = usePlayer.getState();
    if (clock.playing) togglePlay();
    setOpen(all);
  };

  return (
    <>
      {line && <Shade index={index} text={line.text} />}
      <div className={`${PLACE} z-20`}>
        <AnimatePresence mode="wait">
          {line && (
            <motion.div
              key={index}
              className="flex flex-col items-center text-moon [text-shadow:0_2px_18px_rgb(0_0_0/0.9)]"
              initial={{ opacity: 0, y: 12, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className={TEXT}>{line.text}</p>
              <p className={NAMES}>
                <SourceNames line={line} onMore={() => showAll(line)} />
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {open && <SourceList line={open} onClose={() => setOpen(undefined)} />}
    </>
  );
}
