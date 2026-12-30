"use client";

// A film's files fetched in the browser (ADR-0020, ADR-0027): an hour's Now film from the
// side branch, or an old edition's film from the archive. Every file is parsed with Zod.
import { z } from "zod";
import { fetchJson, firstOf, HttpError } from "@/lib/fetch-json";
import type { SceneBundle } from "@/player/store";
import { Evidence, LayerData, Scene, Source } from "@/scene/schema";

/**
 * Why a film can't be played: "gone" (no copy exists, or none can be read), or "network" (at
 * least one copy never answered, so trying again can help).
 */
export type FilmFailure = "gone" | "network";
export type FilmResult = { bundle: SceneBundle } | { failed: FilmFailure };

/** A second copy joins in when the first has not answered for this long. */
const HEAD_START_MS = 2500;
const RETRY_AFTER_MS = 600;

async function loadCopy(
  base: string,
  signal: AbortSignal,
  going: () => void,
  cache: RequestCache,
  onScene: (scene: Scene) => void,
): Promise<SceneBundle> {
  // The film's other files are asked for at once; a failure of one ends the rest.
  const get = (file: string) => fetchJson(`${base}${file}`, { signal, cache, onAnswer: going });
  const evidence = get("evidence.json");
  const sources = get("sources.json");
  // They are awaited after the scene: until then a failure must not count as unhandled.
  evidence.catch(() => {});
  sources.catch(() => {});
  const scene = Scene.parse(await get("scene.json"));
  onScene(scene);
  // Lens films carry map and chart data files (data/<layer>.json), listed by the scene.
  const [e, s, layers] = await Promise.all([
    evidence,
    sources,
    Promise.all(scene.layers.map(async (ref) => LayerData.parse(await get(ref.file)))),
  ]);
  return {
    scene,
    evidence: z.array(Evidence).parse(e),
    sources: z.array(Source).parse(s),
    layers,
  };
}

/** A copy that is missing or unreadable stays so; anything else may work on a second try. */
const isLost = (e: unknown) =>
  (e instanceof HttpError && (e.status === 404 || e.status === 410)) || e instanceof z.ZodError;

/**
 * The film from the first of `bases` (folders ending in "/") that answers, tried twice when
 * the network is the problem. `onScene` hears the title and captions as soon as they arrive.
 */
export async function openRemoteFilm(
  bases: string[],
  onScene: (scene: Scene) => void = () => {},
): Promise<FilmResult> {
  // GitHub lets a browser keep these files for five minutes, which is what makes a film
  // fetched on hover start at once. The second try asks the server again.
  for (const cache of ["default", "no-cache"] as const) {
    try {
      const bundle = await firstOf(
        bases.map(
          (base) => (signal: AbortSignal, going: () => void) =>
            loadCopy(base, signal, going, cache, onScene),
        ),
        HEAD_START_MS,
      );
      return { bundle };
    } catch (error) {
      const errors: unknown[] = error instanceof AggregateError ? error.errors : [error];
      if (errors.every(isLost)) return { failed: "gone" };
    }
    if (cache === "default") await new Promise((r) => setTimeout(r, RETRY_AFTER_MS));
  }
  return { failed: "network" };
}

/** The film, or nothing: for callers that treat every failure alike. */
export async function loadRemoteFilm(bases: string[]): Promise<SceneBundle | undefined> {
  const result = await openRemoteFilm(bases);
  return "bundle" in result ? result.bundle : undefined;
}
