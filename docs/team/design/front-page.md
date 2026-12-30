# The new front page: you stand where the news happened

Asked for by Abdelah on 30 December 2026: the 3D city for every kind of story, and the rebranded site. Working prototype, the reference for look and movement: `.cache/slice/earth/` (`world.js`, `page.js`, `page.css`, `bake.mjs`; pictures `h-*.png`, `p-*.png`).

## What a visitor sees

1. **The place, full screen.** Five of the top stories, each in the real city where it happened, in the light that city has at this minute. Over it: place and local time, the headline, one sentence, one button, the source.
2. A strip with the five places. The page moves on every 13 seconds, rising through cloud. A click, a key or a drag stops that for good.
3. **Everything else, last 24 hours:** the real Now list, newest data on opening.
4. **Films, at the place itself:** Kīlauea and Hong Kong now, Liverpool when its film is in the site.
5. **You can check everything here:** three short columns. Then the footer. The old sections (lenses, FAQ, steps, proof) leave the front page.

Look: `docs/team/design/identity.md`. Archivo, bright white below the first screen, 2px corners, no text under 16px, no glow, no pills, no serif.

## The pieces

| Piece | Owner | What it is |
| --- | --- | --- |
| `src/world/place-model.ts` | globe-dev | Zod schema and type of a baked place |
| `scripts/bake/place.ts` | globe-dev | `node scripts/bake/place.ts <id> <lat> <lon> [side in m]` writes `public/places/<id>.json` |
| `src/world/place.ts` | globe-dev | the engine, from `world.js` |
| `src/scene/front.ts` | site-dev | Zod schema of the front stories |
| `public/front/front.json` | site-dev | today's five stories, from the prototype |
| `src/components/front-page/` and `src/app/page.tsx` | site-dev | the page |

The engine's interface, fixed so both can work at once:

```ts
export interface PlaceLook { land: string; green: string; wood: string; water: string; road: string; edge: string; tints: string[]; roofs: string[] }
export interface PlaceShot { eye: [number, number, number]; target: [number, number, number]; look: PlaceLook; typicalHeight: number; grave: boolean }
export interface PlaceWorld {
  resize(width: number, height: number, pixelRatio: number): void;
  /** Fetches and checks a place in a worker, and keeps it there. Rejects if that fails. */
  load(url: string): Promise<{ buildings: number; estimatedHeights: number }>;
  /** Builds the place for this moment in the worker, and loads it first if need be; the one before stays in the picture. Resolves when it can be drawn. sunAltitude is in degrees. Rejects with an "AbortError" when a newer call or dispose() overtakes it. */
  show(url: string, shot: PlaceShot, date: number): Promise<{ sunAltitude: number }>;
  /** Lets go of a loaded place. The one in the picture stays there. */
  forget(url: string): void;
  /** lift 0 to 1 rises into the cloud, turn is the visitor's drag in radians. */
  draw(seconds: number, lift: number, turn: number): void;
  dispose(): void;
}
export function createPlaceWorld(canvas: HTMLCanvasElement): PlaceWorld;
```

A front story holds: `id`, `model` (file in `public/places/`), `place`, `spot`, `zone`, `flag` (or null), `grave`, `headline`, `sentence`, `at` (UTC), `action` (`label`, `href`), `source` (`name`, `url`, `quote`: the exact words the sentence rests on) and `shot`.

## Rules

- **Where it happened,** checked in the report. Never the outlet's city. No exact place in the report, no 3D place.
- Every headline and sentence rests on the linked report. Death tolls say who counted, or stay out.
- Deaths and attacks: `grave`, grey and calm, no flag. No damage, weapons or bodies, ever. Disputed ground has no flag.
- The page says that the buildings are a model from © OpenStreetMap, when heights are estimated, that the light is real and the weather is drawn. Heights come from the Terrarium tiles: credit their sources.
- The age of each story is on the page. A front story older than 24 hours isn't shown; with none left, the page opens on the top Now stories without 3D.
- three.js loads after the page is readable and clickable. First a still picture, then the 3D. No WebGL, "save data" or an error: the still stays and everything works. Reduced motion: no moving on, no flight.
- The clock is the page's own (real time); the "one clock" rule is for films.
- Budget: a place under 700 KB compressed, one loaded and one ahead. 60 fps at 1440 by 810 on Abdelah's PC, pixel ratio at most 1.25. Nothing draws while hidden or scrolled away.

## Where the map data comes from

Protomaps' daily OpenStreetMap build, by cutting out the area with range requests, which its docs describe (https://docs.protomaps.com/pmtiles/cli, read 30 December 2026). Not OpenFreeMap: its terms of 19 December 2026 forbid collecting data in automated ways. The prototype used OpenFreeMap, so its files don't go into the repo. Visitors never contact either service: they download our baked file.

## After that

The news job picks the stories and bakes their places itself, writing both to the `now-data` branch. Until it does, `front.json` is hand-made and the page falls back to Now when it is a day old.

Not started yet (paused by Abdelah, 30 December, 16:50 local). The brief:

- **Choose:** a pure, tested function takes at most 5 stories from Now, in Now's order, never two about one event or place. Only a city or spot the headlines support as where it happened; never the outlet's city, never a country's centre or a guessed capital. Fewer stories beat a wrong place.
- **Words:** an outlet's own headline word for word, with the quote it rests on. The second sentence is another outlet's different headline, or nothing. The button opens the story's film, else its report.
- **Care:** deaths, attacks and war are grave and get no flag; no names of private people tied to crime or death, never a minor's.
- **Places:** Protomaps discourages hotlinking its builds (https://docs.protomaps.com/basemaps/downloads, read 30 December) and names a mirror on Source Cooperative, whose terms and range requests still need checking. Bake each place once, keep it on `now-data`, reuse it, at most 2 new ones per run, drop the oldest above a size limit. A failed bake never fails the news.
- **Shot:** computed for any city, never starting inside a building or hill.
- **Page:** fresh hand-made stories first, then the job's, at most 5. The first paint must not get slower.
