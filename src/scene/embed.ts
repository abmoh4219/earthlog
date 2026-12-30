// /embed/<date>/<slug>: one static page answers every address (a rewrite in next.config.ts), so
// the browser works out which film was asked for and where its files are. Pure.
import { KEEP_DAYS } from "./archive.ts";

/** Every film's own files; the scene names the rest (data/<layer>.json). */
export const FILM_FILES = ["scene.json", "evidence.json", "sources.json"];

export interface FilmId {
  date: string;
  slug: string;
}

export function embedFromPath(path: string): FilmId | undefined {
  const m = /^\/embed\/(\d{4}-\d{2}-\d{2})\/([a-z0-9-]+)\/?$/.exec(path);
  return m?.[1] && m[2] ? { date: m[1], slug: m[2] } : undefined;
}

export const siteFilmUrl = ({ date, slug }: FilmId) => `/editions/${date}/stories/${slug}/`;
export const manifestUrl = (date: string) => `/editions/${date}/films.json`;

/** Where to look first; near the limit either may be right, so the other place comes second. */
export const probablyArchived = (date: string, now: number) =>
  now - Date.parse(`${date}T00:00:00Z`) >= (KEEP_DAYS + 1) * 86_400_000;

/**
 * The page's first script: it asks for the film's files while the rest of the page's code is
 * still downloading. It must agree with the functions above (test/embed.test.ts).
 */
export const EMBED_HEAD_START = `(function(){var m=/^\\/embed\\/(\\d{4}-\\d{2}-\\d{2})\\/([a-z0-9-]+)\\/?$/.exec(location.pathname);if(!m)return;var d="/editions/"+m[1]+"/";(Date.now()-Date.parse(m[1]+"T00:00:00Z")>=${(KEEP_DAYS + 1) * 86_400_000}?["films.json"]:${JSON.stringify(FILM_FILES)}.map(function(f){return"stories/"+m[2]+"/"+f})).forEach(function(f){var l=document.createElement("link");l.rel="preload";l.as="fetch";l.crossOrigin="anonymous";l.href=d+f;document.head.appendChild(l)})})()`;
