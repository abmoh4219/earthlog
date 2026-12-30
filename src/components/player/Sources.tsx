"use client";

import { Fragment, useEffect, useRef } from "react";
import { afterName, beforeName, type NamedSource, type SourceLine } from "@/player/source-line";

const LINK =
  "pointer-events-auto underline decoration-moon/40 underline-offset-4 transition hover:decoration-moon";

function Name({ source }: { source: NamedSource }) {
  return source.url ? (
    <a href={source.url} target="_blank" rel="noreferrer" className={LINK}>
      {source.name}
    </a>
  ) : (
    source.name
  );
}

/** "Al Jazeera, 29 December; NPR, 30 December and 3 more" */
export function SourceNames({ line, onMore }: { line: SourceLine; onMore: () => void }) {
  return (
    <>
      {line.shown.map((s, i) => (
        <Fragment key={s.name}>
          {beforeName(line.shown, i)}
          <Name source={s} />
          {afterName(line.shown, i)}
        </Fragment>
      ))}
      {line.more > 0 && (
        <>
          {" "}
          <button
            type="button"
            onClick={onMore}
            // Here space opens the list, as on any button; it does not play the film.
            onKeyDown={(e) => e.key === " " && e.stopPropagation()}
            className={LINK}
          >
            and {line.more} more
          </button>
        </>
      )}
    </>
  );
}

/** Everything one caption rests on, with the words or the reading. The film waits behind it. */
export function SourceList({ line, onClose }: { line: SourceLine; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // The browser's own dialog: it holds the focus, closes on Escape and gives the focus back.
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Sources of this caption"
      onClose={onClose}
      // The film's shortcuts (space plays) stay out of an open list.
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="panel-stack m-auto max-h-[80dvh] w-[min(92vw,34rem)] overflow-y-auto rounded-2xl border border-moon/10 bg-night p-0 text-moon backdrop:bg-void/60"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-6">
          <h2 className="text-lg leading-snug font-medium">{line.text}</h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="shrink-0 text-sm underline decoration-moon/40 underline-offset-4 hover:decoration-moon"
          >
            Close
          </button>
        </div>
        <ul className="mt-5 space-y-4">
          {line.all.map((s) => (
            <li key={`${s.name} ${s.url ?? s.says}`} className="border-t border-moon/10 pt-4">
              <p className="text-sm">
                {s.background && "Background: "}
                <Name source={s} />
                {s.when && `, ${s.when}`}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-dust/80">
                {s.says ?? "Linked by Wikipedia as a source of this line."}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
