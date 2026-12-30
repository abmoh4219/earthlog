"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { OPEN_SEARCH } from "@/components/Search";
import { REPO_URL } from "@/config";
import styles from "./front.module.css";

/** The menu over the picture. On a phone the last two are in the page itself and its footer. */
export function Header() {
  return (
    <header className={styles.header}>
      <Link href="/">Earthlog</Link>
      <nav aria-label="Menu">
        <Link href="/now">All stories</Link>
        <Link href="/films">Films</Link>
        <a href="#how" className={styles.wide}>
          How it works
        </a>
        <a href={REPO_URL} className={styles.wide}>
          GitHub
        </a>
        <button
          type="button"
          aria-label="Search (press /)"
          onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH))}
        >
          <Search size={20} strokeWidth={2.4} aria-hidden />
        </button>
      </nav>
    </header>
  );
}
