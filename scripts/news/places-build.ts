// node scripts/news/places-build.ts
// Builds scripts/news/places.json, the gazetteer that puts headlines on the map:
// - cities: Natural Earth 10m populated places (public domain), 100k+ people or a capital;
// - regions that are not cities (Gaza Strip, Darfur, Crimea, US states…): coordinates from
//   their Wikipedia articles' primary coordinates (prop=coordinates), never typed by hand;
// - states: first-level states and provinces, Natural Earth 10m admin-1 (public domain);
// - towns: cities of 100k+ people Natural Earth lacks (Leverkusen), from Wikidata (CC0).
// States and towns are only read where a headline says "in …" or names their country too
// (place.ts, where): so many names would otherwise match people, companies and plain words.
// Run again only to change the lists; the output is committed and read by scripts/news.
import { join } from "node:path";
import { z } from "zod";
import { countryAt } from "../../src/scene/geo.ts";
import { Country } from "../../src/scene/schema.ts";
import { fetchBytes, fetchJson, ROOT, readJson, writeJson } from "../bake/lib.ts";
import { fetchCoordinates } from "../bake/wikinews.ts";

const NE =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places.geojson";
const NE_STATES =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson";
/** Cities of 100k+ people with an English name (Wikidata, CC0): one query, cached. */
const TOWNS_QUERY = `SELECT ?item ?name ?iso (SAMPLE(?c) AS ?coord) (MAX(?p) AS ?pop) WHERE {
  ?item wdt:P1082 ?p . FILTER(?p >= 100000)
  ?item wdt:P1566 [] ; wdt:P625 ?c ; wdt:P17 ?country . ?country wdt:P297 ?iso .
  ?item wdt:P31/wdt:P279* wd:Q515 ; rdfs:label ?name . FILTER(LANG(?name) = "en")
} GROUP BY ?item ?name ?iso`;

/**
 * City names that are also everyday words or common first names in English headlines:
 * matching them would put stories in the wrong place ("Nice weather", "Jackson says").
 */
const AMBIGUOUS = new Set([
  "Mobile",
  "Reading",
  "Nice",
  "Split",
  "Bath",
  "Male",
  "Victoria",
  "Hamilton",
  "Jackson",
  "Lincoln",
  "Austin",
  "Charlotte",
  "Marion",
  "Of",
  "Orange",
  "Mesa",
  "Columbia",
  "Independence",
  "Concord",
  "Surprise",
  "Federal",
  "Union",
  "March",
  "Sale",
  "Kent",
  "Florida",
  "Mercedes",
  "Leon",
  "Bristol",
  "Laval",
  "Gary",
  "Eugene",
  "Lafayette",
  // "Man held over …", "Man City".
  "Man",
]);

/** The same for states and Wikidata's towns, far more names: what is also a word is left out. */
const ALSO_WORDS = new Set([
  ...AMBIGUOUS,
  "Van",
  "Hail",
  "Hue",
  "Mary",
  "Springs",
  "Tours",
  "Oral",
  "Mascara",
  "Bo",
  "Dali",
  "Bade",
  "Same",
  "Best",
  "Most",
  "Bar",
  "Bay",
  "Central",
  "Capital",
  "Coast",
  "Delta",
  "Down",
  "East",
  "Eastern",
  "Free",
  "Gulf",
  "Highland",
  "Lakes",
  "Lot",
  "Maritime",
  "Meta",
  "Midlands",
  "Mono",
  "Mountain",
  "North",
  "Northern",
  "Northeastern",
  "Northwest",
  "Northwestern",
  "Oriental",
  "Plateau",
  "Plateaux",
  "Pool",
  "Rivers",
  "Smith's",
  "Antique",
  "Ascension",
  "Balsas",
  "Bimbo",
  "Bong",
  "Brusque",
  "Cascade",
  "Centennial",
  "Centurion",
  "Chandler",
  "Chin",
  "Corona",
  "Encamp",
  "Erode",
  "Garland",
  "Littoral",
  "Mesquite",
  "Metro",
  "Midland",
  "Pest",
  "Pita",
  "Tartar",
  "Var",
  "Warren",
  "Washington",
  "Westminster",
  "South",
  "Southern",
  "Southwest",
  "Unity",
  "West",
  "Western",
]);

/** Spellings headlines use where the map's own names go wrong. */
const SPELLINGS: Record<string, string> = {
  Taizz: "Taiz",
  "Al Hudaydah": "Hodeidah",
  Mazatlán: "Mazatlán",
};

