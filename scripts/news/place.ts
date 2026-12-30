// Where a story happened, from the place names its headlines use. Pure, given the gazetteer
// (scripts/news/places.json) and the country shapes. Honest by construction: it only places
// a story where a headline names the place, and says whether that was a city or a country.
import type { ClusterPlace } from "../../src/scene/headlines.ts";
import type { Country } from "../../src/scene/schema.ts";
import type { Topic } from "../../src/scene/topics.ts";
import { COUNTRY_NAMES, DEMONYMS } from "./demonyms.ts";
import { isTitleCase } from "./text.ts";

export interface Gazetteer {
  cities: (readonly [string, readonly string[], number, number, string | null, number])[];
  regions: (readonly [string, number, number, string | null])[];
  /** First-level states and provinces, and cities Natural Earth lacks: read by `where` only. */
  states?: (readonly [string, number, number, string])[];
  towns?: (readonly [string, number, number, string, number])[];
}

/** Short names headlines use for regions in the gazetteer. */
const REGION_ALIASES: Record<string, string> = {
  Gaza: "Gaza Strip",
  "Occupied West Bank": "West Bank",
  Hormuz: "Strait of Hormuz",
  Donetsk: "Donetsk Oblast",
  Luhansk: "Luhansk Oblast",
  Zaporizhzhia: "Zaporizhzhia Oblast",
  Tigray: "Tigray Region",
  Amhara: "Amhara Region",
  Rakhine: "Rakhine State",
  Idlib: "Idlib Governorate",
  Balochistan: "Balochistan",
  "New York State": "New York",
  Kurdistan: "Kurdistan Region",
};

export interface Entry {
  kind: "city" | "region" | "country";
  name: string;
  lon: number;
  lat: number;
  country?: string;
  pop: number;
  /** Demonyms count less than names ("American tourist dies in Thailand" is in Thailand). */
  weak?: boolean;
}

// ---- Where it happened (Placer.where) --------------------------------------------------------
// A headline names many places: who acted, who is blamed, what it is about, a club, a company.
// Only a few of those are where the event happened, and a headline shows which by the words
// around the name. A name none of these rules knows stays unread: no place beats a wrong one.

/** A place that may be the scene, with the other places that share its name. */
interface Candidate extends Entry {
  /** States and Wikidata towns: many names, so read with more care. */
  minor?: boolean;
  demonym?: "adjective" | "people";
}
interface Clue {
  found: Candidate[];
  /** The scene ("in Taiz"), or only the country whose own affair it is ("Kenya declares…"). */
  scene: boolean;
  weight: number;
}

const set = (words: string) => new Set(words.split(/\s+/).filter(Boolean));

/** Pages that follow a whole war or day, not one event. */
const LIVE_PAGE =
  /^\W*[\p{L} ]+ (Daily|Briefing|Newsletter):|\blive\s*:|^\W*live\b|\bLIVE\b|[–-]\s*live$|as it happened$/iu;

/** Told of many countries at once. */
const EVERYWHERE = /\b(?:worldwide|world-wide|(?:around|across) the (?:world|globe))\b/i;

/** What happens "on" them happens there. */
const ISLANDS = set(
  "Hawaii Maui Crete Sicily Sardinia Corsica Bali Lesbos Rhodes Tasmania Zanzibar",
);

/** What comes before the scene. */
const AT = set(
  "in at near off outside inside across throughout around within into visits enters entered hometown",
);
const HITS = set(
  `hit hits pound pounds pounded rock rocks rocked batter batters battered devastate devastates
  strike strikes struck attack attacks attacked bomb bombs bombed shell shells shelled invade
  invades invaded engulf engulfs grip grips damage
  damages damaged destroy destroys destroyed shake shakes shook jolt jolts ravage ravages`,
);
/** "strikes on Cuba": what lands on a place. */
const LANDS_ON = set(
  "strike strikes airstrike airstrikes attack attacks raid raids assault bombing bombardment missiles drones war siege offensive",
);
/** "interest in Iran", "role in Gaza": not a scene. */
const NOT_A_SCENE = set(
  "interest confidence stake stakes invest invests investment believe believes faith trust role involvement set made cut fend ward",
);
/** Planned, feared, denied, or only what someone thinks of it: not this story's scene. */
const NOT_YET =
  /\b([Aa]gainst (?!\p{Lu})|slams?|condemn\w*|express\w*|hails?|praises?|defends?|criticis\w*|support|whether|fears? of|[Nn]o immediate|rules? out|threat\w*|weigh\w*|consider\w*|talk of|not to|calls? for|(?:how|where|when|time|ways) to)\b/u;
