// Who says it, and when: the line under every caption, on screen and burned into clips
// (docs/team/design/analysis.md, section 1). Pure, so the player, the clip and the tests agree.
// Order: the office that measured or decided it, the outlets that reported it, reader counts,
// then Wikipedia and Wikidata, which are background.
import { outletById } from "../scene/outlets.ts";
import type { Beat, Evidence, Source } from "../scene/schema.ts";

export interface NamedSource {
  name: string;
  /** The exact page. Missing when the evidence has none: never a home page instead. */
  url?: string;
  /** "29 December" (reported or measured), or "read 30 December" where only that is known. */
  when?: string;
  /** Wikipedia and Wikidata: said to be background, never the source of news. */
  background?: true;
  /** What it says, in its own words or as a reading. */
  says?: string;
}

export interface SourceLine {
  /** The caption without a closing "(Al Jazeera, 29 December)" that the line now says. */
  text: string;
  /** At most two, of different names. */
  shown: NamedSource[];
  /** How many more there are in `all`. */
  more: number;
  /** Everything the caption rests on, in order. */
  all: NamedSource[];
}

const OFFICE = 0;
const OUTLET = 1;
const COUNTS = 2;
const BACKGROUND = 3;

/** Names as people know them; a source that is not here goes by its own name. */
const NAMES: Readonly<Record<string, readonly [name: string, rank: number]>> = {
  usgs: ["US Geological Survey", OFFICE],
  "usgs-hvo": ["Hawaiian Volcano Observatory", OFFICE],
  worldbank: ["World Bank", OFFICE],
  ioda: ["IODA, Georgia Tech", OFFICE],
  eonet: ["NASA EONET", OFFICE],
  immd: ["Hong Kong Immigration Department", OFFICE],
  wikimedia: ["Wikimedia reader counts", COUNTS],
  hackernews: ["Hacker News", COUNTS],
  wikidata: ["Wikidata", BACKGROUND],
};

/** Spellings of one outlet found in Wikipedia's links. */
const SAME: Readonly<Record<string, string>> = { BBC: "BBC News", "Al Jazerra": "Al Jazeera" };

const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December";
const DAY = 86_400_000;

function dayText(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** The day a news address carries ("/2026/12/27/", "/2026/dec/27/", "/20261227-"), if near. */
function dayInUrl(url: string, near: string): string | undefined {
  const m = /[/-](20\d\d)[/-]?(\d\d|[a-z]{3})[/-]?(\d\d)(?=[/-])/.exec(url);
  if (!m) return undefined;
  const word = MONTHS.toLowerCase()
    .split("|")
    .findIndex((x) => x.startsWith(m[2] ?? ""));
  const month = /\d/.test(m[2] ?? "") ? m[2] : String(word + 1).padStart(2, "0");
  const t = Date.parse(`${m[1]}-${month}-${m[3]}T00:00:00Z`);
  // A number in an address may be anything: only a day around the story's own is a date.
  return Math.abs(t - Date.parse(near)) <= 45 * DAY ? new Date(t).toISOString() : undefined;
}

/** When a report was published: its label has the outlet's own time; `t` may be the film's day. */
function reported(e: Evidence): string {
  const iso = /\((20\d\d-\d\d-\d\d) \d\d:\d\d UTC\)$/.exec(e.label)?.[1];
  const words = new RegExp(`\\b(\\d{1,2} (?:${MONTHS}) 20\\d\\d)\\b`).exec(e.label)?.[1];
  if (iso) return dayText(`${iso}T00:00:00Z`);
  return dayText(words ? new Date(`${words} UTC`).toISOString() : e.t);
}

/** The hour an outlet published, from its label: "(12:31 UTC)", "(2026-12-30 12:31 UTC)". */
const HOUR = /\((?:20\d\d-\d\d-\d\d )?(\d\d:\d\d UTC)\)$/;

const COUNT = `(?:\\d[\\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|dozens|scores|hundreds|thousands|several|many)\\b\\+?(?! (?:${MONTHS})\\b)`;
/** A number and the dead, close together, in either order. Wider than the news job's own count
 * (scripts/lenses/event.ts): an hour too many does no harm, a missing one does. */
const DEAD = [
  "\\bdeath toll\\b",
  `\\b${COUNT}(?:[ -][^\\s.;:]+){0,8}? (?:killed|dead|deaths?|dies?|died|murdered|executed|bodies|casualties|fatalities)\\b(?! at \\d)`,
  `\\b(?:kill(?:s|ed|ing)?|claim(?:s|ed|ing)|execut(?:es|ed|ing)|deaths of)(?: [^\\s.;:]+){0,4}? ${COUNT}`,
].map((x) => new RegExp(x, "i"));

/** Does this caption count the dead? Such a number is only true at its hour. */
export function countsTheDead(text: string): boolean {
  return DEAD.some((re) => re.test(text));
}

type Ranked = NamedSource & { rank: number; hour?: string };

function named(e: Evidence, source: Source | undefined): Ranked[] {
  const outlet = outletById(/^outlet:(.+)$/.exec(e.source)?.[1] ?? "");
  const [name, rank] = outlet
    ? [outlet.name, OUTLET]
    : // Bakers file its pages under many ids ("wikipedia-article", one per day, one per topic).
      e.source.startsWith("wikipedia") || source?.url.includes("wikipedia.org")
      ? ["Wikipedia", BACKGROUND]
      : (NAMES[e.source] ?? [(source?.name ?? e.source).replace(/\s*\([^)]*\)$/, ""), OFFICE]);
  const read = source ? { when: `read ${dayText(source.retrievedAt)}` } : {};
  // Readings with only a day carry the film's day, not the source's: say when we read them.
  const known = rank < BACKGROUND && (e.kind === "report" || e.precision !== "day");
  const hour = known ? HOUR.exec(e.label)?.[1] : undefined;
  const own: Ranked = {
    ...(hour ? { hour } : {}),
    name,
    rank,
    says: e.quote ?? e.label,
    ...(rank === BACKGROUND ? { background: true as const } : {}),
    ...(e.url ? { url: e.url } : {}),
    ...(known ? { when: reported(e) } : read),
  };
  const linked = (e.links ?? []).map((l): Ranked => {
    const day = dayInUrl(l.url, e.t);
    return {
      name: SAME[l.name] ?? l.name,
      rank: OUTLET,
      url: l.url,
      ...(day ? { when: dayText(day) } : {}),
    };
  });
  return [...linked, own];
}

