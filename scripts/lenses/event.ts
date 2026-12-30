// What the reports of one event say, each new fact once (ADR-0030). Pure, no AI.
// A film of "Now" holds only what is about its own event: the event's own headlines, the Current
// events item about it and its own article. A headline of the same country, a repeat, an old
// death toll or a question is not a caption. Nothing here adds a fact: a caption is what a
// source says, with who said it.
import { outletById } from "../../src/scene/outlets.ts";
import type { Country } from "../../src/scene/schema.ts";
import { COUNTRY_NAMES, DEMONYMS } from "../news/demonyms.ts";
import { isTitleCase, stem, words } from "../news/text.ts";
import { MAX_CAPTION, tidy } from "./editor.ts";
import { isLoaded, quoted } from "./neutral.ts";
import { cleanTitle } from "./title.ts";

// ── What a text is about ─────────────────────────────────────────────────────────

/** Words headlines use for one thing: "mudslide" and "landslide" are not two facts. */
const SAME = new Map(
  `die kill killed killing dead death deadly died dies fatal
  slide landslide mudslide
  ban banned bar barred halt halted block blocked
  truce ceasefire
  blast explosion bomb bomber bombing
  attack attacked strike struck raid assault hit pummel pummels pound pounds batter batters
  injure injured wound wounded hurt
  crash crashed crashes
  stampede stampedes crush
  collapse collapsed
  tie ties relation relations
  aircraft airliner jet
  toll count
  snow snowfall
  prevent deny denied fail failed unsuccessful
  enter entered entry cross crossed incursion
  storm blizzard
  cut sever severed break
  oust ousted ousting resign resigned resignation
  win wins won beat beats defeat defeats thrash
  level square
  raise raises raised hike hikes hiked increase increases increased
  split divide divides rift widen widens
  celebrate celebrates hail hails cheer cheers support supports
  evacuate evacuated evacuation evacuations
  repair repairs fix fixes restore restores
  iss space station
  exile hiding
  top highest
  held hold holds
  show shows screen screens release premiere
  row dispute feud
  cancel cancelled delay delayed postpone postponed
  fighting violence battle battles clash clashes
  pope leo xiv
  enthrone enthrones throne`
    .split("\n")
    .flatMap((line) => {
      const group = line.trim().split(/\s+/);
      return group.map((w) => [stem(w), group[0] ?? w] as const);
    }),
);

/** Words any story can hold: sharing them proves nothing, adding them tells nothing. */
const GENERIC = new Set(
  `people person man men woman women day today week month year hour time first second third one two
  three four five six seven eight nine ten dozen hundred thousand million billion country nation
  world home city state official officials government authority authorities minister ministry
  president part several many least early late start begin end amid set make take call face give
  include according show find know big major high top old young january february march april may june
  july august september october november december monday tuesday wednesday thursday friday saturday
  sunday morning evening night yesterday statement announce plan leave remain continue follow
  while ahead issue long target carry despite due decade tells told become highest 2nd 3rd named get tag island neighborhood neighbourhood conduct
  christmas eve foreign leader confirm confirmed alleged suspected reported toll count region area near around occur occurred completely totally fully`
    .split(/\s+/)
    .map(stem),
);
/** What many events have in common: half a proof that two are the same. */
const COMMON = new Set(
  [
    "die",
    "attack",
    "injure",
    "blast",
    "tie",
    ..."win beat lead match game goal score".split(" "),
  ].map(stem),
);

export interface Tokens {
  what: Set<string>;
  /** ISO codes of the countries named, by name or demonym. */
  where: Set<string>;
}

