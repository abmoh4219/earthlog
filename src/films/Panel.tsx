"use client";

import { type ReactNode, useEffect, useRef } from "react";
import styles from "./film.module.css";

/** A bright sheet over the picture. The film is paused behind it and stays paused after it. */
export function Panel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // The browser's own dialog: it holds the focus, closes on Escape and gives the focus back.
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog; the click is for a mouse beside it
    <dialog
      ref={ref}
      className={styles.panel}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className={styles.panelInside}>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={() => ref.current?.close()}>
            Close
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
