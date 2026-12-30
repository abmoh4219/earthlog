// The film an /embed address asks for: on the site, or in the archive (ADR-0027).
import { z } from "zod";
import { fetchJson, HttpError } from "@/lib/fetch-json";
import { type FilmResult, openRemoteFilm } from "@/lib/remote-film";
import { ArchiveManifest, archivedFilmUrl } from "@/scene/archive";
import { type FilmId, manifestUrl, probablyArchived, siteFilmUrl } from "@/scene/embed";

async function fromArchive({ date, slug }: FilmId): Promise<FilmResult> {
  try {
    const { base, films } = ArchiveManifest.parse(await fetchJson(manifestUrl(date)));
    if (!films.includes(slug)) return { failed: "gone" };
    return await openRemoteFilm([archivedFilmUrl(base, date, slug)]);
  } catch (error) {
    // No manifest: that day's films were never archived.
    const none =
      (error instanceof HttpError && error.status === 404) || error instanceof z.ZodError;
    return { failed: none ? "gone" : "network" };
  }
}

export async function openEmbedFilm(film: FilmId, now = Date.now()): Promise<FilmResult> {
  const places = [() => openRemoteFilm([siteFilmUrl(film)]), () => fromArchive(film)];
  if (probablyArchived(film.date, now)) places.reverse();
  let failed: "gone" | "network" = "gone";
  for (const open of places) {
    const result = await open();
    if ("bundle" in result) return result;
    // Only when every place says so is the film really gone.
    if (result.failed === "network") failed = "network";
  }
  return { failed };
}