/** Reads a text as what happened and where, countries and their demonyms folded to one code. */
export function reader(countries: Country[]): (text: string) => Tokens {
  const codes = new Map<string, string>(Object.entries({ ...DEMONYMS, ...COUNTRY_NAMES }));
  for (const c of countries) for (const n of [c.name, ...c.aliases]) codes.set(n, c.code);
  return (text) => {
    const where = new Set<string>();
    const ws = text
      .split(/[\s–—/-]+/)
      .map((w) => w.replace(/^[("'‘“[]+|(?:['’]s)?[.,:;!?"'’”)\]…]*$/g, ""));
    const rest: string[] = [];
    for (let i = 0; i < ws.length; ) {
      let used = 1;
      for (let n = Math.min(4, ws.length - i); n >= 1; n--) {
        const phrase = ws.slice(i, i + n).join(" ");
        const code = codes.get(phrase) ?? codes.get(phrase.replace(/s$/, ""));
        if (!code) continue;
        where.add(code);
        used = n;
        break;
      }
      if (used === 1 && !codes.has(ws[i] ?? "") && !codes.has((ws[i] ?? "").replace(/s$/, "")))
        rest.push(ws[i] ?? "");
      i += used;
    }
    const what = new Set(
      words(rest.join(" "))
        .map((w) => SAME.get(w) ?? w)
        // A year is in every other headline of a December.
        .filter((w) => !GENERIC.has(w) && !/^20\d\d$/.test(w)),
    );
    return { what, where };
  };
}

const ORDINAL = /\b(second|third|fourth|fifth|sixth)\b/i;
/** Things that happen once each: "stampedes" counts several, "third stampede" is one
 * of them. "Crashes" and "collapses" are left out: in headlines they are mostly verbs. */
const ONCE =
  /\b(stampede|crush|shooting|explosion|blast|fire|earthquake|landslide|derailment|collision|stabbing)(e?s)?\b/gi;

/** "Third stampede" and "second stampede" are two events. */
function otherOrdinal(a: string, b: string): boolean {
  const x = ORDINAL.exec(a)?.[1]?.toLowerCase();
  const y = ORDINAL.exec(b)?.[1]?.toLowerCase();
  return !!x && !!y && x !== y;
}
/** Whether a text counts several events together where `about` tells one of them. */
function countsSeveral(text: string, about: string): boolean {
  const forms = (s: string) => [...s.matchAll(ONCE)];
  const mine = forms(text);
  return mine.length > 0 && mine.every((m) => m[2]) && forms(about).some((m) => !m[2]);
}

/** How much two texts share that tells an event: "killed" or "strike" count half. */
export function shared(a: Tokens, b: Tokens): number {
  let n = 0;
  for (const w of a.what) if (b.what.has(w)) n += COMMON.has(w) ? 0.5 : 1;
  return n;
}

/**
 * Whether a text is about the event `core` tells. Two events are never joined because their
 * words look alike or because they share a country: naming other countries only is another
 * event, and it takes more than "killed" and "strike" in common.
 */
export function sameEvent(text: Tokens, core: Tokens, least = 1.5): boolean {
  const n = shared(text, core);
  const both = [...text.where].filter((c) => core.where.has(c));
  if (text.where.size && core.where.size && !both.length && n < 3) return false;
  return n >= least;
}

/**
 * The same for a headline already grouped with the story: with the same country named, one
 * telling word is enough. The United States is in too many stories to count as a place. A text
 * that brings in a country of its own needs more: "Indian students detained in a protest over
 * Cuba" is not the story of a Cuban detained.
 */
export const inStory = (text: Tokens, core: Tokens) => {
  const other = core.where.size > 0 && [...text.where].some((c) => !core.where.has(c));
  const same = [...text.where].some((c) => c !== "US" && core.where.has(c));
  return sameEvent(text, core, other ? 2 : same ? 1 : 1.5);
};

/** What a text says, countries included: "Ukrainian pilot" is news after "pilot". */
const said = (text: Tokens) => [...text.what, ...text.where];

/** Whether a text says something not told yet: two telling words, more than half of it. */
export function isNews(text: Tokens, told: ReadonlySet<string>, share = 0.5): boolean {
  const all = said(text);
  const fresh = all.filter((w) => !told.has(w)).length;
  return fresh >= 2 && fresh / Math.max(1, text.what.size) >= share;
}

/**
 * Whether most of a headline was told already: then it says one thing twice. At exactly half,
 * three new words of any kind are news ("Thousands evacuated as Melbourne bushfire spreads").
 */
export function isRepeat(text: Tokens, told: ReadonlySet<string>, fresh: number): boolean {
  const seen = [...text.what].filter((w) => told.has(w)).length;
  return seen * 2 > text.what.size || (seen * 2 === text.what.size && fresh < 3);
}

// ── Names a stranger can't place ─────────────────────────────────────────────────

/** What a news hour's headlines teach about words written with a capital. */
export interface Lexicon {
  /** Written small somewhere: an ordinary word. */
  common: ReadonlySet<string>;
  /** Named by many outlets: Trump needs no introduction. */
  known: ReadonlySet<string>;
  /** Written with a capital in the middle of a sentence: a name. */
  names: ReadonlySet<string>;
  /** Something happens "in" it, or the place list has it. */
  places: ReadonlySet<string>;
}

const FAMOUS = 3;
const bare = (w: string) => w.replace(/^[^\p{L}\d]+|(?:['’]s?)?[^\p{L}\d]*$/gu, "");

export function lexicon(
  headlines: Iterable<{ outlet: string; title: string }>,
  prose: string[] = [],
  towns: Iterable<string> = [],
): Lexicon {
  const common = new Set<string>();
  const names = new Set<string>();
  const places = new Set(towns);
  const outlets = new Map<string, Set<string>>();
  const learn = (text: string) => {
    for (const w of text.split(/[\s–—/-]+/).map(bare)) if (/^\p{Ll}/u.test(w)) common.add(stem(w));
    for (const m of text.matchAll(/\b(?:in|at|near|from|off) (\p{Lu}[\p{L}'’-]+)/gu))
      places.add(bare(m[1] ?? ""));
  };
  for (const h of headlines) {
    learn(h.title);
    // After a small word, or alone after a dash ("… killed – Keyamo"), a capital is a name's.
    if (!isTitleCase(h.title))
      for (const m of h.title.matchAll(/(?:\b\p{Ll}[\p{L}'’-]*,? | [–—-] )(\p{Lu}[\p{L}'’-]+)/gu))
        names.add(bare(m[1] ?? ""));
    for (const w of h.title.split(/[\s–—/-]+/).map(bare))
      if (/^\p{Lu}/u.test(w)) outlets.set(w, (outlets.get(w) ?? new Set()).add(h.outlet));
  }
  for (const p of prose) learn(p);
  const known = new Set([...outlets].filter(([, o]) => o.size >= FAMOUS).map(([w]) => w));
  return { common, known, names, places };
}

/** Who a person is, said next to the name. */
const ROLE =
  /\b(?:president|pm|minister|secretary|senator|general|leader|chief|captain|commander|officer|judge|mayor|ambassador|governor|king|queen|prince|princess|pope|director|chairman|spokes\w+|prosecutor|candidate|player|striker|coach|manager|actor|actress|singer|author|writer|journalist|activist|dissident|scientist|billionaire|founder|ceo)\b/i;

/**
 * The first name a headline leans on that a stranger can't place: who acts or speaks ("Atiku
 * mourns …", "… – Keyamo"), without a word on who that is. `explained` holds names the story
 * itself introduces. Places, countries, capitals like NEMA and people many outlets name pass.
 */
export function unexplained(
  headline: string,
  lex: Lexicon,
  read: (text: string) => Tokens,
  explained = "",
): string | undefined {
  const text = tidy(headline);
  const titled = isTitleCase(headline);
  const spots = [
    // Opening the headline or a part of it.
    ...text.matchAll(
      /(?:^|[:,;] | [–—-] |\b(?:as|and|after|while) )["'‘“]?(\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)?)/gu,
    ),
    // Speaking: "…, Stubb says".
    ...text.matchAll(
      /(\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)?) (?:says|said|tells|warns|vows)\b/gu,
    ),
  ];
  for (const m of spots) {
    const end = m.index + m[0].length;
    if (ROLE.test(text.slice(Math.max(0, end - (m[1]?.length ?? 0) - 40), end))) continue;
    // In Title Case the word after a name has a capital too: the first word decides.
    const w = bare((m[1] ?? "").split(" ")[0] ?? "");
    // Any sentence opens with a capital: without proof that it is a name ("Cars torched"), or
    // when it has an ordinary word's ending in a Title Case headline, it passes.
    const speaks =
      / (?:says|said|tells|warns|vows)$/.test(m[0]) || (/^: /.test(m[0]) && end === text.length);
    if (!speaks && !titled && !lex.names.has(w)) continue;
    if (!speaks && titled && /(?:s|ed|ing|ly|ous|al|ive|ble|ment|tion)$/.test(w)) continue;
    const ordinary = lex.common.has(stem(w.toLowerCase())) || lex.places.has(w) || lex.known.has(w);
    if (ordinary || w === w.toUpperCase() || explained.includes(w)) continue;
    if (read(w).where.size || read(m[1] ?? "").where.size) continue;
    return w;
  }
  return undefined;
}

// ── Death tolls ──────────────────────────────────────────────────────────────────

const NUMBERS =
  "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const NUM = String.raw`(?<n>\d[\d,]*|${NUMBERS.join("|")})`;
const TOLLS = [
  String.raw`\btoll\b.{0,60}?\b(?:to|at|hits|passes|reaches|nears|tops|exceeds) (?:at least |more than |over |nearly )?${NUM}\b(?!:)`,
  String.raw`\bnumber of .{0,40}?\b(?:killed|dead|deaths)\b.{0,40}?\b(?:to|at|hits|passes|reaches|nears|tops|exceeds) (?:at least |more than |over |nearly )?${NUM}\b(?!:)`,
  String.raw`\b(?:kill(?:s|ed|ing)?|claims|leav(?:es|ing)) (?:at least |more than |over |nearly |around )?${NUM}\b(?! (?:injured|wounded|missing|years?|days?|hours?))(?!,\d)`,
  String.raw`\b${NUM}(?: (?!injured|wounded|missing|hurt|and|as|in|after|of|to)[\p{L}'’-]+){0,3} (?:(?:are|is|were|was|have been|has been|reported|feared|confirmed) )?(?:killed|dead|die|dies|died|murdered)\b(?! at \d)`,
].map((s) => new RegExp(s, "iu"));

/** "Ukrainian pilot, three crew members killed": the number is some of the dead, not all. */
const SOME_OF =
  /\b(?:pilot|driver|captain|officer|soldier|guard|man|woman|child|girl|boy|mother|father|teacher|student|doctor|nurse|leader|suspect|gunman)s?(?:,| and) (?:and )?(?:\d+|[a-z]+) (?:[\p{L}-]+ ){0,4}(?:killed|dead|die)/iu;

/** The number of dead a text gives, if it gives one. */
export function deathToll(text: string): number | undefined {
  if (SOME_OF.test(text)) return undefined;
  for (const re of TOLLS) {
    const g = re.exec(text)?.groups?.n;
    if (!g) continue;
    const n = NUMBERS.indexOf(g.toLowerCase()) + 1 || Number(g.replace(/,/g, ""));
    if (n > 0) return n;
  }
  return undefined;
}

// ── The reports ──────────────────────────────────────────────────────────────────

export interface Report {
  outlet: string;
  title: string;
  /** When the outlet published it (UTC). */
  t: string;
  evidence: string;
}
export interface Caption {
  text: string;
  cites: string[];
  /** When it was reported (UTC), for telling facts in order. */
  t: string;
}
/** A Current events item: a full sentence, with the outlet it cites. */
export interface Item {
  id: string;
  date: string;
  text: string;
  source: string;
  /** The running story it is filed under, which can be the event's own article. */
  topic?: string | undefined;
}

/** Questions, features, live pages and round-ups report no fact of their own. */
const NOT_A_REPORT =
  /\?|(?:^|: |[‘“'"])(?:why|how|what|who|where|when|inside|watch|live|opinion|analysis|explained|explainer|in pictures|photos?|pictures|video|replay|seen and heard|tracking|meet|a look|the best|here['’]s|five|first thing)\b|\bbriefing\b|\bkey takeaways\b|\bas it happened\b|\bhere['’]s\b|\bnews briefs\b|\bwhat (?:to|we) know\b|\b(?:I|we|my|our|you|your)\b|\blive:|\bpredictions?\b|\bteam news\b|\bhow to watch\b|\breact(?:s|ed|ions?)? (?:to|from)\b|\bsituation on the ground\b/i;

/** A look back at a year is no event: it gets no film. */
const YEAR_REVIEW =
  /: 20\d{2} in |\byear in (?:review|pictures|photos|news)\b|\b(?:best|biggest|top|moments|stories|photos|events|people|books|films) (?:\w+ )?of (?:the year|20\d{2})\b/i;

/** What is still to come: old news once it has come. */
const AHEAD =
  /\b(?:to (?=[a-z]+\b)(?:hold|return|give|present|visit|meet|begin|start|launch|hit|sign|vote|host|face|open)|poised to|set to|plans?\b|planned|ahead of|expected to|will|vows? to return|if (?:he|she|they) (?:returns?|comes? back|loses?|wins?))\b/i;
/** What was still going on: old news once a later report tells how it ended. */
const ONGOING = /\b(?:ongoing|under ?way|still missing|continues?|missing)\b/i;

/** What others said or did about an event: it follows the event, it never opens its film. */
export const REACTION =
  /\b(?:condemn(?:s|ed)?|urges?|warn(?:s|ed)?|mourns?|hails?|slams?|concerns?|(?<!-)threat(?:s|ens?|ened)?|vows?|backs?|supports?|march(?:es)?|protests?|rall(?:y|ies)|celebrates?|blames?|accuses?|calls? (?:for|on)|defends?)\b/i;

/** "Only survivor of the crash is dead": every earlier count of the dead is out of date. */
const LAST_SURVIVOR =
  /\b(?:only|sole|last|lone)(?: remaining)? survivor\b.*\b(?:dies|died|dead|death)\b|\b(?:death of|dies?:?) (?:the )?(?:only|sole|last|lone) survivor\b/i;

/** Who the dead were: with a country not named yet, "Ukrainian pilot" is a fact of its own. */
const VICTIM =
  /\b(?:pilots?|crew|nationals?|citizens?|tourists?|students?|workers?|migrants?|pilgrims?|children|men|women|couple|family)\b/i;

/** "a Embraer" → "an Embraer". */
const article = (text: string) => text.replace(/\ba (?=(?!eu)[aei][a-z])/gi, "an ");

const HOUR = 3_600_000;
const outletName = (id: string) => outletById(id)?.name ?? id;

/** "Ukrainian pilot killed – Keyamo" → "…, according to Keyamo": who said it, in words. */
export function statement(headline: string): string {
  return tidy(cleanTitle(headline))
    .replace(
      /\s+[–—-]\s+(Police|(?:[a-z]+ )?(?:[Mm]inister|president|mayor|[Oo]fficials?))$/,
      (_, who) =>
        `, according to ${who === "Police" ? "police" : `${/s$/.test(who) ? "" : "the "}${who.toLowerCase()}`}`,
    )
    .replace(/\s+[–—-]\s+((?:[a-z]+-)?\p{Lu}[\p{L}'’.-]*(?: [\p{L}'’.-]+){0,3})$/u, (m, who) =>
      /\b(?:is|are|was|kills?|dies?|dead|reports?|live)\b/i.test(who) ? m : `, according to ${who}`,
    )
    .replace(/[.!…\s]+$/, "");
}

/** "Argentina and Colombia back it": without its label, a headline that leans on nothing. */
const leans = (headline: string) =>
  statement(headline).length < tidy(headline).length - 2 &&
  /\b(?:it|its|he|she|they|them|their|his|her)\b/i.test(statement(headline));

/**
 * A headline as a caption: what it says. Who said it, and when, is the line under it on screen,
 * made from what it cites (src/player/source-line.ts).
 */
function caption(r: Report): Caption | undefined {
  // "Owerri Plane Crash - Four Dead As Faan Confirms …" is no sentence a narrator says, and
  // which of its capitals are names can't be known: it is quoted as the headline it is. One
  // that passes a judgement is quoted too, and says whose it is in the sentence itself
  // (neutral.ts).
  const text = isLoaded(r.title)
    ? `${outletName(r.outlet)}: ${quoted(tidy(cleanTitle(r.title)))}`
    : isTitleCase(r.title)
      ? `“${tidy(r.title).replace(/^[\p{Lu}][\p{L} -]{2,24}: /u, "")}”`
      : `${statement(r.title)}.`;
  return text.length <= MAX_CAPTION ? { text, cites: [r.evidence], t: r.t } : undefined;
}

export interface Telling {
  /** What happened: one full statement, with the newest death toll when there are deaths. */
  opening: Caption;
  /** The time of the report the opening tells: only what came after it is "the latest". */
  reported: string;
  /** What else the event's reports say, oldest first, each fact once. */
  rest: Caption[];
  /** The film's title: the story's own, unless its death toll is out of date. */
  title: string;
  /** What the event is, for checking that another text is about it. */
  core: Tokens;
  told: Set<string>;
  /** The opening tells how many died, or that the last survivor did: no other source may. */
  counted: boolean;
  /** The last survivor has died: what is written about a survivor is out of date. */
  noneLeft: boolean;
}

export interface TellInput {
  title: string;
  /** Strikes on two days are two events; a flood or a trial runs for days. */
  attacks: boolean;
  reports: Report[];
  items?: Item[];
  /** Where it happened: a headline that names it is about this place's event. */
  place?: { name: string; country?: string | undefined } | undefined;
  read: (text: string) => Tokens;
  max?: number;
  /** Tells whether a headline leans on a name a stranger can't place. */
  unclear?: ((headline: string) => boolean) | undefined;
}

const NUMBER = new RegExp(String.raw`\b(?:\d[\d,.]*|${NUMBERS.join("|")})\b`, "gi");
/** The numbers a text gives, "three" and "3" alike. */
const numbersIn = (text: string) =>
  new Set(
    (text.match(NUMBER) ?? []).map((n) => {
      const word = NUMBERS.indexOf(n.toLowerCase()) + 1;
      return word ? String(word) : n.replace(/[,.]+$|,/g, "");
    }),
  );
const DENIES = /\b(?:not|no|never|without|den(?:y|ies|ied)|rejects?|can['’]t|cannot)\b/i;

/** Every word of a headline, everyday ones too, with words for one thing folded. */
const plainWords = (title: string) => words(title).map((w) => SAME.get(w) ?? w);

/** The names in a headline: "Rubio", "Dalai", "Lama". Countries are compared by code. */
const named = (f: { text: string; says: Tokens }) =>
  isTitleCase(f.text)
    ? []
    : [...f.text.matchAll(/(?<=[\p{L}\d,'’”] )["'‘“]?(\p{Lu}[\p{L}]{2,})/gu)]
        .map((m) => stem((m[1] ?? "").toLowerCase()))
        .filter((w) => f.says.what.has(w));

/**
 * Whether a report says what a caption says, so it can stand beside its source: three quarters
 * of the caption's words, every name, country and number in it, and the same yes or no.
 */
function backs(x: { text: string; says: Tokens }, f: { text: string; says: Tokens }): boolean {
  const theirs = new Set(plainWords(x.text));
  const mine = [...new Set(plainWords(f.text))];
  const same = mine.filter((w) => theirs.has(w)).length;
  const numbers = numbersIn(x.text);
  return (
    same >= 3 &&
    same * 4 >= mine.length * 3 &&
    named(f).every((w) => theirs.has(w)) &&
    [...f.says.where].every((c) => x.says.where.has(c)) &&
    [...numbersIn(f.text)].every((n) => numbers.has(n)) &&
    DENIES.test(x.text) === DENIES.test(f.text)
  );
}

/** The event's facts, or undefined when no report states what happened. */
export function tellEvent(input: TellInput): Telling | undefined {
  const { title, attacks, reports, items = [], place, read, max = 5, unclear } = input;
  const own = cleanTitle(title);
  if (YEAR_REVIEW.test(own)) return undefined;
  const base = read(own);
  if (place) {
    for (const w of read(place.name).what) base.what.add(w);
    if (place.country) base.where.add(place.country);
  }
  const all = reports
    // Nothing this long is a headline, and patterns read it slowly.
    .filter((r) => r.title.length <= 1000)
    .map((r) => ({
      r,
      text: cleanTitle(r.title),
      t: Date.parse(r.t),
      // With its label: "Owerri Plane Crash: …" says which event it is.
      tokens: read(r.title),
      // Without it: the label is not news.
      says: read(cleanTitle(r.title)),
      toll: deathToll(r.title),
      several: countsSeveral(r.title, own),
    }))
    .filter((x) => !NOT_A_REPORT.test(x.r.title) && !leans(x.r.title))
    .filter((x) => !otherOrdinal(x.r.title, own))
    .filter((x) => !unclear?.(x.r.title))
    .sort((a, b) => a.t - b.t);
  type Fact = (typeof all)[number];
  const dead = deathToll(own);
  const about = all.filter(
    (x) =>
      x.text === own ||
      inStory(x.tokens, base) ||
      // The same count of dead is proof too, whoever's nationality it adds.
      (dead !== undefined && x.toll === dead && sameEvent(x.tokens, base)),
  );
  // The title may be a question or a feature: then the story is what its reports share.
  const pool = about.length ? about : all;
  const newest = pool.at(-1);
  if (!newest) return undefined;

  // The newest toll is the current one: a count of the dead is told once, never an old one.
  const tolls = pool.filter((x) => x.toll !== undefined && !x.several);
  const deadly = tolls.length * 3 >= pool.length || deathToll(own) !== undefined;
  // Once the last survivor has died, that report opens the film and no older count is told.
  const gone = pool.filter((x) => LAST_SURVIVOR.test(x.text));
  const last = deadly && !gone.length ? tolls.at(-1) : undefined;
  const weight = (x: Fact) =>
    pool.reduce((n, y) => n + (y === x ? 0 : shared(x.tokens, y.tokens)), 0) /
    Math.max(4, x.tokens.what.size);
  // Any plain report of the fact comes before one that also judges it.
  const clear = (x: Fact) =>
    (isLoaded(x.r.title) ? -1000 : 0) +
    (isTitleCase(x.r.title) ? 0 : 2) +
    (x.tokens.where.size ? 1 : 0) +
    (x.text === own ? 1 : 0) +
    weight(x);
  const best = (xs: Fact[]) => [...xs].sort((a, b) => clear(b) - clear(a) || b.t - a.t)[0];
  // What happened, not what was going to: old plans open a film only when nothing else can.
  const recent = pool.filter((x) => newest.t - x.t <= 24 * HOUR);
  const done = recent.filter((x) => !AHEAD.test(x.text));
  const events = done.filter((x) => !REACTION.test(x.text));
  // Only reactions lately: the story's own title is what they are about, when it is a report.
  const titled = pool.findLast((x) => x.text === own && !AHEAD.test(x.text));
  const first =
    best(gone) ??
    (last && best(tolls.filter((x) => x.toll === last.toll))) ??
    best(events) ??
    titled ??
    best(done.length ? done : recent) ??
    newest;
  const opened = caption(first.r);
  if (!opened) return undefined;

  const core: Tokens = {
    what: new Set([...base.what, ...first.tokens.what]),
    where: new Set([...base.where, ...first.tokens.where]),
  };

  // The Current events item tells it in a full sentence: it opens the film when it is about
  // this very event (not a wider one) and its toll is not behind the reports'.
  const wide = read([own, first.text, ...pool.map((x) => x.text)].join(" . "));
  // Naming the same two countries (the US and Cuba) says as much as one more word, when they
  // also share what was done: a march in Havana is not the strike on Havana.
  const spot = place ? read(place.name).what : new Set<string>();
  const pair = (x: Tokens) =>
    [...x.where].filter((c) => core.where.has(c)).length >= 2 &&
    [...x.what].some((w) => core.what.has(w) && !COMMON.has(w) && !spot.has(w))
      ? 1
      : 0;
  const item = items
    .filter((i) => !isLoaded(i.text) && !(gone.length && /\b(?:surviv|injur|killed)/i.test(i.text)))
    .filter((i) => i.text.length <= MAX_CAPTION - 40 && !otherOrdinal(i.text, own))
    .map((i) => ({ i, tokens: read(i.text) }))
    .filter((x) => !attacks || Math.abs(Date.parse(x.i.date) + 12 * HOUR - first.t) <= 36 * HOUR)
    .filter((x) => sameEvent(x.tokens, core) && shared(x.tokens, wide) + pair(x.tokens) >= 2.5)
    .filter((x) => (last ? deathToll(x.i.text) === last.toll : deathToll(x.i.text) === undefined))
    .filter(
      (x) =>
        shared(x.tokens, core) / Math.min(x.tokens.what.size, core.what.size) >= 0.35 ||
        shared(x.tokens, wide) >= 3.5,
    )
    .sort((a, b) => shared(b.tokens, wide) - shared(a.tokens, wide))[0];

  const told = new Set<string>();
  const say = (tokens: Tokens) => {
    for (const w of said(tokens)) told.add(w);
  };
  // The film shows the place from its first second: naming its country is no news.
  if (place?.country) told.add(place.country);
  // When it was first reported so: what came before it is told as before.
  const since = (last ? (tolls.find((x) => x.toll === last.toll) ?? first) : first).r.t;
  let opening: Caption = { ...opened, t: since };
  const chosen: Caption[] = [];
  if (item) {
    opening = {
      text: `${article(tidy(item.i.text)).replace(/\.$/, "")}.`,
      cites: [item.i.id],
      t: since,
    };
    say(item.tokens);
    for (const w of item.tokens.what) core.what.add(w);
  } else say(first.tokens);

  // "Ukrainian pilot among four killed": the count again, but who died is news.
  const victim = (x: Fact) =>
    x.toll !== undefined &&
    x.toll === last?.toll &&
    VICTIM.test(x.text) &&
    [...x.says.where].some((c) => !told.has(c)) &&
    [...x.says.what].some((w) => !told.has(w));
  const stale = (x: Fact) =>
    // The opening counts the dead: the same count is a repeat, another one is older or of
    // another event.
    (x.toll !== undefined && !x.several && !victim(x)) ||
    // An early report of the injured only, once the dead are counted.
    (last && x.toll === undefined && /\b(?:injur|wound)/i.test(x.text)) ||
    (gone.length > 0 && /\bsurviv|\bresc?u/i.test(x.text)) ||
    (last && ONGOING.test(x.text) && x.t < last.t && x.toll === undefined) ||
    (AHEAD.test(x.text) && newest.t - x.t > 6 * HOUR) ||
    (attacks && Math.abs(x.t - first.t) > 24 * HOUR);
  const heard = new Set(plainWords(first.r.title));
  /** What each caption so far tells, to know which one a later report repeats. */
  const facts: { caption: Caption; outlet: string; text: string; says: Tokens }[] = [];
  const again = (x: Fact) =>
    isRepeat(x.says, told, plainWords(x.text).filter((w) => !heard.has(w)).length) ||
    // Somebody dies once: "Philomena Lee dies" adds nothing to how another outlet said it.
    (x.says.what.has("die") &&
      facts.some((f) => f.says.what.has("die") && shared(f.says, x.says) >= 2.5));
  facts.push({
    caption: opening,
    outlet: item ? "" : first.r.outlet,
    text: item ? item.i.text : first.text,
    says: item ? item.tokens : first.says,
  });
  // Every report is looked at once: it leaves the pool whether it becomes a caption or not, so
  // this ends whatever the headlines hold.
  const left = new Set(pool.filter((x) => (item || x !== first) && !stale(x)));
  while (chosen.length < max && left.size) {
    const next = [...left]
      .filter((x) => victim(x) || (isNews(x.says, told) && !again(x)))
      // The same count of dead is proof too that it is this event.
      .filter((x) => inStory(x.tokens, core) || (victim(x) && sameEvent(x.tokens, core)))
      .map((x) => ({
        x,
        score:
          Math.min(5, said(x.says).filter((w) => !told.has(w)).length) +
          (isLoaded(x.r.title) ? -1000 : 0) +
          (isTitleCase(x.r.title) ? 0 : 3) +
          (newest.t - x.t <= 24 * HOUR ? 1.5 : 0) -
          (x.toll !== undefined && !x.several ? 3 : 0),
      }))
      .sort((a, b) => b.score - a.score || b.x.t - a.x.t)[0]?.x;
    if (!next) break;
    left.delete(next);
    const c = caption(next.r);
    if (!c) continue;
    chosen.push(c);
    facts.push({ caption: c, outlet: next.r.outlet, text: next.text, says: next.says });
    // Both readings: an emoji or invisible character stuck to a word hides it from one of them.
    say(next.tokens);
    say(next.says);
    for (const w of plainWords(next.r.title)) heard.add(w);
  }
  // "Several still missing" is the state of things when nothing newer has been said.
  if (
    newest !== first &&
    newest.toll === undefined &&
    !again(newest) &&
    ONGOING.test(newest.text) &&
    newest.t - Date.parse(opening.t) > 6 * HOUR &&
    !chosen.some((c) => c.cites[0] === newest.r.evidence)
  ) {
    const c = caption(newest.r);
    if (c) chosen.push(c);
  }
  // Another outlet that says the same is a second source of the caption, not another caption.
  for (const x of [...pool].reverse()) {
    if (x === first && !item) continue;
    if (facts.some((f) => f.caption.cites.includes(x.r.evidence))) continue;
    const f = facts.find((f) => f.outlet !== x.r.outlet && backs(x, f));
    const outlets = f && new Set(f.caption.cites.map((c) => c.split(":").slice(0, 2).join(":")));
    if (f && !outlets?.has(`news:${x.r.outlet}`)) f.caption.cites.push(x.r.evidence);
  }
  chosen.sort((a, b) => a.t.localeCompare(b.t));
  const count = deathToll(own);
  const outdated = last && count !== undefined && count !== last.toll;
  // A plan that has come true, or failed, is no title either.
  const overtaken = AHEAD.test(own) && first.text !== own;
  // A title is said in our voice: the plainest report names the story, else it is a quotation.
  const plain = outdated || overtaken || isLoaded(own) ? first.text : own;
  return {
    opening,
    reported: item ? since : first.r.t,
    rest: chosen,
    title: isLoaded(plain) ? quoted(plain) : plain,
    core,
    told,
    counted: !!last || gone.length > 0,
    noneLeft: gone.length > 0,
  };
}
