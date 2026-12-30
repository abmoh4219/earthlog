// node scripts/bake/kilauea.ts → public/scenes/kilauea-59/
// 59 lava fountains of one eruption, by the Hawaiian Volcano Observatory (U.S. Geological Survey,
// public domain). Heights: the table "Eruptive episodes" at usgs.gov/volcanoes/kilauea/science/
// eruption-information, read by hand on 29 December 2026 (the site refuses scripts), approximate.
// Number 59 is the exception: the daily update of 29 December corrects it from 200 to 270 metres.
// The ground is AWS Terrain Tiles, zoom 14; it may be older than the newest parts of the crater.
import { z } from "zod";
import { captionSeconds } from "../../src/scene/pace.ts";
import { type Evidence, Scene, SceneIndexEntry, type Source } from "../../src/scene/schema.ts";
import { validateBundle } from "../../src/scene/validate.ts";
import { lastLanding } from "../../src/world/fountains.ts";
import { ROOT, readJson, writeJson } from "./lib.ts";

const DIR = `${ROOT}/public/scenes/kilauea-59`;
const TABLE = "https://www.usgs.gov/volcanoes/kilauea/science/eruption-information";
const NOTICE = (t: string) =>
  `https://volcanoes.usgs.gov/hans-public/notice/DOI-USGS-HVO-${t}+00:00`;

/** Number, day in Hawaii, highest fountain in metres. */
export const EPISODES: [n: number, day: string, metres: number][] = [
  [1, "2024-12-23", 158],
  [2, "2024-12-24", 95],
  [3, "2024-12-26", 86],
  [4, "2025-01-15", 95],
  [5, "2025-01-22", 41],
  [6, "2025-01-24", 70],
  [7, "2025-01-27", 89],
  [8, "2025-02-03", 114],
  [9, "2025-02-11", 135],
  [10, "2025-02-19", 146],
  [11, "2025-02-25", 157],
  [12, "2025-03-04", 176],
  [13, "2025-03-11", 215],
  [14, "2025-03-19", 225],
  [15, "2025-03-25", 322],
  [16, "2025-03-31", 326],
  [17, "2025-04-07", 73],
  [18, "2025-04-22", 266],
  [19, "2025-05-01", 126],
  [20, "2025-05-06", 153],
  [21, "2025-05-11", 217],
  [22, "2025-05-16", 276],
  [23, "2025-05-25", 345],
  [24, "2025-06-04", 364],
  [25, "2025-06-11", 350],
  [26, "2025-06-20", 371],
  [27, "2025-06-29", 332],
  [28, "2025-07-09", 321],
  [29, "2025-07-20", 63],
  [30, "2025-08-06", 52],
  [31, "2025-08-22", 88],
  [32, "2025-09-02", 101],
  [33, "2025-09-19", 249],
  [34, "2025-10-01", 383],
  [35, "2025-10-17", 479],
  [36, "2025-11-09", 386],
  [37, "2025-11-25", 174],
  [38, "2025-12-06", 384],
  [39, "2025-12-23", 407],
  [40, "2026-01-12", 250],
  [41, "2026-01-24", 450],
  [42, "2026-02-15", 400],
  [43, "2026-03-10", 540],
  [44, "2026-04-09", 240],
  [45, "2026-04-23", 265],
  [46, "2026-05-05", 200],
  [47, "2026-05-14", 200],
  [48, "2026-06-01", 200],
  [49, "2026-06-14", 210],
  [50, "2026-06-27", 300],
  [51, "2026-07-15", 290],
  [52, "2026-07-28", 150],
  [53, "2026-08-12", 150],
  [54, "2026-08-25", 150],
  [55, "2026-10-17", 220],
  [56, "2026-11-05", 200],
  [57, "2026-11-23", 200],
  [58, "2026-12-13", 150],
  [59, "2026-12-28", 270],
];

const DAY = "2026-12-28T00:00:00Z";
const at = (s: number) =>
  new Date(Date.parse(DAY) + Math.round(s * 1000)).toISOString().replace(".000Z", "Z");

