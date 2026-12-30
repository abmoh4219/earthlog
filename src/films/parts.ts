// What a film brings besides its words, loaded only in the browser and only for that film.
import { type ComponentType, lazy } from "react";
import type { MakePicture } from "./types";

export interface FilmParts {
  picture: () => Promise<{ makePicture: MakePicture }>;
  /** A longer list behind the picture, opened by a tap on it or from the foot of the page. */
  list?: { title: string; List: ComponentType<{ open?: string | undefined }> };
}

export const PARTS: Readonly<Record<string, FilmParts>> = {
  "the-world-answers": {
    picture: () => import("./voices/picture"),
    list: { title: "What each country said", List: lazy(() => import("./voices/Statements")) },
  },
  "the-unfinished-flag": { picture: () => import("./match/picture") },
};