/** Not cities: places the news names by region. Wikipedia titles. */
const REGIONS = [
  "Gaza City",
  "Rafah",
  "Khan Yunis",
  "Jenin",
  "Bethlehem",
  "Gaza Strip",
  "West Bank",
  "East Jerusalem",
  "Golan Heights",
  "Galmudug",
  "Crimea",
  "Donbas",
  "Donetsk Oblast",
  "Luhansk Oblast",
  "Zaporizhzhia Oblast",
  "Kherson Oblast",
  "Kursk Oblast",
  "Darfur",
  "Kordofan",
  "Tigray Region",
  "Amhara Region",
  "Oromia",
  "Kashmir",
  "Jammu and Kashmir (union territory)",
  "Balochistan, Pakistan",
  "Khyber Pakhtunkhwa",
  "Xinjiang",
  "Tibet Autonomous Region",
  "Rakhine State",
  "Shan State",
  "Mindanao",
  "Kurdistan Region",
  "Idlib Governorate",
  "Nagorno-Karabakh",
  "Transnistria",
  "Abkhazia",
  "South Ossetia",
  "Somaliland",
  "Puntland",
  "North Kivu",
  "South Kivu",
  "Ituri Province",
  "Cabo Delgado Province",
  "Borno State",
  "Sahel",
  "Catalonia",
  "Basque Country (autonomous community)",
  "Scotland",
  "Wales",
  "Northern Ireland",
  "England",
  "Sicily",
  "Sardinia",
  "Corsica",
  "Canary Islands",
  "Balearic Islands",
  "Greenland",
  "Hawaii",
  "Alaska",
  "Puerto Rico",
  "Gulf of Mexico",
  "Red Sea",
  "Black Sea",
  "South China Sea",
  "Strait of Hormuz",
  "Taiwan Strait",
  "Persian Gulf",
  "Mediterranean Sea",
  "English Channel",
  "Arctic",
  "Antarctica",
  "Amazon rainforest",
  "Siberia",
  "Patagonia",
  "Bavaria",
  "Quebec",
  "Ontario",
  "British Columbia",
  "Alberta",
  "New South Wales",
  "Victoria (state)",
  "Queensland",
  "Western Australia",
  "Tasmania",
  "Punjab, India",
  "Kerala",
  "Tamil Nadu",
  "Maharashtra",
  "Uttar Pradesh",
  "West Bengal",
  "Manipur",
  "Assam",
  "Gujarat",
  "Karnataka",
  "Bihar",
  "California",
  "Texas",
  "Florida",
  "New York (state)",
  "Illinois",
  "Pennsylvania",
  "Ohio",
  "Michigan",
  "North Carolina",
  "Arizona",
  "Nevada",
  "Wisconsin",
  "Minnesota",
  "Colorado",
  "Louisiana",
  "Tennessee",
  "Virginia",
  "New Jersey",
  "Massachusetts",
  "Oregon",
  "Utah",
  "Kentucky",
  "Alabama",
  "Mississippi",
  "South Carolina",
  "Missouri",
  "Indiana",
  "Iowa",
  "Oklahoma",
  "Kansas",
  "Nebraska",
  "Arkansas",
  "Connecticut",
  "Maryland",
  "Maine",
  "Vermont",
  "New Hampshire",
  "Montana",
  "Idaho",
  "Wyoming",
  "New Mexico",
  "North Dakota",
  "South Dakota",
  "West Virginia",
  "Delaware",
  "Rhode Island",
];

/**
 * Places whose sovereignty is disputed: no country is attached, so no headline is ever placed
 * "in" one side's country by our map data (Natural Earth draws de facto control lines).
 */
const DISPUTED = new Set([
  "Gaza City",
  "Rafah",
  "Khan Yunis",
  "Jenin",
  "Bethlehem",
  "Gaza Strip",
  "West Bank",
  "East Jerusalem",
  "Golan Heights",
  "Crimea",
  "Donbas",
  "Donetsk Oblast",
  "Luhansk Oblast",
  "Zaporizhzhia Oblast",
  "Kherson Oblast",
  "Kashmir",
  "Jammu and Kashmir (union territory)",
  "Nagorno-Karabakh",
  "Transnistria",
  "Abkhazia",
  "South Ossetia",
  "Somaliland",
]);
/** The same, under the names Natural Earth's states use. */
const DISPUTED_STATES =
  /^(Jammu and Kashmir|Ladakh|Azad Kashmir|Gilgit|Northern Areas|Crimea|Sevastopol|Donetsk|Luhansk|Zaporizhzhia|Kherson|Western Sahara|Laâyoune|Dakhla|Quneitra)/;

