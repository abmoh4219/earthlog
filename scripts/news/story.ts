// An event told as a short documentary: what happened, where, who, how it came to this, what
// changed, what comes next (ADR-0030, part 2). Pure, no AI. Every caption has one job and rests
// on one sentence a source wrote: the event's own article, a Current events item or a headline.
// Words are only ever taken away, by the few rules in `trimmed`, never added or changed; when no
// safe sentence is left the job is left out. `storyErrors` refuses a film that breaks the rule.
import { MAX_CAPTION, plainName, quotesBalanced, tidy } from "../lenses/editor.ts";
import { deathToll, isNews, shared, type Tokens } from "../lenses/event.ts";
import { dateMatch, type Sentence, splitSentences } from "../lenses/news-context.ts";

export const JOBS = ["happened", "where", "who", "how", "changed", "next"] as const;
export type Job = (typeof JOBS)[number];
export const JOB_TITLE: Record<Job, string> = {
  happened: "What happened",
  where: "Where",
  who: "Who is involved",
  how: "How it came to this",
  changed: "What changed",
  next: "What comes next",
};

export interface StoryCaption {
  job: Job;
  text: string;
  /** Evidence id. */
  cite: string;
  /** Position in the article; captions of one job keep the article's order. */
  index: number;
}

// ── Sentences a narrator can say ─────────────────────────────────────────────────

/** What must never be trimmed away: a denial, a doubt or who said it changes the claim. */
const HEDGE =
  /\b(?:den(?:y|ies|ied)|reject\w*|disput\w*|but|not|no|never|without|claim\w*|alleg\w*|accord\w*|however|despite|although|though|said|says|unless|reported\w*|unconfirmed|suspected)\b/i;

/**
 * A source's sentence, short enough for a caption. Only a closing side clause (", where …") may
 * go, and never one that carries a denial, a doubt or a speaker. Undefined when it can't be done.
 */
export function trimmed(sentence: string, limit = MAX_CAPTION): string | undefined {
  let text = tidy(sentence.replace(/[\u200b-\u200f\u2060]/g, "")).replace(/, however,/, "");
  while (text.length > limit) {
    const cut = [...text.matchAll(/, (?:where|which|with|while|who|including)\b/g)].at(-1)?.index;
    if (!cut || cut < 50 || HEDGE.test(text.slice(cut))) return undefined;
    text = `${text.slice(0, cut)}.`;
  }
  return quotesBalanced(text) ? text : undefined;
}

