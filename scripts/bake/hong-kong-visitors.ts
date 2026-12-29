// node scripts/bake/hong-kong-visitors.ts → public/scenes/hong-kong-visitors/
// The Christmas visitors film: counts from the Hong Kong Immigration Department's daily
// passenger traffic, a CSV with one row per day, control point and direction since 2021.
// It counts passenger TRIPS, not people. Terms: https://data.gov.hk/en/terms-and-conditions
// (free reuse with attribution, checked 2026-12-29). The city model is baked by place.ts.
import { z } from "zod";
import { type Evidence, Scene, SceneIndexEntry, type Source } from "../../src/scene/schema.ts";
import { validateBundle } from "../../src/scene/validate.ts";
import { fetchBytes, ROOT, readJson, writeJson } from "./lib.ts";

const CSV =
  "https://www.immd.gov.hk/opendata/eng/transport/immigration_clearance/statistics_on_daily_passenger_traffic.csv";
const DATASET =
  "https://data.gov.hk/en-data/dataset/hk-immd-set5-statistics-daily-passenger-traffic";
const HEADLINE =
  "Hong Kong records more than 540,000 visitor arrivals over Christmas weekend, up 15 per cent";
const DIR = `${ROOT}/public/scenes/hong-kong-visitors`;

export interface Row {
  /** YYYY-MM-DD */
  day: string;
  point: string;
  direction: string;
  residents: number;
  mainland: number;
  other: number;
}

export function parseTraffic(text: string): Row[] {
  const [head = "", ...lines] = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (
    !head.startsWith(
      "Date,Control Point,Arrival / Departure,Hong Kong Residents,Mainland Visitors,Other Visitors,Total",
    )
  )
    throw new Error(`the columns changed: ${head}`);
  return lines.filter(Boolean).map((line) => {
    const [date = "", point = "", direction = "", ...n] = line.split(",");
    const [residents = NaN, mainland = NaN, other = NaN, total = NaN] = n.map(Number);
    if (residents + mainland + other !== total) throw new Error(`a row doesn't add up: ${line}`);
    return {
      day: date.split("-").reverse().join("-"),
      point,
      direction,
      residents,
      mainland,
      other,
    };
  });
}

export function countTrips(rows: Row[]) {
  const span = (from: string, to: string, direction: string) =>
    rows.filter((r) => r.day >= from && r.day <= to && r.direction === direction);
  const add = (list: Row[], of: (r: Row) => number) => list.reduce((n, r) => n + of(r), 0);
  const visitors = (r: Row) => r.mainland + r.other;
  const christmas = (year: number, direction = "Arrival") =>
    span(`${year}-12-25`, `${year}-12-27`, direction);
  const points = new Map<string, number>();
  for (const r of christmas(2026)) points.set(r.point, (points.get(r.point) ?? 0) + visitors(r));
  return {
    years: [2021, 2022, 2023, 2024, 2025, 2026].map((y) => ({
      year: y,
      value: add(christmas(y), visitors),
    })),
    mainland: add(christmas(2026), (r) => r.mainland),
    other: add(christmas(2026), (r) => r.other),
    points: [...points].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]),
    residentsOut: add(christmas(2026, "Departure"), (r) => r.residents),
    weekend2025: add(span("2025-12-26", "2025-12-28", "Arrival"), visitors),
    toDate2025: add(span("2025-01-01", "2025-12-28", "Arrival"), visitors),
    toDate2026: add(span("2026-01-01", "2026-12-28", "Arrival"), visitors),
  };
}

/** The numbers read by hand on 29 December 2026. If the source revises them, stop and look. */
const CHECKED = {
  years: [565, 17_364, 307_609, 368_420, 451_340, 541_312],
  mainland: 385_072,
  other: 156_240,
  points: [121_218, 96_017, 75_829, 60_872, 55_708],
  residentsOut: 1_357_939,
  weekend2025: 469_429,
  toDate2025: 49_407_284,
  toDate2026: 54_926_417,
};

const NAMES: Record<string, string> = {
  Airport: "Airport",
  "Express Rail Link West Kowloon": "High-speed rail",
  "Lok Ma Chau Spur Line": "Lok Ma Chau Spur Line",
  "Shenzhen Bay": "Shenzhen Bay",
  "Lo Wu": "Lo Wu",
};

const DAY = "2026-12-28T00:00:00Z";
const at = (seconds: number) =>
  new Date(Date.parse(DAY) + Math.round(seconds * 1000)).toISOString().replace(".000Z", "Z");