/** "protests against US strikes on Cuba", "after strikes on Cuba": the strike is the background. */
const BACKGROUND = /\b(against|after|over|about|since|during|amid|following)\b/i;
const NOT_YET_VERB = /\b(to|may|might|could|will|would|should|must|if|plans?|why does)\b/i;
/** Words that may stand between "in" and the name ("in occupied West Bank", "in south Beirut"). */
const BETWEEN =
  /^(?:the|a|an|\p{Ll}+ern|north|south|east|west|central|downtown|occupied|besieged|war-\p{Ll}+|rural|mainland|\p{Ll}+-(?:held|controlled|hit|torn|occupied))$/u;
/** "the city of Taiz", "south of Beirut", "the coast of Oman". */
const PART_OF = set(
  `city town village province state region port island coast north south east west outskirts suburb
  suburbs district capital part parts heart centre center northeast northwest southeast southwest`,
);

/** After a name: ground, buildings and offices that stand there. */
const GROUND = set(
  `city town village coast waters airspace hillside province capital region island prison jail hospital
  school airport port territory soil shore suburb suburbs stadium zoo mosque church temple university
  mine village district neighbourhood neighborhood beach camp market factory funeral base store hotel bridge museum square`,
);
/** "Texas couple held": where they are from, not where it happened. */
const PERSON = set(
  `man men woman women couple family families doctor doctors nurse nun priest teen teens teenager girl boy
  student students tourist tourists player star singer rapper actor activist resident native born`,
);
/** Towns that are people, peoples or words too: only "in Santiago", "in Naga" is the town. */
const ALSO_PEOPLE = set(
  `Naga Van Hail Hue Mary Springs Tours Oral Bo Dali Bade Mascara Phoenix Buffalo Providence Boulder
  Flint Stoke Billings Adama Adelaide Bryan Clare Cleveland Darwin David Diana Elgin Florence George Hassan Irving Kerry
  Lampa Lancaster Lara Lipa Lori Madison Medina Mendoza Monroe Moreno Nancy Paul Preston Rosario Salem
  Salvador Santana Santos Sofia Tyler`,
);
const LOCAL_OFFICE = set("mayor governor police court council metro");
const INSTITUTION = set(
  `court courts judge judges police parliament senate congress house watchdog authorities regulator
  prosecutor prosecutors election elections homeland supreme voters government economy`,
);
/** Offices whose warnings and rulings are about their own country. */
const AT_HOME = set("court courts judge judges police watchdog regulator authorities supreme");
/** Things that happen where the name before them says ("Peru landslide", "Owerri Plane Crash"). */
const HAPPENS = set(
  `flood floods flooding landslide landslides mudslide mudslides earthquake earthquakes quake crash crashes collapse blast blasts explosion
  explosions fire fires wildfire wildfires bushfire bushfires stampede stampedes crush shooting stabbing
  bombing outbreak storm storms protest protests riot riots election elections heatwave eruption derailment
  massacre burglary robbery`,
);
/** Only of a city: "Kyiv attack" is on Kyiv, but "Russia attack" is by Russia. */
const HAPPENS_IN_TOWN = set("attack attacks strike strikes raid siege");
/** "Iran war", "Paris agreement", "Sudan border": what it is about, not where. */
const TOPIC_NOUN = set(
  `war talks deal agreement accord policy plan ties tensions truce ceasefire trade sanctions crisis
  scandal border relations bill law vote peace summit strategy doctrine row dispute`,
);
/** What governments say and do abroad: the headline's country is then not the scene. */
const SPEAKS = set(
  `say is was are were poses pose v vs says said warn warns warned urge urges call calls called condemn condemns accuse accuses accused
  blame blames claim claims claimed vow vows vowed reject rejects deny denies denied criticise criticises
  criticize criticizes hail hails welcome welcomes demand demands seek seeks express expresses consider
  considers considering want wants threaten threatens slam slams back backs ask asks offer offers admit
  admits renew renews regret regrets praise praises defend defends react reacts insist insists agree
  agrees respond responds discuss discusses propose proposes push pushes doesn't isn't can should suspected fears feared`,
);
const ACTS_ABROAD = set(
  `strike strikes attack attacks kill kills killed bomb bombs hit hits pound pounds launch launches
  invade invades target targets deploy deploys send sends escalate escalates step steps restart restarts
  resume resumes violate violates violated clash clashes beat beats win wins lose loses face faces`,
);

/** A name that goes on: "Manchester United", "Monroe Doctrine", "Anglo American". */
const NAME_START = set(
  "west east north south new old little port fort saint san santa el al la los las lake mount real inter sporting air anglo greater great",
);
const GOES_ON = set("united fc cf sc afc rovers wanderers doctrine sultans");
/** Capitals that follow a place without making one name of the two. */
const NOT_A_NAME = set(
  `airport police supreme court parliament senate congress house president prime premier minister pm army
  navy coast christmas new monday tuesday wednesday thursday friday saturday sunday january february march
  april may june july august september october november december sikh muslim christian jewish hindu
  after as in on at for and with to over`,
);