/** "(Al Jazeera, 29 December)" at a caption's end, taken apart. */
const CREDIT = /\s*\(([^()]+)\)([.?!]?)$/;
const DATE = new RegExp(`^\\d{1,2} (?:${MONTHS})$`);
const TIME = /^\d\d:\d\d UTC$/;

export function sourceLine(
  beat: Pick<Beat, "text" | "cites">,
  evidence: readonly Evidence[],
  sources: readonly Source[],
): SourceLine {
  const found = beat.cites
    .flatMap((id) => {
      const e = evidence.find((x) => x.id === id);
      return e
        ? named(
            e,
            sources.find((s) => s.id === e.source),
          )
        : [];
    })
    .sort((a, b) => a.rank - b.rank);
  // One entry per page: Wikidata's statements about one thing are parts of the same page.
  const pages = new Map<string, Omit<Ranked, "rank">>();
  for (const { rank: _, ...s } of found) {
    const key = s.url ? s.url.replace(/#.*$/, "") : `${s.name}: ${s.says}`;
    const old = pages.get(key);
    // An outlet's own report says more than Wikipedia's link to it.
    pages.set(key, old ? { ...s, ...old, ...(s.says ? { says: old.says ?? s.says } : {}) } : s);
  }
  // A count of the dead grows by the hour, so its line says the hour of each report.
  const dead = countsTheDead(beat.text);
  const all = [...pages.values()];
  const shown = all.filter((s, i) => all.findIndex((x) => x.name === s.name) === i).slice(0, 2);
  const withHour = ({ hour, ...s }: Omit<Ranked, "rank">, own?: string): NamedSource => {
    const when = [s.when, own ?? (dead ? hour : undefined)].filter(Boolean).join(", ");
    return when ? { ...s, when } : s;
  };
  const line = {
    shown: shown.map((s) => withHour(s)),
    more: all.length - shown.length,
    all: all.map((s) => withHour(s)),
  };

  const credit = CREDIT.exec(beat.text);
  if (!credit?.[1]) return { text: beat.text, ...line };
  const parts = credit[1].split(/, | and /);
  const date = parts.find((p) => DATE.test(p));
  const time = parts.find((p) => TIME.test(p));
  const names = parts.filter((p) => p !== date && p !== time);
  const credited = shown.filter((s) => names.includes(s.name));
  // Only what the line repeats is taken out: another name, or another date, stays.
  if (
    !names.length ||
    credited.length !== names.length ||
    (date && credited.some((s) => s.when && s.when !== date))
  )
    return { text: beat.text, ...line };
  // The caption may know a day or an hour that the evidence doesn't give.
  const full = (s: Omit<Ranked, "rank">): NamedSource => {
    if (!credited.includes(s)) return withHour(s);
    const day = s.when ?? date;
    return withHour(day ? { ...s, when: day } : s, time);
  };
  return {
    text: beat.text.slice(0, credit.index) + credit[2],
    shown: shown.map(full),
    more: line.more,
    all: all.map(full),
  };
}

/** Before the evidence is here: the outlets that the caption's own citations name, undated. */
export function earlyLine(beat: Pick<Beat, "text" | "cites">): SourceLine {
  const names = beat.cites.map((id) => outletById(/^news:([^:]+):/.exec(id)?.[1] ?? "")?.name);
  const all = [...new Set(names)].flatMap((name): NamedSource[] => (name ? [{ name }] : []));
  // Nothing to open yet, so nothing is counted either.
  return { text: beat.text, shown: all.slice(0, 2), more: 0, all };
}

/** "Background: " before the first of Wikipedia and Wikidata. */
export function beforeName(shown: readonly NamedSource[], i: number): string {
  if (!shown[i]?.background || shown[i - 1]?.background) return "";
  return i === 0 ? "Background: " : "background: ";
}

/** What stands after each shown name; a date both share is said once, after the second. */
export function afterName(shown: readonly NamedSource[], i: number): string {
  const when = shown[i]?.when;
  const next = shown[i + 1];
  if (!next) return when ? `, ${when}` : "";
  if (when === next.when && !beforeName(shown, i + 1)) return " and ";
  return `${when ? `, ${when}` : ""}; `;
}

/** The line as plain text, for the picture of a clip. */
export function sourceText({ shown, more }: Pick<SourceLine, "shown" | "more">): string {
  const names = shown.map((s, i) => beforeName(shown, i) + s.name + afterName(shown, i)).join("");
  return more > 0 ? `${names} and ${more} more` : names;
}
