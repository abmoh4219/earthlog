"use client";

// The films of Now in this tab: what the list already knows about each one, and the film
// itself, fetched when its story is opened so the film page has it at hand.
import { useSyncExternalStore } from "react";
import { NOW_DATA_BASE } from "@/config";
import { type FilmFailure, openRemoteFilm } from "@/lib/remote-film";
import type { SceneBundle } from "@/player/store";
import type { NowStory } from "@/scene/now";
import type { Scene } from "@/scene/schema";

/** What a film page can show before the film has arrived. */
export interface FilmIntro {
  id: string;
  title: string;
  place?: string;
  /** Outlet ids, in order of first report. */
  outlets: string[];
  /** The newest report (UTC). */
  t: string;
}

export function introOf(s: NowStory): FilmIntro {
  return {
    id: s.cluster.id,
    title: s.cluster.title,
    ...(s.cluster.place ? { place: s.cluster.place.name } : {}),
    outlets: s.outlets,
    t: s.headlines[0]?.t ?? s.cluster.last,
  };
}

const intros = new Map<string, FilmIntro>();
export const rememberIntro = (intro: FilmIntro) => {
  intros.set(intro.id, intro);
};
export const knownIntro = (id: string) => intros.get(id);

export interface FilmState {
  /** Title and captions: here before the rest of the film. */
  scene?: Scene;
  bundle?: SceneBundle;
  failed?: FilmFailure;
}

const EMPTY: FilmState = {};
/** The news job runs every half hour and may remake a film. */
const FRESH_MS = 10 * 60_000;
const films = new Map<string, { at: number; state: FilmState }>();
const hearers = new Set<() => void>();

export const isFilmId = (id: string) => /^[a-f0-9]{12}$/.test(id);

/** Starts fetching a film, unless it is here, on its way, or known to be gone. */
export function loadNowFilm(id: string, again = false) {
  const have = films.get(id);
  if (have && !again && have.state.failed !== "network" && Date.now() - have.at < FRESH_MS) return;
  const film: { at: number; state: FilmState } = {
    at: Date.now(),
    state: isFilmId(id) ? EMPTY : { failed: "gone" },
  };
  films.set(id, film);
  const tell = (state: FilmState) => {
    if (films.get(id) !== film) return;
    film.state = state;
    for (const f of hearers) f();
  };
  tell(film.state);
  if (!isFilmId(id)) return;
  // The now-data branch first, else the deployed copy.
  openRemoteFilm([`${NOW_DATA_BASE}films/${id}/`, `/now/films/${id}/`], (scene) => {
    if (!film.state.bundle) tell({ scene });
  }).then((r) =>
    tell("bundle" in r ? { scene: r.bundle.scene, bundle: r.bundle } : { failed: r.failed }),
  );
}

export function useNowFilm(id: string): FilmState {
  return useSyncExternalStore(
    (f) => {
      hearers.add(f);
      return () => hearers.delete(f);
    },
    () => films.get(id)?.state ?? EMPTY,
    () => EMPTY,
  );
}
