import { afterEach, describe, expect, it, vi } from "vitest";
import { openEmbedFilm } from "../src/lib/embed-film";
import { archiveBase } from "../src/scene/archive";
import {
  EMBED_HEAD_START,
  embedFromPath,
  FILM_FILES,
  manifestUrl,
  probablyArchived,
  siteFilmUrl,
} from "../src/scene/embed";

const NOW = Date.parse("2026-12-30T12:00:00Z");
const film = { date: "2026-12-28", slug: "a-story" };
const old = { date: "2026-11-20", slug: "a-story" };

/** What the page's first script asks the browser to download. */
function headStart(path: string, now: number): string[] {
  const links: { href?: string; as?: string; crossOrigin?: string }[] = [];
  const document = {
    createElement: () => ({}),
    head: { appendChild: (l: object) => links.push(l) },
  };
  const FakeDate = { now: () => now, parse: Date.parse };
  new Function("location", "document", "Date", EMBED_HEAD_START)(
    { pathname: path },
    document,
    FakeDate,
  );
  // Anything else and the browser would download the files twice.
  for (const l of links) expect(l).toMatchObject({ as: "fetch", crossOrigin: "anonymous" });
  return links.map((l) => l.href ?? "");
}

describe("an embed's address", () => {
  it("names one film, and nothing else gets through", () => {
    expect(embedFromPath("/embed/2026-12-28/a-story")).toEqual(film);
    expect(embedFromPath("/embed/2026-12-28/a-story/")).toEqual(film);
    for (const path of ["/embed", "/embed/x/a", "/embed/2026-12-28/..", "/embed/2026-12-28/a/b"])
      expect(embedFromPath(path)).toBeUndefined();
  });

  it("starts the downloads the player will use", () => {
    expect(headStart("/embed/2026-12-28/a-story", NOW)).toEqual(
      FILM_FILES.map((f) => siteFilmUrl(film) + f),
    );
    expect(headStart("/embed/2026-11-20/a-story", NOW)).toEqual([manifestUrl("2026-11-20")]);
    expect(headStart("/embed", NOW)).toEqual([]);
    const edge = Date.parse("2026-12-16T00:00:00Z");
    for (const now of [edge - 1, edge]) {
      const archived = probablyArchived("2026-12-01", now);
      expect(archived).toBe(now === edge);
      expect(headStart("/embed/2026-12-01/a-story", now)).toHaveLength(archived ? 1 : 3);
    }
  });
});

describe("opening an embedded film", () => {
  afterEach(() => vi.unstubAllGlobals());
  const asked: string[] = [];
  function serve(files: Record<string, unknown>) {
    asked.length = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      return url in files
        ? new Response(JSON.stringify(files[url]))
        : new Response("", { status: 404 });
    });
  }
  const scene = {}; // Not a film: enough to see where it was looked for.
  const manifest = {
    version: 1,
    base: archiveBase("2026"),
    films: ["a-story"],
    archivedAt: "2026-12-05T01:00:00Z",
  };

  it("looks on the site first for a recent film, in the archive first for an old one", async () => {
    serve({});
    await openEmbedFilm(film, NOW);
    expect(asked[0]).toBe("/editions/2026-12-28/stories/a-story/evidence.json");
    expect(asked.at(-1)).toBe("/editions/2026-12-28/films.json");
    serve({ "/editions/2026-11-20/films.json": manifest, scene });
    await openEmbedFilm(old, NOW);
    expect(asked[0]).toBe("/editions/2026-11-20/films.json");
    expect(asked[1]).toContain(`${archiveBase("2026")}editions/2026-11-20/stories/a-story/`);
  });

  it("says a film is gone only when every place says so", async () => {
    serve({});
    expect(await openEmbedFilm(film, NOW)).toEqual({ failed: "gone" });
    serve({ "/editions/2026-11-20/films.json": { ...manifest, films: ["another"] } });
    expect(await openEmbedFilm(old, NOW)).toEqual({ failed: "gone" });
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("offline");
    });
    expect(await openEmbedFilm(old, NOW)).toEqual({ failed: "network" });
  });
});