/** Islands, provinces and capitals whose country is disputed: shown without one (ADR-0017). */
const DISPUTED_CITY: Record<string, string> = {
  Sevastopol: "Crimea",
  Simferopol: "Crimea",
  Kerch: "Crimea",
  Yevpatoria: "Crimea",
  Srinagar: "Kashmir",
  Baramulla: "Kashmir",
  Jammu: "Kashmir",
  Jerusalem: "Jerusalem",
  Nablus: "West Bank",
  Hebron: "West Bank",
  Donetsk: "UA",
  Luhansk: "UA",
  Laayoune: "Western Sahara",
  Tiraspol: "Transnistria",
};
/** Places that are votes for the same area, though we show no country for them. */
const AREA: Record<string, string> = {
  ...DISPUTED_CITY,
  Rafah: "Gaza Strip",
  "Khan Yunis": "Gaza Strip",
  "Gaza City": "Gaza Strip",
  Jenin: "West Bank",
  Bethlehem: "West Bank",
  "East Jerusalem": "Jerusalem",
  "Donetsk Oblast": "UA",
  "Luhansk Oblast": "UA",
  "Kherson Oblast": "UA",
  "Zaporizhzhia Oblast": "UA",
};
/** Areas we have no point for, and the capital that is also a state: their country is enough. */
const PART_OF_COUNTRY: Record<string, string> = {
  Jubaland: "SO",
  Puntland: "SO",
  Hirshabelle: "SO",
  Washington: "US",
  "Congo-Brazzaville": "CG",
};
/** A country and a state of another one: only its headlines can tell. */
const TWO_PLACES = new Set(["Georgia"]);

/** Names for `where` only: a spelling, and the countries too small for the map's shapes. */
const MORE_COUNTRIES: Record<string, string> = {
  Turkiye: "TR",
  "Guinea Bissau": "GW",
  Malta: "MT",
  Bahrain: "BH",
  Barbados: "BB",
  Mauritius: "MU",
  Maldives: "MV",
  Samoa: "WS",
  Tonga: "TO",
  Seychelles: "SC",
  Comoros: "KM",
  Kiribati: "KI",
  Tuvalu: "TV",
  Nauru: "NR",
  Palau: "PW",
  Micronesia: "FM",
  "Marshall Islands": "MH",
  Grenada: "GD",
  Dominica: "DM",
  "Saint Lucia": "LC",
  "St Lucia": "LC",
  "Antigua and Barbuda": "AG",
  Monaco: "MC",
  Andorra: "AD",
  Liechtenstein: "LI",
  "San Marino": "SM",
};

export interface Placer {
  /** Every place named in one headline (a name may appear once per headline). */
  mentions: (title: string) => Entry[];
  /**
   * The text with every place it names hidden ("A train derails near ▢▢▢, ▢▢▢, killing…"):
   * cities, regions, countries and demonyms, punctuation kept. For the daily game.
   */
  mask: (text: string, hidden?: string) => string;
  /**
   * The place these headlines are about, for telling stories apart and matching articles: any
   * place they name counts, whoever acts and wherever. Never shown to a reader: use `where`.
   */
  place: (titles: string[]) => ClusterPlace | undefined;
  /**
   * Where the story happened, for the globe: only what its headlines say about the event's
   * place ("in Taiz", "Kenya declares…", AllAfrica's "Nigeria:"), or undefined. Whoever acts,
   * is blamed or is talked about is not where it happened, nor is a name with a place in it
   * ("Monroe Doctrine", "Man City").
   */
  where: (titles: string[], topic?: Topic) => ClusterPlace | undefined;
}