const NeFeature = z.object({
  properties: z.object({
    name: z.string(),
    nameascii: z.string().nullable().optional(),
    name_en: z.string().nullable().optional(),
    adm0cap: z.number().nullable().optional(),
    iso_a2: z.string().nullable().optional(),
    pop_max: z.number().nullable().optional(),
    latitude: z.number(),
    longitude: z.number(),
  }),
});

const round = (v: number) => Math.round(v * 100) / 100;

const State = z.object({
  properties: z.object({
    name: z.string().nullable(),
    name_en: z.string().nullable().optional(),
    type_en: z.string().nullable().optional(),
    iso_a2: z.string().nullable().optional(),
    latitude: z.number(),
    longitude: z.number(),
  }),
});
const Town = z.object({
  name: z.object({ value: z.string() }),
  iso: z.object({ value: z.string() }),
  coord: z.object({ value: z.string() }),
  pop: z.object({ value: z.string() }),
});

const fold = (n: string) =>
  n
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .toLowerCase();
/** Letters to change to turn one name into the other. */
function edits(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(
        Math.min(
          (row[j] ?? 0) + 1,
          (next[j - 1] ?? 0) + 1,
          (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
        ),
      );
    row = next;
  }
  return row[b.length] ?? 0;
}
const near = (a: readonly [number, number], b: readonly [number, number], deg: number) =>
  Math.abs(a[0] - b[0]) < deg && Math.abs(a[1] - b[1]) < deg;

const raw: unknown = JSON.parse(new TextDecoder().decode(await fetchBytes(NE)));
// The full file writes most of its keys in capitals, the translated names not.
const lower = (raw as { features: { properties: Record<string, unknown> }[] }).features.map(
  (f) => ({
    properties: Object.fromEntries(
      Object.entries(f.properties).map(([k, v]) => [k.toLowerCase(), v]),
    ),
  }),
);
const features = z.array(NeFeature).parse(lower);
const answer = await fetchJson(
  `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(TOWNS_QUERY)}`,
);
/** Wikidata's cities, their labels without the office words ("City of Ekurhuleni … Municipality"). */
const wikidata = z
  .object({ results: z.object({ bindings: z.array(Town) }) })
  .parse(answer)
  .results.bindings.flatMap((b) => {
    const at = /^Point\((\S+) (\S+)\)$/.exec(b.coord.value);
    const name = b.name.value
      .replace(/^City of /, "")
      .replace(
        /(?: (?:Metropolitan|Local|District))? (?:Municipality|City|Town|District|County)$/i,
        "",
      )
      .trim();
    const iso = b.iso.value;
    return at
      ? [{ name, iso, lon: +(at[1] ?? 0), lat: +(at[2] ?? 0), pop: Number(b.pop.value) }]
      : [];
  });
const agreed = new Map<string, (readonly [number, number])[]>();
for (const t of wikidata)
  agreed.set(fold(t.name), [...(agreed.get(fold(t.name)) ?? []), [t.lon, t.lat]]);

const cities = features
  .map((f) => f.properties)
  .filter((p) => (p.pop_max ?? 0) >= 100_000 || p.adm0cap === 1)
  .filter((p) => !AMBIGUOUS.has(p.name) && !AMBIGUOUS.has(p.nameascii ?? ""))
  .map((p) => {
    const alt = new Set<string>();
    if (p.nameascii && p.nameascii !== p.name) alt.add(p.nameascii);
    // namealt is not used: it mixes in neighbouring towns (Goma's lists Gisenyi, in Rwanda).
    // The English name is the one headlines use ("Taiz", where the map says "Taizz"), but some
    // of the map's are another town's (Cuttack's is "Pochinki"): Wikidata must know that name
    // there too, or it must be a spelling of the first.
    const en = SPELLINGS[p.name] ?? p.name_en;
    const here = [p.longitude, p.latitude] as const;
    const knownThere = (n: string) => (agreed.get(fold(n)) ?? []).some((c) => near(c, here, 0.3));
    const english =
      SPELLINGS[p.name] && SPELLINGS[p.name] !== p.name
        ? en
        : en &&
            !SPELLINGS[p.name] &&
            fold(en) !== fold(p.name) &&
            fold(en) !== `${fold(p.name)}city` &&
            !AMBIGUOUS.has(en) &&
            !/ (governorate|County|Town|Territory)$|^Campament/.test(en) &&
            !knownThere(p.name) &&
            (knownThere(en) || edits(fold(en), fold(p.name)) <= 1)
          ? en
          : undefined;
    if (english) alt.add(p.name);
    const iso = p.iso_a2 && /^[A-Z]{2}$/.test(p.iso_a2) ? p.iso_a2 : null;
    alt.delete(english ?? p.name);
    return [
      english ?? p.name,
      [...alt],
      round(p.longitude),
      round(p.latitude),
      iso,
      p.pop_max ?? 0,
    ] as const;
  })
  .sort((a, b) => b[5] - a[5]);

