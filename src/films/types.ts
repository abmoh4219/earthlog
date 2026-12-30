// Hand-made scene films: a script (words and their evidence) and a picture (three.js).
// The script is plain data, so the page, the text version and the tests read the same words.

export interface FilmSource {
  /** Who, then what: "Al Jazeera: World reacts to …". The line under a caption shows who. */
  name: string;
  /** The day it was published, "28 December", where that is known. */
  when?: string;
  /** Which version was read, e.g. "version of 30 December 2026". */
  version: string;
  url: string;
  license: string;
}

/** One number as the source holds it. `key` says where, so a test can look it up again. */
export interface Figure {
  label: string;
  value: string;
  key: string;
}

export interface Cite {
  /** Key into the script's sources. */
  source: string;
  /** The source's exact words. */
  quotes?: readonly string[];
  figures?: readonly Figure[];
  /** Arithmetic on the numbers above, e.g. "247 + 428 = 675". */
  sums?: readonly string[];
  /** What we did with them, when it is more than reading. */
  how?: string;
}

/** A line of a map key: how many, and what the colour means. */
export interface KeyLine {
  color: string;
  count: number;
  text: string;
}

export interface SceneScript {
  id: string;
  /** Opens a chapter that lasts until the next one. */
  chapter?: string;
  /** The one line. */
  main: string;
  /** The one detail. */
  more: string;
  cites: readonly Cite[];
  key?: readonly KeyLine[];
  /** Replaces the film's small print during this scene. */
  note?: string;
  /** Seconds the picture itself needs. */
  atLeast?: number;
  /** Seconds to look, on top of the time to read. */
  extra?: number;
}

export interface FilmScript {
  id: string;
  title: string;
  kind: string;
  /** The day the facts were read, for people. */
  date: string;
  summary: string;
  /** Small print: what the picture shows, what is drawn, whose map it is. */
  note: string;
  sources: Readonly<Record<string, FilmSource>>;
  scenes: readonly SceneScript[];
}

/** A film as it is shown. `narration` says who wrote the words: scripts.ts puts it on all. */
export interface Film extends FilmScript {
  narration: string;
}

/** A scene with its place in the film, in seconds at the normal reading pace. */
export interface TimedScene extends SceneScript {
  t: number;
  d: number;
  chapterTitle: string;
}

export type Vec3 = readonly [number, number, number];

/** The visitor's hand on the picture: turned, tilted, zoomed. */
export interface Hand {
  x: number;
  y: number;
  zoom: number;
}

/** A label that follows a point of the picture. */
export interface Tag {
  id: string;
  /** A large number above the text. */
  value?: string | ((t: number) => string);
  text: string;
  at: Vec3 | ((t: number) => Vec3);
  from: number;
  to: number;
  /** What pick() would return here: makes the label a button. */
  pick?: string;
}

export interface Picture {
  tags: readonly Tag[];
  /** A pure function of film time: the same t always gives the same picture. */
  draw(t: number, hand: Hand): void;
  resize(width: number, height: number, dpr: number): void;
  /** A point of the picture in CSS pixels. */
  project(p: Vec3): readonly [number, number];
  /** The thing under a tap, if this film has things to tap. */
  pick?(x: number, y: number): string | undefined;
  /** A running count in the corner. */
  count?(t: number): { value: string; text: string; opacity: number };
  dispose(): void;
}

export type MakePicture = (
  canvas: HTMLCanvasElement,
  scenes: readonly TimedScene[],
) => Promise<Picture>;