export function makePlacer(gaz: Gazetteer, countries: Country[]): Placer {
  const byName = new Map<string, Entry>();
  const add = (key: string, e: Entry) => {
    const prev = byName.get(key);
    // Two cities with one name (Valencia, Córdoba): the bigger one, as readers would assume.
    if (!prev || (prev.kind === e.kind && e.pop > prev.pop)) byName.set(key, e);
  };
  const countryPoint = new Map<string, Entry>();
  for (const c of countries) {
    const e: Entry = {
      kind: "country",
      name: c.name,
      lon: c.label[0],
      lat: c.label[1],
      country: c.code,
      pop: 0,
    };
    countryPoint.set(c.code, e);
    add(c.name, e);
    for (const a of c.aliases) if (!a.includes("Republic of") && a.length <= 24) add(a, e);
  }
  for (const [name, alts, lon, lat, iso, pop] of gaz.cities) {
    const e: Entry = { kind: "city", name, lon, lat, pop, ...(iso ? { country: iso } : {}) };
    for (const n of [name, ...alts])
      if (!byName.has(n) || byName.get(n)?.kind === "city") add(n, e);
    // Countries too small for the 110m shapes (Singapore, Bahrain): their biggest city.
    if (iso && !countryPoint.has(iso)) countryPoint.set(iso, { ...e, kind: "country" });
  }
  for (const [name, lon, lat, iso] of gaz.regions) {
    const e: Entry = { kind: "region", name, lon, lat, pop: 0, ...(iso ? { country: iso } : {}) };
    byName.set(name, e);
  }
  for (const [alias, region] of Object.entries(REGION_ALIASES)) {
    const e = byName.get(region);
    if (e) byName.set(alias, e);
  }
  const countryEntry = (code: string, weak: boolean): Entry | undefined => {
    const p = countryPoint.get(code);
    return p
      ? {
          ...p,
          kind: "country",
          name: countries.find((c) => c.code === code)?.name ?? p.name,
          ...(weak ? { weak } : {}),
        }
      : undefined;
  };
  for (const [n, code] of Object.entries(COUNTRY_NAMES)) {
    const e = countryEntry(code, false);
    if (e) byName.set(n, e);
  }
  for (const [n, code] of Object.entries(DEMONYMS)) {
    const e = countryEntry(code, true);
    if (e && !byName.has(n)) byName.set(n, e);
  }

  // Each headline is read as runs of 1 to 5 words, longest first, so "South Sudan" wins over
  // "Sudan" and "Port-au-Prince" stays one name. Case matters: "Turkey" the country, never
  // the bird in lower case. Possessives and edge punctuation are dropped ("Krakow's,").
  const maxWords = Math.min(5, Math.max(...[...byName.keys()].map((k) => k.split(" ").length)));
  const clean = (w: string) =>
    w
      .replace(/^[("'‘“[]+/, "")
      .replace(/['’]s$/, "")
      .replace(/[,:;!?"'’”)\]…]+$/, "");

  const mentions = (title: string): Entry[] => {
    const out: Entry[] = [];
    const seen = new Set<string>();
    const ws = title.split(/\s+/).map(clean);
    for (let i = 0; i < ws.length; ) {
      let step = 1;
      for (let n = Math.min(maxWords, ws.length - i); n >= 1; n--) {
        const phrase = ws.slice(i, i + n).join(" ");
        // "U.S." keeps its dots; a sentence-final "Poland." loses its own.
        const e = byName.get(phrase) ?? byName.get(phrase.replace(/\.$/, ""));
        if (e) {
          if (!seen.has(e.name + e.kind)) {
            seen.add(e.name + e.kind);
            out.push(e);
          }
          step = n;
          break;
        }
      }
      i += step;
    }
    return out;
  };

  const mask = (text: string, hidden = "▢▢▢"): string => {
    const raw = text.split(/\s+/);
    const ws = raw.map(clean);
    const out: string[] = [];
    for (let i = 0; i < ws.length; ) {
      let step = 1;
      let hit = false;
      for (let n = Math.min(maxWords, ws.length - i); n >= 1; n--) {
        const phrase = ws.slice(i, i + n).join(" ");
        if (byName.get(phrase) ?? byName.get(phrase.replace(/\.$/, ""))) {
          const first = raw[i] ?? "";
          const last = raw[i + n - 1] ?? "";
          const lead = /^[("'‘“[]+/.exec(first)?.[0] ?? "";
          const tail = /(['’]s)?[,.:;!?"'’”)\]…]*$/.exec(last)?.[0] ?? "";
          out.push(`${lead}${hidden}${tail}`);
          step = n;
          hit = true;
          break;
        }
      }
      if (!hit) out.push(raw[i] ?? "");
      i += step;
    }
    return out.join(" ");
  };

  const place = (titles: string[]): ClusterPlace | undefined => {
    const specific = new Map<string, { e: Entry; n: number }>();
    const nations = new Map<string, { e: Entry; score: number }>();
    for (const t of titles) {
      for (const e of mentions(t)) {
        if (e.kind === "country") {
          const k = e.country ?? e.name;
          const prev = nations.get(k);
          nations.set(k, {
            e: prev?.e && !prev.e.weak ? prev.e : e,
            score: (prev?.score ?? 0) + (e.weak ? 0.6 : 1),
          });
        } else {
          const k = `${e.kind}:${e.name}`;
          specific.set(k, { e, n: (specific.get(k)?.n ?? 0) + 1 });
        }
      }
    }
    const topNation = [...nations.values()].sort((a, b) => b.score - a.score)[0];
    const topSpecific = [...specific.values()].sort((a, b) => b.n - a.n || b.e.pop - a.e.pop)[0];
    // A city or region wins when the headlines agree with it: named more than once, or no
    // other country is named, or it lies in the country they name most.
    if (
      topSpecific &&
      (topSpecific.n > 1 ||
        !topNation ||
        !topSpecific.e.country ||
        topSpecific.e.country === topNation.e.country ||
        topSpecific.n >= topNation.score)
    ) {
      const e = topSpecific.e;
      return {
        name: e.name,
        lon: e.lon,
        lat: e.lat,
        ...(e.country ? { country: e.country } : {}),
        basis: e.kind === "region" ? "region" : "city",
      };
    }
    if (topNation) {
      const e = topNation.e;
      return {
        name: e.name,
        lon: e.lon,
        lat: e.lat,
        ...(e.country ? { country: e.country } : {}),
        basis: "country",
      };
    }
    return undefined;
  };

  const african = new Set(countries.filter((c) => c.continent === "Africa").map((c) => c.code));
  // Every name `where` knows, with all the places that share it.
  const atlas = new Map<string, Candidate[]>();
  const know = (name: string, c: Candidate) => {
    const have = atlas.get(name) ?? [];
    if (!have.some((h) => h.kind === c.kind && h.name === c.name && h.country === c.country))
      atlas.set(name, [...have, c]);
  };
  for (const [name, e] of byName) if (e.kind !== "city") know(name, e);
  for (const [name, alts, lon, lat, iso, pop] of gaz.cities)
    for (const n of [name, ...alts])
      if (byName.get(n)?.kind === "city")
        know(n, { kind: "city", name, lon, lat, pop, ...(iso ? { country: iso } : {}) });
  const disputed = new Set(
    [...byName].flatMap(([n, e]) => (e.kind === "region" && !e.country ? [n] : [])),
  );
  for (const [name, lon, lat, country, pop] of gaz.towns ?? [])
    if (byName.get(name)?.kind !== "country")
      know(name, { kind: "city", name, lon, lat, pop, country, minor: true });
  // Gaza is the Strip, never the province of Mozambique.
  for (const [name, lon, lat, country] of gaz.states ?? [])
    if (disputed.has(name)) continue;
    else if (byName.get(name)?.kind !== "country" || TWO_PLACES.has(name))
      know(name, { kind: "region", name, lon, lat, pop: 0, country, minor: true });
  for (const [n, code] of Object.entries({ ...PART_OF_COUNTRY, ...MORE_COUNTRIES })) {
    const e = countryEntry(code, false);
    const small = !countries.some((c) => c.code === code);
    if (e) atlas.set(n, [small ? { ...e, name: n } : e]);
  }
  for (const [n, code] of Object.entries(DEMONYMS)) {
    const e = countryEntry(code, true);
    if (
      !e ||
      atlas.get(n)?.some((c) => !c.weak) ||
      /^(US|U\.S\.|UK|Britain|New Zealand|DR|DRC|Congo)/.test(n)
    )
      continue;
    atlas.set(n, [{ ...e, demonym: "adjective" }]);
    if (/[ni]$/.test(n)) know(`${n}s`, { ...e, demonym: "people" });
  }
  // Two countries, and most outlets mean the larger one: "DR Congo" and the labels are clear.
  atlas.delete("Congo");
  const longest = Math.min(6, Math.max(...[...atlas.keys()].map((k) => k.split(" ").length)));

  interface Named {
    at: number;
    end: number;
    found: Candidate[];
    scene?: boolean;
  }
  const namesIn = (ws: string[]): Named[] => {
    const out: Named[] = [];
    for (let i = 0; i < ws.length; ) {
      let n = Math.min(longest, ws.length - i);
      for (; n >= 1; n--) {
        const phrase = ws.slice(i, i + n).join(" ");
        const found = atlas.get(phrase) ?? atlas.get(phrase.replace(/\.$/, ""));
        if (found) {
          out.push({ at: i, end: i + n, found });
          break;
        }
      }
      i += Math.max(1, n);
    }
    return out;
  };

  /** What one stretch of a headline says about where it happened. */
  const cluesIn = (text: string, titleCase: boolean, sport: boolean, home?: string): Clue[] => {
    const raw = text.split(/\s+/).filter(Boolean);
    const ws = raw.map(clean);
    const low = ws.map((w) => w.toLowerCase());
    const stops = (i: number) =>
      /[,:;.!?…”"’')–—-]$/.test(raw[i] ?? "") && !/^U\.S\.$/.test(raw[i] ?? "");
    const owns = (i: number) => /['’]s$/.test((raw[i] ?? "").replace(/[,:;.!?]+$/, ""));
    const capital = (i: number) => /^\p{Lu}[\p{Ll}'’]/u.test(ws[i] ?? "");
    const named = namesIn(ws);
    const inName = new Set(named.flatMap((m) => ws.slice(m.at, m.end).map((_, k) => m.at + k)));

    const partOfName = (m: Named): boolean => {
      const next = m.end;
      const glued = next < ws.length && !stops(m.end - 1) && !owns(m.end - 1);
      if (glued && GOES_ON.has(low[next] ?? "") && capital(next)) return true;
      const before = m.at - 1;
      if (
        low[before] === "of" &&
        capital(before - 1) &&
        !titleCase &&
        !PART_OF.has(low[before - 1] ?? "")
      )
        return true;
      if (
        before >= 0 &&
        !stops(before) &&
        !owns(before) &&
        capital(before) &&
        !inName.has(before)
      ) {
        if (NAME_START.has(low[before] ?? "")) return true;
        if (!titleCase && before > 0 && !NOT_A_NAME.has(low[before] ?? "")) return true;
      }
      return (
        !titleCase &&
        glued &&
        capital(next) &&
        !inName.has(next) &&
        !NOT_A_NAME.has(low[next] ?? "")
      );
    };

    const read = (m: Named, k: number): Clue | undefined => {
      if (partOfName(m)) return undefined;
      const c = m.found[0];
      if (!c) return undefined;
      const country = m.found.every((f) => f.kind === "country");
      const people = c.demonym === "people";
      const adjective = c.demonym === "adjective";
      const last = m.end - 1;
      const next = stops(last) ? "" : (low[m.end] ?? "");
      const after = stops(m.end) ? "" : (low[m.end + 1] ?? "");
      const add = (scene: boolean, weight: number): Clue => {
        if (scene) m.scene = true;
        return { found: m.found, scene, weight };
      };
      const about = TOPIC_NOUN.has(next);

      // "in the Yemeni city of Taiz", "in Lebanon’s Beirut": back to the word that places it.
      let j = m.at - 1;
      let part = false;
      let owner = false;
      for (let moved = true; moved && j >= 0; ) {
        moved = false;
        if (low[j] === "of" && PART_OF.has(low[j - 1] ?? "")) {
          if (!/^parts?$/.test(low[j - 1] ?? "")) part = true;
          j -= 2;
          moved = true;
        }
        const whose = named.find((x) => x.end - 1 === j);
        if (whose && !stops(j) && (owns(j) || (part && whose.found[0]?.demonym))) {
          owner = true;
          j = whose.at - 1;
          moved = true;
        } else if (j >= 0 && BETWEEN.test(ws[j] ?? "") && !stops(j)) {
          j--;
          moved = true;
        }
      }
      const word = stops(j) ? "" : (low[j] ?? "");
      const said = ws.slice(Math.max(0, j - 6), j + 1).join(" ");
      const placed =
        (AT.has(word) ||
          (word === "on" && ISLANDS.has(c.name) && !LANDS_ON.has(low[j - 1] ?? ""))) &&
        // "lashing out at Iraq", "alarm at US plans": "at" places a country only by its ground.
        !(word === "at" && country && ![next, after].some((w) => GROUND.has(w))) &&
        !NOT_A_SCENE.has(low[j - 1] ?? "") &&
        !NOT_YET.test(said) &&
        !about;
      const struck =
        !sport &&
        !NOT_YET.test(said) &&
        !NOT_YET_VERB.test(said) &&
        !BACKGROUND.test(said) &&
        !about &&
        (HITS.has(word) || (word === "on" && LANDS_ON.has(low[j - 1] ?? "")));
      // Another country acts or is acted on: neither is plainly where it happened.
      const other = named.some(
        (x) =>
          x !== m &&
          !x.found.some((f) => f.country === c.country) &&
          x.found[0]?.demonym !== "adjective" &&
          !/^(over|about|amid|from|for)$/.test(low[x.at - 1] ?? "") &&
          low[x.end] !== "border" &&
          // "Cuba severs ties with the US" is Cuba's own act.
          !(low[x.at - 1] === "with" && low.some((w) => /^(severs?|cuts?|breaks?)$/.test(w))),
      );
      if (adjective) {
        // "off the Cuban coast", "in a Russian court"; "in Israeli strikes" says only who.
        const thing = [next, after].some((w) => GROUND.has(w) || INSTITUTION.has(w));
        if ((placed && thing) || (struck && !HAPPENS_IN_TOWN.has(next))) return add(true, 1);
        const own = INSTITUTION.has(next) || (m.at === 0 && HAPPENS.has(next));
        return !sport && !other && own ? add(false, 0.5) : undefined;
      }
      if (people) return struck ? add(true, 1) : undefined;
      if (placed || struck) return add(true, 1);

      if (ALSO_PEOPLE.has(c.name)) return undefined;

      // "in Ebonyi, Bauchi", "across Paraguay, Brazil and Ecuador": the list goes on.
      const prior = named[k - 1];
      const between = prior ? low.slice(prior.end, m.at).join(" ") : "x";
      if (prior?.scene && !about && (between === "and" || (between === "" && stops(prior.end - 1))))
        return add(true, 1);
      if (part && !NOT_YET.test(said)) return add(true, 1);
      if (sport || about) return undefined;

      const happens =
        HAPPENS.has(next) || HAPPENS.has(after) || (!country && HAPPENS_IN_TOWN.has(next));
      if (happens && !owns(last)) return add(true, 1);
      if (GROUND.has(next) || (next === "east" && after === "coast")) return add(true, 0.9);

      // From here on, who the headline starts with.
      const start =
        low.slice(0, m.at).every((w) => /^(why|how|inside)$/.test(w)) ||
        (m.at === 1 && /^\d+$|^\p{Ll}*ern$/iu.test(ws[0] ?? ""));
      const does = low.slice(m.end, m.end + 6);
      const stop = does.findIndex((_, x) => stops(m.end + x));
      const doing = stop >= 0 ? does.slice(0, stop + 1) : does;
      // "Cuba is …" describes Cuba, "Cuba’s economy is collapsing" happens there; "warned of
      // fires" is told, not telling; "a suspected missile" accuses nobody.
      const speaks = doing.some(
        (w, x) =>
          SPEAKS.has(w) &&
          !(w === "warned" && doing[x + 1] === "of") &&
          !(x > 0 && /^(is|was|are|were|suspected)$/.test(w)),
      );
      const abroad = doing.some((w) => ACTS_ABROAD.has(w));
      if (!country) {
        if (LOCAL_OFFICE.has(next)) return add(true, 1);
        if (owner) return add(true, 0.8);
        // AllAfrica and DW put the country first: a town of that country is then the scene.
        if (home && m.found.some((f) => f.country === home) && !speaks) return add(true, 0.8);
        if (
          start &&
          next &&
          !capital(m.end) &&
          !SPEAKS.has(next) &&
          !doing.slice(0, 4).some((w) => PERSON.has(w)) &&
          (!ACTS_ABROAD.has(next) || (next === "hit" && /^(with|by)$/.test(after)))
        )
          return add(true, 0.7);
        return undefined;
      }
      const rules = [next, after].some((w) => AT_HOME.has(w));
      if (other || abroad || !next || (speaks && !rules)) return undefined;
      const short = /^(US|U\.S\.|UK)$/.test(ws[m.at] ?? "");
      const office = [next, after].some((w) => INSTITUTION.has(w));
      return (short ? office : start && (rules || !capital(m.end))) ? add(false, 0.6) : undefined;
    };
    return named.flatMap((m, k) => read(m, k) ?? []);
  };

  const where = (titles: string[], topic?: Topic): ClusterPlace | undefined => {
    const told = titles.filter((t) => !LIVE_PAGE.test(t));
    // "Thousands protest worldwide": no one country is the scene, whichever is named once.
    if (told.filter((t) => EVERYWHERE.test(t)).length * 2 > told.length) return undefined;
    // The countries the story names at all: they tell one Santiago or Punjab from another.
    const near = new Set<string>();
    const reports = told.map((title) => {
      const label = /^\W*([^:]{2,40}):\s+/u.exec(title);
      const body = label ? title.slice(label[0].length) : title;
      const tag = (label?.[1] ?? "").trim();
      const country = (n: string) =>
        atlas.get(n)?.find((f) => f.kind === "country" && !f.demonym)?.country;
      const named = TWO_PLACES.has(tag) ? undefined : country(tag);
      const roundup = country(tag.replace(/ news$/i, ""));
      const titleCase = isTitleCase(title);
      const sport = topic === "sports";
      for (const m of namesIn(title.split(/\s+/).map(clean)))
        if (m.found.every((f) => f.kind === "country") && m.found[0]?.country)
          near.add(m.found[0].country);
      if (roundup) near.add(roundup);
      // "South Sudan: Jubaland Forces …": the feed's country and the headline's towns disagree.
      const towns = namesIn(body.split(/\s+/).map(clean)).filter((m) =>
        m.found.every((f) => f.kind !== "country"),
      );
      const clash =
        !!named &&
        towns.length > 0 &&
        towns.every((m) => m.found.every((f) => f.country && f.country !== named));
      // AllAfrica's label is the country of the paper that wrote it: "Nigeria: Canada, Brazil,
      // Mexico Express 'Deep Concern' About U.S. Strikes On Cuba" is not about Nigeria.
      const lands = new Set(
        namesIn(body.split(/\s+/).map(clean)).flatMap((m) =>
          m.found.every((f) => f.kind === "country") ? (m.found[0]?.country ?? []) : [],
        ),
      );
      if (named && african.has(named) && lands.size && !lands.has(named) && !towns.length)
        return { named: undefined, roundup: undefined, clues: [], clash: false };
      if (clash) return { named, roundup, clues: [], clash };
      // "Bethlehem: Christians fear …"
      const scene = roundup ? undefined : atlas.get(tag)?.filter((f) => f.kind !== "country");
      const clues: Clue[] = [
        ...(scene?.length && !ALSO_PEOPLE.has(tag)
          ? [{ found: scene, scene: true, weight: 1 }]
          : []),
        ...(tag && !roundup ? cluesIn(tag, true, sport) : []),
        ...cluesIn(body, titleCase, sport, roundup),
      ];
      return { named, roundup, clues, clash };
    });

    /** Which of the places with this name: the one in a country the story names, or the only one. */
    const which = (found: Candidate[]): Candidate | undefined => {
      const homes = new Set(found.map((f) => f.country ?? f.name));
      const biggest = (list: Candidate[]) =>
        [...list].sort(
          (a, b) => Number(a.minor ?? false) - Number(b.minor ?? false) || b.pop - a.pop,
        )[0];
      if (homes.size === 1) return biggest(found);
      const here = found.filter((f) => f.country && near.has(f.country));
      const hereIn = new Set(here.map((f) => f.country));
      const twice = found.some((f) => f.kind === "country");
      if (hereIn.size === 1 && !twice) return biggest(here);
      if (twice) {
        const states = here.filter((f) => f.kind !== "country");
        return states.length ? biggest(states) : undefined;
      }
      const [first, second] = [...found].sort((a, b) => b.pop - a.pop);
      return first &&
        first.kind === "city" &&
        first.pop >= 5 * (second?.pop ?? 0) &&
        !found.some((f) => f.kind === "region")
        ? first
        : undefined;
    };

    const votes = new Map<string, number>();
    const spots = new Map<string, Map<string, { e: Candidate; n: number }>>();
    const voters = new Map<string, number>();
    const nations = new Map<string, Entry>();
    for (const r of reports) {
      if (r.clash) continue;
      let seen = r.clues.flatMap((c) => {
        const e = which(c.found);
        return e ? [{ ...c, e, key: AREA[e.name] ?? e.country ?? e.name }] : [];
      });
      const scenes = seen.filter((c) => c.scene);
      if (scenes.length) seen = scenes;
      if (r.named) {
        // The feed says one country and the headline another: neither is to be trusted.
        const e = countryEntry(r.named, false);
        const elsewhere = ({ e: at }: { e: Candidate }) =>
          at.country
            ? at.country !== r.named
            : // The Gaza of "Mozambique:" is its province, not the Strip.
              !e || Math.abs(at.lon - e.lon) > 15 || Math.abs(at.lat - e.lat) > 15;
        if (scenes.some(elsewhere)) continue;
        if (e && !seen.some((c) => c.key !== r.named))
          seen.push({ found: [e], scene: false, weight: 1, e, key: r.named });
      } else if (r.roundup && !seen.length) {
        const e = countryEntry(r.roundup, false);
        if (e) seen.push({ found: [e], scene: false, weight: 0.5, e, key: r.roundup });
      }
      const keys = [...new Set(seen.map((c) => c.key))];
      for (const key of keys) {
        const mine = seen.filter((c) => c.key === key);
        const nation = mine.find((c) => c.e.kind === "country" && !c.e.demonym)?.e;
        if (nation) nations.set(key, nation);
        votes.set(
          key,
          (votes.get(key) ?? 0) + Math.max(...mine.map((c) => c.weight)) / keys.length,
        );
        voters.set(key, (voters.get(key) ?? 0) + 1);
        const exact = [
          ...new Map(
            mine.filter((c) => c.e.kind !== "country").map((c) => [c.e.name, c.e]),
          ).values(),
        ];
        // Three towns at once: the country says it better than any of them.
        if (exact.length > 2) continue;
        exact.forEach((e, i) => {
          const list = spots.get(key) ?? new Map<string, { e: Candidate; n: number }>();
          list.set(e.name, { e, n: (list.get(e.name)?.n ?? 0) + (i ? 0.5 : 1) });
          spots.set(key, list);
        });
      }
    }
    const [best] = [...votes].sort((a, b) => b[1] - a[1]);
    if (!best) return undefined;
    const [key, n] = best;
    const all = [...votes.values()].reduce((a, b) => a + b, 0);
    // The headlines must agree on the country, and enough of them must say it.
    // A feed's own country on one of them is a stronger word than a headline's.
    const labelled = reports.some((r) => r.named === key && !r.clash);
    if (n / all < 0.6 || n / told.length < (labelled ? 0.1 : 0.2)) return undefined;
    const ranked = [...(spots.get(key)?.values() ?? [])].sort(
      (a, b) => b.n - a.n || Number(b.e.kind === "region") - Number(a.e.kind === "region"),
    );
    const [top, next] = ranked;
    const tied = top && next && top.n === next.n && top.e.kind === next.e.kind;
    const country = nations.get(key) ?? countryEntry(key, false);
    const e = top && ((!tied && top.n >= (voters.get(key) ?? 0) / 3) || !country) ? top.e : country;
    if (!e) return undefined;
    const iso = DISPUTED_CITY[e.name] ? undefined : e.country;
    return {
      name: e.name,
      lon: e.lon,
      lat: e.lat,
      ...(iso ? { country: iso } : {}),
      basis: e.kind,
    };
  };

  return { mentions, mask, place, where };
}