const countries = z
  .array(Country)
  .parse(await readJson(join(ROOT, "public", "geo", "countries.json")));
const coords = await fetchCoordinates(REGIONS);
const regions = REGIONS.flatMap((title) => {
  const c = coords.get(title);
  if (!c) {
    console.warn(`  no coordinates for ${title}`);
    return [];
  }
  const name = title.replace(/\s*\([^)]*\)$/, "").replace(/, (Pakistan|India)$/, "");
  // The country the point falls in (seas and Antarctica fall in none; disputed places none).
  const country = DISPUTED.has(title) ? null : (countryAt(c.lon, c.lat, countries)?.code ?? null);
  return [[name, round(c.lon), round(c.lat), country] as const];
});

/** First-level divisions that are towns, boroughs or parishes, not what "in <state>" means. */
const TOWN_SIZED =
  /commune|municipality|parish|borough|city|town|quarter|atoll|unitary|statistical|commissiary/i;
/** "Ebonyi State" is "Ebonyi" in a headline; "Northern Province" stays whole. */
const plain = (n: string) => {
  const short = n
    .replace(/^Republic of /, "")
    .replace(
      /\s+(State|Province|Region|Governorate|Oblast|County|Department|Prefecture|District|Voivodeship|Division|Krai)$/,
      "",
    )
    .trim();
  return ALSO_WORDS.has(short) ? n : short;
};
const cityNames = new Set(cities.flatMap((c) => [c[0], ...c[1]].map((n) => `${c[4]}:${fold(n)}`)));
const states = z
  .object({ features: z.array(State) })
  .parse(JSON.parse(new TextDecoder().decode(await fetchBytes(NE_STATES))))
  .features.map((f) => f.properties)
  .flatMap((p) => {
    const iso = p.iso_a2 && /^[A-Z]{2}$/.test(p.iso_a2) ? p.iso_a2 : null;
    const name = plain(p.name_en || p.name || "");
    if (!iso || name.length < 3 || ALSO_WORDS.has(name) || TOWN_SIZED.test(p.type_en ?? ""))
      return [];
    // Listed by hand above, or a city's name too ("in Lagos" is the city).
    if (regions.some((r) => fold(r[0]) === fold(name) && (r[3] === iso || r[3] === null)))
      return [];
    if (DISPUTED_STATES.test(name) || cityNames.has(`${iso}:${fold(name)}`)) return [];
    return [[name, round(p.longitude), round(p.latitude), iso] as const];
  })
  .sort((a, b) => a[3].localeCompare(b[3]) || a[0].localeCompare(b[0]));

const known = new Map<string, (readonly [number, number])[]>();
for (const c of cities)
  for (const n of [c[0], ...c[1]])
    known.set(fold(n), [...(known.get(fold(n)) ?? []), [c[2], c[3]]]);
const towns = wikidata
  .flatMap((t) => {
    if (regions.some((r) => fold(r[0]) === fold(t.name))) return [];
    if (t.name.length < 4 || ALSO_WORDS.has(t.name) || /[\d,(]/.test(t.name)) return [];
    const at = [round(t.lon), round(t.lat)] as const;
    if ((known.get(fold(t.name)) ?? []).some((c) => near(c, at, 0.5))) return [];
    // Wikidata and the map must agree on the country, or the town is in dispute: left out.
    const on = countryAt(at[0], at[1], countries)?.code;
    if (on && on !== t.iso && countries.some((c) => c.code === t.iso)) return [];
    known.set(fold(t.name), [...(known.get(fold(t.name)) ?? []), at]);
    return [[t.name, ...at, t.iso, Math.round(t.pop)] as const];
  })
  .sort((a, b) => b[4] - a[4] || a[0].localeCompare(b[0]));

const bytes = await writeJson(
  join(ROOT, "scripts", "news", "places.json"),
  {
    source: {
      cities: "Natural Earth 10m populated places v5.1.2 (public domain)",
      regions: "Wikipedia article coordinates (prop=coordinates)",
      states: "Natural Earth 10m admin-1 states and provinces v5.1.2 (public domain)",
      towns: "Wikidata, cities of 100,000 people or more (CC0)",
    },
    cities,
    regions,
    states,
    towns,
  },
  false,
);
console.log(
  `✓ ${cities.length} cities, ${regions.length} regions, ${states.length} states, ${towns.length} towns → scripts/news/places.json (${(bytes / 1024).toFixed(0)} KB)`,
);