/** Leans on the sentence before it: "The attempt failed", "About five minutes later it …". */
const LEANS =
  /^(?:They|These|Those|This|That|Such|Both|Its|Their|His|Her|He|She|It|Others|Another|The (?:government|event|programme|initiative|attempt|move|decision|report|agency|network|intelligence|officials?|same|expulsion|resolution|operation's|movement|unrest)|Later|Earlier|Separately|Upon|Officials with the agency|(?:About|Some) \w+ (?:minutes|hours|days) later|That same|All three|Several of)\b|\b(?:subsequently|also|as well)\b|\bthe same day\b/i;

/** Opinion, polling and argument: about the event, but not what happened. */
const OPINION =
  /\b(?:analysts?|experts?|professor|researcher|scholar|historian|editor|poll(?:ing)?|YouGov|argued|wrote|suggest(?:ed|s)|speculat\w+|sources? (?:say|said)|may have|might have|could potentially|as early as|not aware|political scientists?|observers|rated|ranked|reportedly|anonym\w+)\b/i;

/** What is still to come, as a source states it. "Would" and "planned to" are the past's future. */
const NEXT =
  /\b(?:until (?:\d{1,2} )?(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|within (?:a|the next|\d+|two|three|six) (?:hours?|days?|weeks?|months?)|promised to|(?:is|are) (?:expected|scheduled|due|set) to|will (?:be|hold|return|begin|vote|release|appear|meet|resume))/i;

const SECTION: [Job, RegExp][] = [
  [
    "who",
    /^(?:occupants|victims?|casualties|passengers(?: and crew)?|crew|people|suspects?|perpetrators?)$/i,
  ],
  [
    "how",
    /^(?:background|prelude|history|causes?|accident|flight|timeline|lead-?up|events leading.*)$/i,
  ],
  [
    "changed",
    /^(?:aftermath|responses?|reactions?|investigations?|recovery|arrests?|consequences|results?)$/i,
  ],
];
/** Sections about what others thought of it. */
const ASIDE =
  /anal(?:ysis|yses)|legal|opinion|implications|protests?|commentary|in popular|media|international|americans|executive|legislative|domestic|see also/i;

export interface StoryInput {
  /** The article's title: the event itself, or the person it happened to. */
  article: string;
  revid: number;
  /** The article is about the event itself. */
  own: boolean;
  sentences: Sentence[];
  /** The film's day (YYYY-MM-DD). */
  date: string;
  read: (text: string) => Tokens;
  /** What the event's own reports say (headlines and Current events items), as one text. */
  reports: string;
  /** Names of the countries the event is in: a section called "Cuba" holds its answer. */
  countries?: string[];
  /** The Current events items about the event: their sentences can tell what came before. */
  items?: { id: string; text: string }[];
  /** An opening in a full sentence, when a Current events item gives one. */
  opening?: { text: string; cite: string } | undefined;
}

const DEATHS =
  /\bdeath toll\b|\b\d[\d,]* deaths\b|\bdeaths of (?:over |at least |about |more than )?\d/i;

const answers = (c: StoryCaption) =>
  c.job === "who" && /\b(?:denied|denies|fabricated|rejected)\b/.test(c.text) ? 1 : 0;

const LIMIT: Record<Job, number> = { happened: 2, where: 1, who: 2, how: 3, changed: 2, next: 1 };
const MOST = 8;
/** Letters in all captions together: about a minute, read aloud. */
const ROOM = 900;

/** A person named without a word on who they are: a stranger can't place them. */
const ROLE =
  /\b(?:president|minister|secretary|senator|general|leader|chief|captain|officer|judge|mayor|ambassador|governor|king|queen|pope|director|chairman|spokes\w+|prosecutor)\b/i;
const ORGANISATION =
  /\b(?:Agency|Union|Airport|Bureau|League|States|Kingdom|Party|Court|Council|Tribunal|Force|Harbor|Bay|City|Republic|Nations|Islands?|Ministry|Department|North|South|East|West|New|San|Saint)\b/;
function stranger(text: string, known: ReadonlySet<string>): boolean {
  return [...text.matchAll(/(?<=[a-z,"] )\p{Lu}\p{Ll}+(?: \p{Lu}[\p{Ll}-]+)+/gu)].some(
    (m) =>
      !ORGANISATION.test(m[0]) &&
      !ROLE.test(text.slice(Math.max(0, m.index - 45), m.index + m[0].length)) &&
      !m[0].split(" ").some((w) => known.has(w)),
  );
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** When a sentence of the history says it was, for telling it in order; undated ones first. */
function when(text: string, year: number): number {
  const y = [...text.matchAll(/\b(?:19|20)\d{2}\b/g)].map((m) => Number(m[0])).at(0);
  const month =
    /\b(\d{1,2} )?(January|February|March|April|May|June|July|August|September|October|November|December)\b(?: (\d{1,2})\b)?/.exec(
      text,
    );
  if (!y && !month) return 0;
  const m = month ? MONTHS.indexOf((month[2] ?? "").slice(0, 3).toLowerCase()) : 11.5;
  return (y ?? year) * 400 + m * 31 + Number(month?.[1] ?? month?.[3] ?? 0);
}

/** The event's captions in story order; empty when its article can't tell it. */
export function tellStory(input: StoryInput): StoryCaption[] {
  const { own, date, read } = input;
  const subject = plainName(input.article);
  const wide = read(input.reports);
  const about = read(subject).what;
  const ITEM = "Current events";
  const items = (input.items ?? []).flatMap(({ id, text }) =>
    splitSentences(text).map((t) => ({ section: ITEM, text: t, index: -2, id })),
  );
  const all: (Sentence & { id?: string })[] = [...input.sentences, ...items];
  const cite = (s: Sentence & { id?: string }) => s.id ?? `wiki:rev:${input.revid}:${s.index}`;
  const known = new Set(
    [input.article, input.reports, ...input.sentences.slice(0, 1).map((s) => s.text)]
      .join(" ")
      .split(/[^\p{L}-]+/u),
  );
  const days = (s: Sentence) => {
    const m = dateMatch(s.text, date);
    if (!m || m.month) return undefined;
    // "Until January 4", read in the last days of December: next year's.
    return !m.withYear && m.days < -300 ? m.days + 365 : m.days;
  };
  // In a person's article the event has its own section: the one that dates a sentence to it.
  /** How much a sentence shares with what the newsrooms reported, beyond the subject's name. */
  const common = (s: Sentence) => {
    const t = read(s.text);
    return shared(
      { what: new Set([...t.what].filter((w) => !about.has(w))), where: t.where },
      wide,
    );
  };

  // Dates without a year fall in every year of a life: the one the reports share most is it.
  const event = own
    ? undefined
    : all
        .filter((s) => s.section && Math.abs(days(s) ?? 99) <= 2 && common(s) >= 1.5)
        .sort((a, b) => common(b) - common(a))[0];
  if (!own && !event) return [];
  const home = event?.section;
  const year = Number(date.slice(0, 4));
  /** A turning point of the last three years. */
  const recent = (text: string) =>
    [...text.matchAll(/\b(?:19|20)\d{2}\b/g)].some((m) => year - Number(m[0]) <= 3);

  const jobOf = (s: Sentence): Job | undefined => {
    const d = days(s);
    if (s.section === ITEM)
      return recent(s.text) && !/\b20\d{2}-/.test(s.text) && s.text.length < 160
        ? "how"
        : undefined;
    if (ASIDE.test(s.section) && !NEXT.test(s.text)) return undefined;
    // "If the term ends early …" is a rule, not news.
    if (OPINION.test(s.text) || /^(?:If|Under|Unless)\b|\bmust\b/.test(s.text)) return undefined;
    // "His time in power": whose, when nobody has been named?
    if (own && /^(?:[^A-Z]|^.)[^A-Z]*\b(?:he|she|his|her|him)\b/.test(s.text)) return undefined;
    // The future only counts from sentences about now: a plan of last month is history.
    if (
      NEXT.test(s.text) &&
      !/background|prelude|history/i.test(s.section) &&
      (own || s.section === home)
    )
      return d !== undefined && d < -3 ? undefined : "next";
    if (!own) {
      if (s.index === 0) return "who";
      if (event && s.section === home)
        return s.index < event.index ? "how" : s.index <= event.index + 1 ? "happened" : "changed";
      // Elsewhere in a life: only a dated turning point that the event's reports name too.
      return recent(s.text) && common(s) >= 1.5 && (d === undefined || d < -2) ? "how" : undefined;
    }
    if (s.section === "") {
      if (s.index === 0) return "happened";
      if (/\b(?:followed|came after|led to|was sparked by|began (?:after|when))\b/.test(s.text))
        return "how";
      if (/\b(?:said|says|stated|described|denied)\b/.test(s.text)) return "who";
      return /\b(?:injured|killed|dead|hit|destroyed|missing|displaced)\b/.test(s.text)
        ? "happened"
        : undefined;
    }
    const job = SECTION.find(([, re]) => re.test(s.section))?.[0];
    // Rescue and mourning come after, whatever the section is called.
    if (
      /^(?:accident|flight|timeline)/i.test(s.section) &&
      /\bafter the |\b(?:survivors?|rescue|hospital|killed)\b/.test(s.text)
    )
      return "changed";
    // Counts of the injured change by the hour and belong to the opening.
    if (job === "who" && /\b(?:injur\w+|wounded|hospital\w*|number of)\b/.test(s.text))
      return undefined;
    // A country's history is not this event's: the background is of the last years.
    if (job === "how" && /\b(?:19|20)\d{2}\b/.test(s.text) && !recent(s.text)) return undefined;
    if (job === "how" && s.section && !/^(?:accident|flight|timeline)/i.test(s.section)) {
      // "Bauchi is a predominantly Muslim state": a fact about the place, not how it came to this.
      if (/^[^,]{2,60}? (?:is|are|was|were) (?:an?|the|one of) /.test(s.text)) return undefined;
      if (!/\b(?:19|20)\d{2}\b/.test(s.text) && d === undefined && common(s) < 1.5)
        return undefined;
    }
    if (job) return job;
    if (input.countries?.includes(s.section)) return "changed";
    // The section of the event itself ("Attack"): who says what it was for.
    return /\b(?:targeted|aimed at|ordered)\b/.test(s.text) ? "who" : undefined;
  };

  const score = (s: Sentence, job: Job) => {
    const d = days(s);
    return (
      Math.min(4, common(s)) +
      (s.section === "" && job !== "how" ? 3 : 0) +
      (job === "who" && /\b(?:targeted|aimed at|accused|denied|fabricated)\b/.test(s.text)
        ? 4
        : 0) +
      (/^In response to\b/.test(s.text) ? 4 : 0) +
      (/\b(?:death sentence|sentenced to death|life sentence|resigned|overthrown|declared war|ceasefire)\b/.test(
        s.text,
      )
        ? 3
        : 0) +
      // The moment itself, in the story of an accident.
      (/\b(?:lost contact|crashed|collided|collapsed|exploded|caught fire|sank|derailed)\b/.test(
        s.text,
      )
        ? 4
        : 0) +
      (job === "changed" && d !== undefined ? 3 : 0) +
      (job === "how" && /\b(?:followed|because)\b/.test(s.text) ? 4 : 0) +
      (job === "how" && /\b(?:19|20)\d{2}\b/.test(s.text) ? 2 : 0) +
      (/\b(?:confirmed|recovered|convicted|sentenced?|resigned|executive order)\b/.test(s.text)
        ? 2
        : 0) -
      (/"/.test(s.text) ? 1 : 0) -
      (stranger(s.text, known) ? 4 : 0) -
      Math.max(0, s.text.length - 120) / 40
    );
  };

  const told = new Set<string>();
  const out: StoryCaption[] = [];
  const add = (job: Job, text: string, id: string, index: number) => {
    out.push({ job, text, cite: id, index });
    const t = read(text);
    for (const w of [...t.what, ...t.where]) told.add(w);
  };
  if (input.opening) add("happened", input.opening.text, input.opening.cite, -1);
  const toll = input.opening ? deathToll(input.opening.text) : undefined;

  // The end is chosen before the middle, so a long history never crowds out what comes next.
  const room = (text: string) =>
    out.length < MOST && out.reduce((n, c) => n + c.text.length, text.length) <= ROOM;
  const sayable = (s: (typeof all)[number]) =>
    trimmed(s.index === 0 && !own ? s.text.replace(/ \([^)]*\)/, "") : s.text);
  // Then how it came to this, before a second change: the why matters more.
  const turns: [Job, number][] = [
    ["happened", LIMIT.happened],
    ["where", LIMIT.where],
    ["who", LIMIT.who],
    ["next", LIMIT.next],
    ["how", 1],
    ["changed", 1],
    ["how", LIMIT.how],
    ["changed", LIMIT.changed],
  ];
  /** How much of a text has been told already, 0 to 1. */
  const stale = (text: string) => {
    const words = [...read(text).what];
    return words.filter((w) => told.has(w)).length / Math.max(1, words.length);
  };
  for (const [job, limit] of turns) {
    // Nothing the newsrooms spoke of, nor any mark of weight: not worth a caption.
    const options = all
      .filter((s) => jobOf(s) === job)
      .flatMap((s) => {
        const text = sayable(s);
        // Another count of the dead than the opening's is an old one, the same one a repeat.
        if (!text) return [];
        // A count of the dead needs its source and time: only the opening gives one. Once it
        // has, any other word on the dead is an older count or a repeat.
        if (deathToll(text) !== undefined || DEATHS.test(text)) return [];
        if (toll !== undefined && /\b(?:killed|dead|died|deaths?|bodies)\b/.test(text)) return [];
        const n = score(s, job);
        return n > 0 || job === "how" || job === "next" ? [{ s, text, n }] : [];
      });
    while (options.length && out.filter((c) => c.job === job).length < limit) {
      // Weighed again after each choice: what it says is no longer new.
      const weight = (x: (typeof options)[number]) => x.n - 5 * stale(x.text);
      options.sort((x, y) => weight(y) - weight(x) || x.s.index - y.s.index);
      const { s, text } = options.shift() as (typeof options)[number];
      if (!room(text) || !isNews(read(text), told, 0.4)) continue;
      if (out.some((c) => c.cite === cite(s))) continue;
      // Leaning on the sentence before is fine right after that very sentence: it comes along.
      if (
        LEANS.test(text) &&
        !out.some((c) => c.cite === `wiki:rev:${input.revid}:${s.index - 1}`)
      ) {
        const prev = input.sentences.find((x) => x.index === s.index - 1);
        const role = prev && jobOf(prev);
        const lead = prev && sayable(prev);
        const fits = role === job ? limit - out.filter((c) => c.job === job).length >= 2 : true;
        if (!lead || LEANS.test(lead) || !fits || !room(text + lead)) continue;
        if (role !== job && !(role === "changed" && job === "next")) continue;
        add(role, lead, cite(prev), prev.index);
      }
      add(job, text, cite(s), s.index);
    }
  }
  // "Officials with the agency promised …" comes straight after the sentence naming the agency.
  const leansOn = out.find((c) => c.job === "next" && LEANS.test(c.text))?.index;
  const lead = (c: StoryCaption) =>
    c.job === "changed" && leansOn !== undefined && c.index === leansOn - 1 ? 1 : 0;
  return out.sort(
    // A denial is told after the claim it answers.
    (a, b) =>
      JOBS.indexOf(a.job) - JOBS.indexOf(b.job) ||
      answers(a) - answers(b) ||
      lead(a) - lead(b) ||
      (a.job === "how" ? when(a.text, year) - when(b.text, year) : 0) ||
      a.index - b.index,
  );
}

/**
 * Why these captions are not one event's story, or nothing. `belongs` lists the evidence that is
 * about the event: its reports, its Current events item, its own article's sentences.
 */
export function storyErrors(captions: StoryCaption[], belongs: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  captions.forEach((c, i) => {
    if (!JOBS.includes(c.job)) errors.push(`caption ${i + 1} has no job: ${c.text}`);
    if (!belongs.has(c.cite)) errors.push(`caption ${i + 1} cites ${c.cite}, not about this event`);
    const last = captions[i - 1];
    if (LEANS.test(c.text) && last?.index !== c.index - 1)
      errors.push(`caption ${i + 1} leans on a sentence that isn't there: ${c.text}`);
    if (last && JOBS.indexOf(c.job) < JOBS.indexOf(last.job))
      errors.push(`caption ${i + 1} (${c.job}) comes after ${last.job}`);
    if (c.text.length > MAX_CAPTION || /…/.test(c.text))
      errors.push(`caption ${i + 1} is cut or too long`);
    if (captions.findIndex((x) => x.text === c.text) !== i)
      errors.push(`caption ${i + 1} repeats another`);
  });
  if (captions.length && captions[0]?.job !== "happened")
    errors.push("doesn't open on what happened");
  return errors;
}