async function main() {
  const lon = -155.279;
  const lat = 19.4075;
  const evidence: Evidence[] = EPISODES.map(([n, day, metres]) => ({
    id: `usgs:kilauea:${n}`,
    kind: "sensor",
    source: "usgs-hvo",
    t: DAY,
    precision: "day",
    label:
      n === 59
        ? `Episode 59, ${day}: highest fountain about ${metres} metres (corrected on 29 December from 200)`
        : `Episode ${n}, ${day}: highest fountain about ${metres} metres`,
    value: metres,
    unit: "metres",
    url: n === 59 ? NOTICE("2026-12-29T18:43:47") : TABLE,
  }));
  const report = (
    id: string,
    source: string,
    label: string,
    url: string,
    quote: string,
    value?: number,
  ) => {
    evidence.push({
      id,
      kind: "report",
      source,
      t: DAY,
      precision: "day",
      label,
      url,
      quote,
      ...(value === undefined ? {} : { value }),
    });
    return id;
  };
  const status = NOTICE("2026-12-28T18:46:03");
  const update = NOTICE("2026-12-29T18:43:47");
  const hvo = "usgs-hvo";
  const closed = report(
    "usgs:closed",
    hvo,
    "HVO daily update, 29 December 2026: where it erupts",
    update,
    "Eruptive activity since December 2024 has been occurring within a closed area of Hawai'i Volcanoes National Park.",
  );
  const shortest = report(
    "usgs:shortest",
    hvo,
    "HVO daily update, 29 December 2026: how short it was",
    update,
    "this is the shortest fountain duration of the ongoing eruptions.",
  );
  const hours = report(
    "usgs:hours",
    hvo,
    "HVO status report, 28 December 2026: how long it lasted",
    status,
    "after 2 hours of continuous lava fountaining from the southwest vent.",
  );
  const rate = report(
    "usgs:rate",
    hvo,
    "HVO status report, 28 December 2026: how fast it poured",
    status,
    "The instantaneous effusion rate from the southwest vent peaked at about 2,060 cubic yards (1,580 cubic meters) per second, making this the highest peak effusion rate fountain episode of this eruption.",
  );
  const floor = report(
    "usgs:floor",
    hvo,
    "HVO status report, 28 December 2026: the crater floor",
    status,
    "covered about 60-70% of the Halemaʻumaʻu crater floor.",
  );
  const next = report(
    "usgs:next",
    hvo,
    "HVO daily update, 29 December 2026: what comes next",
    update,
    "another lava fountaining episode is likely in the coming weeks.",
  );
  const paused = report(
    "usgs:pauses",
    hvo,
    "HVO daily update, 29 December 2026: fountains and pauses",
    update,
    "Lava fountaining episodes generally last less than 12 hours and are separated by pauses of two or more weeks.",
  );
  const tower = report(
    "wiki:eiffel-tower",
    "wikipedia",
    "Wikipedia, Eiffel Tower: its height",
    "https://en.wikipedia.org/w/index.php?title=Eiffel_Tower&oldid=1393792881",
    "The tower is 330 metres (1,083 ft) tall, about the same height as an 81-storey building, and the tallest structure in Paris.",
    330,
  );
  const e = (n: number) => `usgs:kilauea:${n}`;
  const all = EPISODES.map(([n]) => e(n));
  const metres = (n: number) => EPISODES.find(([k]) => k === n)?.[2] ?? Number.NaN;
  const top = EPISODES.reduce((a, b) => (b[2] > a[2] ? b : a));
  if (top[0] !== 43) throw new Error("another one is the tallest now: rewrite the caption");

  // One idea a line. Each stays as long as it takes to read, and the film is cut to that.
  const lines = {
    open: { text: "In Hawaii, one volcano keeps starting again.", cites: [paused], least: 5.2 },
    crater: {
      text: "This is Kīlauea. Its crater is closed to visitors.",
      cites: [closed],
      least: 8,
    },
    first: {
      text: `On 23 December 2024 lava burst out, up to ${metres(1)} metres high.`,
      cites: [e(1)],
      least: 0,
    },
    stopped: { text: "By the afternoon it had stopped.", cites: [e(1), paused], least: 5 },
    back: { text: "The next morning it was back.", cites: [e(2)], least: 5.5 },
    again: { text: "And again. And again.", cites: all.slice(2, 58), least: 7.5 },
    row: {
      text: "Every fountain stands here at its measured height.",
      cites: all.slice(0, 58),
      least: 0,
    },
    tallest: {
      text: `The tallest, in March 2026, reached ${top[2]} metres. The Eiffel Tower is 330.`,
      cites: [e(43), tower],
      least: 0,
    },
    last: {
      text: `On 28 December came number 59: ${metres(59)} metres, and over in two hours.`,
      cites: [e(59), hours],
      least: 0,
    },
    fast: {
      text: "None was shorter, and none poured so fast: 1,580 cubic metres a second.",
      cites: [shortest, rate],
      least: 0,
    },
    floor: { text: "It covered more than half of the crater floor.", cites: [floor], least: 0 },
    quiet: {
      text: "Now it is quiet. Number 60 is likely in the coming weeks.",
      cites: [next],
      least: 8,
    },
  };
  type Line = keyof typeof lines;
  const T = {} as Record<Line, number>;
  let clock = 0.6;
  for (const k of Object.keys(lines) as Line[]) {
    T[k] = clock;
    clock += Math.ceil(Math.max(lines[k].least, captionSeconds(lines[k].text)) * 10 + 0.5) / 10;
  }
  const world = T.crater + 3.4;
  const until = clock;
  const end = until + 1.6;
  // "It had stopped" is said while the last lava falls: the jet ends just before.
  const stop = T.stopped + 4 - lastLanding(metres(1));
  const key = (
    s: number,
    range: number,
    heading: number,
    pitch: number,
    move: "flight" | "glide",
    x = lon,
    y = lat,
  ) => ({ t: at(s), lon: x, lat: y, range, heading, pitch, move });

  const scene = Scene.parse({
    version: 1,
    id: "kilauea-59",
    title: "Kīlauea, number 59",
    subtitle: "One eruption, 59 fountains · 28 December 2026",
    category: "nature",
    window: { start: DAY, end: at(end) },
    focus: at(world),
    timezone: "Pacific/Honolulu",
    region: { west: -156.2, south: 18.8, east: -154.7, north: 20.3 },
    imagery: { day: "2026-12-28", nights: [] },
    layers: [
      {
        kind: "fountains",
        file: "data/fountains.json",
        from: at(world),
        until: at(until),
        fountains: {
          row: EPISODES.map(([n, day, m]) => ({ n, day, metres: m, cites: [e(n)] })),
          note: "To scale. In life, never side by side.",
          steps: [
            { t: at(T.first - 2.6), show: "play", first: 1, last: 1, until: at(T.first - 2.6) },
            { t: at(stop), show: "stop" },
            { t: at(T.back - 0.6), show: "play", first: 2, last: 2, until: at(T.back - 0.6) },
            { t: at(T.again), show: "play", first: 3, last: 58, until: at(T.row + 0.5) },
            {
              t: at(T.tallest),
              show: "measure",
              n: 43,
              until: at(T.last),
              line: { label: "Eiffel Tower", metres: 330, cites: [tower] },
            },
            { t: at(T.last), show: "last", n: 59 },
            { t: at(T.quiet - 2), show: "stop" },
          ],
        },
      },
    ],
    camera: [
      key(0, 19e6, 0, -88, "flight", -112, 28),
      key(2.4, 6.2e6, 0, -80, "flight", -98.5, 39),
      key(4.9, 5.6e6, 0, -78, "glide", -99.5, 38.8),
      key(world + 1.4, 26_000, -20, -48, "flight"),
      // Behind the crater. Seen only where the 3D can't be shown.
      key(world + 5, 240_000, 10, -60, "flight"),
      key(until - 0.2, 200_000, 40, -58, "glide"),
      key(end, 3.2e6, 0, -80, "flight"),
    ],
    pacing: [{ t: DAY, speed: 1 }],
    beats: (Object.keys(lines) as Line[]).map((k) => ({
      t: at(T[k]),
      text: lines[k].text,
      cites: lines[k].cites,
    })),
    time: "story",
    spotlight: { country: "US", lon, lat, label: "Kīlauea" },
    chapters: [{ t: DAY, title: "Hawaii" }],
    generatedBy: { method: "claude", at: "2026-12-30T07:30:00Z" },
  });
  const sources: Source[] = [
    {
      id: hvo,
      name: "Hawaiian Volcano Observatory, U.S. Geological Survey",
      url: "https://www.usgs.gov/volcanoes/kilauea/volcano-updates",
      license: "Public domain (U.S. Government work); credit requested",
      attribution: "Hawaiian Volcano Observatory, U.S. Geological Survey",
      retrievedAt: "2026-12-30T07:25:00Z",
    },
    {
      id: "wikipedia",
      name: "Wikipedia: Eiffel Tower",
      url: "https://en.wikipedia.org/wiki/Eiffel_Tower",
      license: "CC BY-SA 4.0",
      attribution: "Wikipedia contributors",
      retrievedAt: "2026-12-30T07:25:00Z",
    },
    {
      id: "terrain-tiles",
      name: "Terrain Tiles (Tilezen joerd, AWS Open Data)",
      url: "https://registry.opendata.aws/terrain-tiles/",
      license:
        "Per source, redistributable with attribution (https://github.com/tilezen/joerd/blob/master/docs/attribution.md)",
      attribution: "Terrain: SRTM, GMTED2010 and 3DEP courtesy of the U.S. Geological Survey",
      retrievedAt: "2026-12-29T18:20:00Z",
    },
  ];
  const errors = validateBundle({ scene, evidence, sources });
  if (errors.length) throw new Error(errors.join("\n"));
  await writeJson(`${DIR}/data/fountains.json`, {
    kind: "fountains",
    place: "Kīlauea",
    lon,
    lat,
    model: "/scenes/kilauea-59/data/fountains-model.json",
  });
  await writeJson(`${DIR}/evidence.json`, evidence);
  await writeJson(`${DIR}/sources.json`, sources);
  await writeJson(`${DIR}/scene.json`, scene);
  const file = `${ROOT}/public/scenes/index.json`;
  const index = z.array(SceneIndexEntry).parse(await readJson(file));
  const { id, title, subtitle, category } = scene;
  const entry = { id, title, subtitle, category, date: "2026-12-28", listed: false };
  const after = index.findIndex((x) => x.id === "hong-kong-visitors");
  await writeJson(
    file,
    index.some((x) => x.id === id)
      ? index.map((x) => (x.id === id ? { ...entry, listed: x.listed } : x))
      : index.toSpliced(after + 1, 0, entry),
  );
  console.log(
    `✓ ${id}: ${scene.beats.length} captions, ${evidence.length} evidence items, ${end.toFixed(1)} s`,
  );
}

if (import.meta.main) await main();