async function main() {
  const n = countTrips(parseTraffic(new TextDecoder().decode(await fetchBytes(CSV))));
  const same = (name: string, got: unknown, want: unknown) => {
    if (JSON.stringify(got) !== JSON.stringify(want))
      throw new Error(
        `${name}: the source says ${JSON.stringify(got)}, not ${JSON.stringify(want)}`,
      );
  };
  same(
    "years",
    n.years.map((y) => y.value),
    CHECKED.years,
  );
  same(
    "points",
    n.points.slice(0, 5).map((p) => p[1]),
    CHECKED.points,
  );
  for (const k of [
    "mainland",
    "other",
    "residentsOut",
    "weekend2025",
    "toDate2025",
    "toDate2026",
  ] as const)
    same(k, n[k], CHECKED[k]);

  const retrievedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const evidence: Evidence[] = [];
  /** A sum over the CSV: the label says exactly which rows. */
  const count = (id: string, value: number, what: string) => {
    const full = `immd:${id}`;
    evidence.push({
      id: full,
      kind: "sensor",
      source: "immd",
      t: DAY,
      precision: "day",
      lon: 114.18,
      lat: 22.31,
      label: `${what}: ${value.toLocaleString("en-GB")} passenger trips (added up from the Immigration Department's daily counts)`,
      value,
      unit: "passenger trips",
      url: DATASET,
    });
    return full;
  };
  const year = new Map(
    n.years.map(({ year: y, value }) => [
      y,
      { value, id: count(`visitors-in:${y}`, value, `Visitor arrivals, 25 to 27 December ${y}`) },
    ]),
  );
  const of = (y: number) => {
    const found = year.get(y);
    if (!found) throw new Error(`no year ${y}`);
    return found;
  };
  const now = of(2026);
  const mainland = count(
    "mainland-in:2026",
    n.mainland,
    "Of these, visitors from mainland China, 25 to 27 December 2026",
  );
  const other = count("other-in:2026", n.other, "Of these, other visitors, 25 to 27 December 2026");
  const named = n.points.slice(0, 5);
  const rest = n.points.slice(5);
  const restSum = rest.reduce((a, [, v]) => a + v, 0);
  const points = named.map(([p, v]) =>
    count(
      `in:${p.toLowerCase().replaceAll(" ", "-")}`,
      v,
      `Visitor arrivals through ${p}, 25 to 27 December 2026`,
    ),
  );
  points.push(
    count(
      "in:rest",
      restSum,
      `Visitor arrivals through the other ${rest.length} control points (${rest.map(([p]) => p).join(", ")}), 25 to 27 December 2026`,
    ),
  );
  const out = count(
    "residents-out:2026",
    n.residentsOut,
    "Departures of Hong Kong residents, 25 to 27 December 2026",
  );
  const weekend = count(
    "visitors-in:2025-weekend",
    n.weekend2025,
    "Visitor arrivals, Friday to Sunday, 26 to 28 December 2025",
  );
  const ytd25 = count(
    "visitors-in:2025-to-date",
    n.toDate2025,
    "Visitor arrivals, 1 January to 28 December 2025",
  );
  const ytd26 = count(
    "visitors-in:2026-to-date",
    n.toDate2026,
    "Visitor arrivals, 1 January to 28 December 2026",
  );
  const hkfp = "hkfp:8398ea33dbc9";
  evidence.push({
    id: hkfp,
    kind: "report",
    source: "hkfp",
    t: DAY,
    precision: "day",
    lon: 114.18,
    lat: 22.31,
    label: `Hong Kong Free Press, 28 December 2026: ${HEADLINE}`,
    url: "https://hongkongfp.com/2026/12/28/hong-kong-records-more-than-540000-visitor-arrivals-over-christmas-weekend-up-15-per-cent/",
    quote: HEADLINE,
  });

  // Why there were so few in 2021. Only what the article says: when the border closed.
  const border = "wiki:covid-hong-kong:border";
  evidence.push({
    id: border,
    kind: "report",
    source: "wikipedia",
    t: DAY,
    precision: "day",
    label: "Wikipedia, COVID-19 pandemic in Hong Kong, March 2020: the border closes",
    url: "https://en.wikipedia.org/w/index.php?title=COVID-19_pandemic_in_Hong_Kong&oldid=1388828800",
    quote:
      "On 25 March, Hong Kong closed its border to all incoming non-residents arriving from overseas.",
  });

  // Every figure in a caption is worked out here, from the counts.
  const num = (v: number) => v.toLocaleString("en-GB");
  const percent = (a: number, b: number) => Math.round((a / b - 1) * 100);
  const growth = percent(now.value, of(2025).value);
  if (growth !== 20) throw new Error(`"a fifth more" is wrong: ${growth}%`);
  const perTwo = Math.round((n.residentsOut / now.value) * 2);
  if (perTwo !== 5) throw new Error(`"five trips out for every two in" is wrong: ${perTwo}`);
  const half = Math.round((n.mainland / now.value) * 100);
  const [first, second] = named;
  if (first?.[0] !== "Airport" || !second?.[0].startsWith("Express Rail"))
    throw new Error("the order of the crossings changed");

  const T = {
    city: 6.5,
    empty: 8.2,
    years: 14,
    now: 22,
    parts: 29.5,
    columns: 34,
    trips: 40.5,
    streets: 47,
    until: 59,
    end: 62,
  };
  const trip = "Each light is one trip, not one person.";
  const lon = 114.16065;
  const lat = 22.2878;
  const key = (
    s: number,
    range: number,
    heading: number,
    pitch: number,
    move: "flight" | "glide",
    x = lon,
    y = lat,
  ) => ({
    t: at(s),
    lon: x,
    lat: y,
    range,
    heading,
    pitch,
    move,
  });
  const scene = Scene.parse({
    version: 1,
    id: "hong-kong-visitors",
    title: "Hong Kong’s visitors are back",
    subtitle: "Six Christmases, counted · 28 December 2026",
    category: "daily",
    window: { start: DAY, end: at(T.end) },
    focus: at(T.city),
    timezone: "Asia/Hong_Kong",
    region: { west: 113.8, south: 22.1, east: 114.5, north: 22.6 },
    imagery: { day: "2026-12-26", nights: [] },
    layers: [
      {
        kind: "city",
        file: "data/city.json",
        from: at(T.city),
        until: at(T.until),
        lights: [
          ...[2021, 2022, 2023, 2024, 2025, 2026].map((y, i) => ({
            t: at(y === 2021 ? T.empty : y === 2026 ? T.now : T.years + (i - 1) * 2),
            show: "number",
            value: of(y).value,
            label: `${y}`,
            cites: [of(y).id],
            note: trip,
          })),
          {
            t: at(T.parts),
            show: "number",
            value: now.value,
            label: "2026",
            parts: [
              { label: "Mainland China", value: n.mainland, color: "#ffb84d" },
              { label: "Elsewhere", value: n.other, color: "#8fc4ff" },
            ],
            cites: [now.id, mainland, other],
            note: trip,
          },
          {
            t: at(T.columns),
            show: "columns",
            counted: true,
            columns: [
              ...named.map(([p, value]) => ({ label: NAMES[p] ?? p, value })),
              { label: `${rest.length} others`, value: restSum, rest: true, color: "#a9b0c0" },
            ],
            cites: points,
            note: trip,
          },
          {
            t: at(T.trips),
            show: "columns",
            counted: false,
            columns: [
              { label: "Visitors in", value: now.value, color: "#ffe2b0" },
              { label: "Residents out", value: n.residentsOut, color: "#8fc4ff" },
            ],
            cites: [now.id, out],
            note: "Columns to scale, lights not counted.",
          },
          { t: at(T.streets), show: "streets", note: trip },
        ],
      },
    ],
    camera: [
      key(0, 21e6, 0, -88, "flight", 96, 12),
      key(2.2, 13e6, 0, -84, "glide"),
      key(9.5, 9000, 180, -35, "flight"),
      // Behind the city. Seen only where the city can't be shown: high enough to be sharp.
      key(13, 420_000, 120, -62, "flight"),
      key(T.until - 0.2, 280_000, 40, -62, "glide"),
      key(T.end, 5.2e6, 0, -84, "flight"),
    ],
    pacing: [{ t: DAY, speed: 1 }],
    beats: [
      {
        t: at(1.2),
        text: `Hong Kong counted ${num(now.value)} visitor arrivals from 25 to 27 December.`,
        cites: [now.id],
      },
      {
        t: at(7.6),
        text: `At Christmas 2021 it was ${num(of(2021).value)}, in the same three days.`,
        cites: [of(2021).id],
      },
      {
        t: at(11.2),
        text: "In the pandemic’s first spring, March 2020, it had closed its border to non-residents arriving from overseas.",
        cites: [border],
      },
      {
        t: at(T.years),
        text: "Then, every Christmas, more came back.",
        cites: [2022, 2023, 2024, 2025].map((y) => of(y).id),
      },
      {
        t: at(T.now),
        text: `This Christmas: ${num(now.value)}, a fifth more than on the same dates last year.`,
        cites: [now.id, of(2025).id],
      },
      {
        t: at(25.8),
        text: `Set against last year’s Friday to Sunday, it is ${percent(now.value, n.weekend2025)}% more: the figure Hong Kong Free Press reports.`,
        cites: [hkfp, now.id, weekend],
      },
      {
        t: at(T.parts),
        text: `${half}% came from mainland China, ${100 - half}% from elsewhere.`,
        cites: [mainland, other],
      },
      {
        t: at(T.columns),
        text: `The airport took in more than any other crossing: ${num(first[1])}. High-speed rail brought ${num(second[1])}.`,
        cites: points.slice(0, 2),
      },
      {
        t: at(T.trips),
        text: `Hong Kong’s own residents made ${num(n.residentsOut)} trips out: about five for every two visitors in.`,
        cites: [out, now.id],
      },
      {
        t: at(T.streets + 0.5),
        text: `So far this year: ${(n.toDate2026 / 1e6).toFixed(1)} million visitor arrivals, ${percent(n.toDate2026, n.toDate2025)}% more than in the same days of 2025.`,
        cites: [ytd26, ytd25],
      },
    ],
    time: "story",
    spotlight: { lon: 114.18, lat: 22.31, label: "Hong Kong" },
    chapters: [{ t: DAY, title: "Hong Kong" }],
    generatedBy: { method: "hand", at: retrievedAt },
  });

  const sources: Source[] = [
    {
      id: "wikipedia",
      name: "Wikipedia: COVID-19 pandemic in Hong Kong",
      url: "https://en.wikipedia.org/wiki/COVID-19_pandemic_in_Hong_Kong",
      license: "CC BY-SA 4.0",
      attribution: "Wikipedia contributors",
      retrievedAt,
    },
    {
      id: "immd",
      name: "Statistics on Daily Passenger Traffic, Hong Kong Immigration Department",
      url: DATASET,
      license:
        "DATA.GOV.HK terms: free reuse, also commercial, with attribution (https://data.gov.hk/en/terms-and-conditions)",
      attribution: "Immigration Department, the Government of the Hong Kong SAR, DATA.GOV.HK",
      retrievedAt,
    },
    {
      id: "hkfp",
      name: "Hong Kong Free Press",
      url: "https://hongkongfp.com/",
      license: "Headline quoted with a link to the report; all rights stay with the publisher",
      attribution: "Hong Kong Free Press",
      retrievedAt: "2026-12-29T09:01:53Z",
    },
    {
      id: "openstreetmap",
      name: "OpenStreetMap, through OpenFreeMap's OpenMapTiles tiles",
      url: "https://www.openstreetmap.org/copyright",
      license: "Data: ODbL 1.0. Tile schema: OpenMapTiles, CC BY 4.0",
      attribution: "OpenFreeMap © OpenMapTiles, data from OpenStreetMap contributors",
      retrievedAt: "2026-12-29T17:00:00Z",
    },
    {
      id: "terrain-tiles",
      name: "Terrain Tiles (Tilezen joerd, AWS Open Data)",
      url: "https://registry.opendata.aws/terrain-tiles/",
      license:
        "Per source, redistributable with attribution (https://github.com/tilezen/joerd/blob/master/docs/attribution.md)",
      attribution:
        "Terrain: SRTM, GMTED2010 and 3DEP courtesy of the U.S. Geological Survey; ETOPO1, NOAA; and the regional sources credited by Tilezen joerd",
      retrievedAt: "2026-12-29T17:00:00Z",
    },
  ];
  const errors = validateBundle({ scene, evidence, sources });
  if (errors.length) throw new Error(errors.join("\n"));
  await writeJson(`${DIR}/evidence.json`, evidence);
  await writeJson(`${DIR}/sources.json`, sources);
  await writeJson(`${DIR}/scene.json`, scene);
  const file = `${ROOT}/public/scenes/index.json`;
  const index = z.array(SceneIndexEntry).parse(await readJson(file));
  await writeJson(
    file,
    index.map((e) =>
      e.id === scene.id ? { ...e, title: scene.title, subtitle: scene.subtitle } : e,
    ),
  );
  console.log(`✓ ${scene.id}: ${scene.beats.length} captions, ${evidence.length} evidence items`);
}

if (import.meta.main) await main();
