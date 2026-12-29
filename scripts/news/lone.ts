// Which lone reports get a card on Now (ADR-0023, update of 29 December 2026): hard news about
// one event that one outlet has reported so far. A card shows the outlet's own headline, so the
// headline is all there is to judge by, and the rule is strict: a report must say that something
// happened, and anything that looks like comment, a feature, a statement, sport or showbiz is
// left out. In doubt, out. Pure.
import type { Cluster, Headline } from "../../src/scene/headlines.ts";
import { peopleIn } from "../../src/scene/newsworthy.ts";
import type { Topic } from "../../src/scene/topics.ts";
import { independentOutlets } from "../../src/scene/wire.ts";
import { privatePeople } from "../lenses/private-people.ts";
import { isTitleCase, stem, words } from "./text.ts";

/** Pages that aren't news reports, by their address. */
const NOT_NEWS_PATH =
  /\/(?:videos?|gallery|pictures?|live(?:blog)?|audio|podcasts?|programmes?|opinions?|opinion-and-analysis|op-ed|editorials?|commentisfree|features?|sports?|football|cricket|culture|music|film|books|tv-and-radio|stage|games|food|fashion|lifeandstyle|lifestyle|travel|entertainment|health-investigations|investigations|nils-pratley-on-finance)\//i;
/** … and by the section the feed gives. */
const NOT_NEWS_SECTION =
  /\b(?:opinions?|analysis|features?|interview|tv shows|show types|sports?|football|cricket|rugby|tennis|music|television|tv ratings|baking|food|museums|culture|lifestyle|entertainment|celebrity|bollywood|hollywood|books|theatre|fashion|travel|gambling)\b/i;
const NOT_NEWS_TOPICS: readonly Topic[] = ["sports", "culture"];

/** Headlines that explain, review, list or show instead of reporting. */
const NOT_A_REPORT =
  /\?|^\W*(?:why|how|what|who|when|where|which|inside|meet|watch|photos?|video|replay|live|quiz|fact.check|opinion|analysis|exclusive|special report|interview|explain(?:ed|er)|listen|from|as|if|can|could|are|is|do|does|will|should|in|no)\b|\b(?:live(?: updates?)?|briefing|newsletter|explained|key (?:takeaways|moments)|takeaways|what we know|so far|in pictures|week in|rewind|winners and losers|things to|reasons (?:to|why)|seen and heard|a history of|divorce|heroine?|storms (?:into|out|past|to|central)|grow(?:s|ing)? (?:less|more)|briefs?|roundup|politics watch|experts?|analysts?|scientists?|study|survey|thinktank|poll finds|fears?|hopes?|(?:tightrope|nightmare|dream|heartbreak|psychology))\b\s*|\s\|\s|\b(?:daily|today)\b.*\b20\d\d$|\((?:pt|part)\.? ?\d/i;

/** What people say about events, ask for, or do for show. Not an event of its own. */
const STATEMENT =
  /\b(?:says?|said|tells?|warns?|warned|urges?|urged|calls?|called|vows?|pledges?|promises?|hails?|praises?|mourns?|condemns?|slams?|blasts?|denounces?|criticis\w+|criticiz\w+|celebrates?|honou?rs?|honou?red|commends?|congratulat\w+|assures?|reaffirms?|reiterates?|believes?|thinks?|reveals?|insists?|claims?|claimed|den(?:y|ies|ied)|dismiss(?:es)?|rejects?|accuses?|accused|faults?|challenges?|expresses|stresses|highlights?|supports?|advocates?|campaigners?|activists?|reacts?|reactions?|plead(?:s)? for|asks?|demands?|seeks?|mulls?|considers?|could|may|might|should|expects?|expected|set to|plans? to|aims?|prepares?|preparing|eyes|poised|likely|reportedly|reported|rumou?rs?|threatens?|promot\w+|festive|birthday|memorial|visits?|woos|empowers?|donates?|cheer|ceremony|wishes|message|intensif\w+|boost(?:s|ed|ing)?|upgrades?|optimis\w+)\b/i;
/** A statement at the end only names the source: "…, health ministry says". */
const SOURCE_TAIL = /(?:,| -| –)\s*[^,]{2,60}\b(?:says?|said|reports?|reported|announces)\s*$/i;

/** Something happened. Each entry names the event itself, not a word about it. */
const EVENTS: readonly RegExp[] = [
  // Deaths, injuries, rescues.
  /\b(?:kill(?:s|ed)?|dead|die|dies|died|deaths?|death toll|drown(?:s|ed)?|injur(?:es|ed)|wound(?:s|ed)|missing|stranded|rescued?|bodies|body|found (?:dead|alive)|executes?|executed)\b/i,
  // Disasters, accidents, disease.
  /\b(?:earthquake|quake|tsunami|eruption|erupts|floods?|flooding|landslides?|mudslides?|avalanche|cyclone|hurricane|typhoon|tornado|storms?|heatwave|drought|(?:bush|wild)fires?|blaze|inferno|explosions?|explodes?|blasts?|crash(?:es|ed)?|collapses?|collapsed|derail(?:s|ed|ment)|capsiz\w+|sinks?|sank|overturns?|overturned|outbreak|cholera|ebola|epidemic|blackout|power cuts?|evacuat(?:es?|ed|ion)|displaced|homeless|stampede|crush)\b/i,
  // Violence.
  /\b(?:airstrikes?|air (?:strikes?|raids?)|missiles?|shell(?:s|ed|ing)|bomb(?:s|ed|ing|ard|ards)|gunmen|shooting|ambush\w*|clash(?:es|ed)?|raids?|raided|attack(?:s|ed)?|struck|hijack\w*|kidnap(?:s|ped)?|abduct(?:s|ed)?|hostages?|coup|offensive|launch(?:es|ed)? operation|advances? in|ceasefire|swap(?:s|ped)?|cyber-?attack)\b/i,
  // Courts, police, borders.
  /\b(?:arrest(?:s|ed)?|detain(?:s|ed)?|charged|convicted|sentence[sd]?|jail(?:s|ed)?|plead(?:s|ed)? guilty|court (?:finds?|rules?|suspends?|upholds?|bans?|orders?|blocks?|overturns|convicts|strikes)|suspends?|suspended|upholds?|bans?|banned|bars|barred|blocks|seizes?|seized|seizure of|busts?|intercepts?|extradit\w+|expels?|expelled|deports?|deported|fined|prosecution|crackdown|sanctions|sues)|\bheld (?:over|in|after|for)\b\b/i,
  // Power, laws, votes.
  /\b(?:resigns?|resigned|quits|steps down|appoints?|appointed|sworn in|takes charge|dissolves|impeach\w*|elected|wins (?:the )?(?:election|vote|presidency)|(?:votes|voted) (?:to|for|against)|signs?|signed|approves?|approved|passes|repeals|declares?|declared|recogni[sz]es|(?:cuts|breaks|severs|restores) (?:diplomatic )?ties|boycott(?:s|ing)?|phased out|withdraws?|scraps|abolish\w*|announces?|announced)\b/i,
  // Work, services, money.
  /\b(?:strike (?:halts|begins|shuts|hits|disrupts|closes|by)|tube strike|rail strike|workers strike|walk ?out|general strike|halts?|halted|shuts?|shut down|closes|closed|cancel(?:s|led)|grounded|administration|bankrupt\w*|insolven\w+|lay(?:s)? off|layoffs|job cuts|cuts? \d[\d,]* jobs|raises? (?:interest )?rates?|cuts? (?:interest )?rates?|rate (?:cut|rise|hike)|defaults?|devalu\w+|record (?:high|low)|resumes?|takes? over|acquires?|merger)\b/i,
];

/** Crime or violent death: a private person's name may stand in the headline. */
const CRIME_OR_DEATH =
  /\b(?:kill\w*|dead|die[sd]?|deaths?|murder\w*|manslaughter|slain|shot|shooting|stab\w*|rape\w*|rapist|abus\w+|assault\w*|kidnap\w*|abduct\w*|missing|drown\w*|injur\w+|crash\w*|body|bodies|suicide|hostages?|arrest\w*|detain\w*|detention|held|charged|charges|convict\w*|sentenc\w*|jail\w*|prison\w*|imprison\w*|guilty|court|trial|police|suspects?|accused|fined|fraud|deport\w*|extradit\w*|victims?|bullets?|gun\w*|knife\w*|massacre\w*|execut\w*|tortur\w*|hanged|widow|mother|father|son|daughter|family)\b/i;

/** What the whole run knows, to tell names from words. */
export interface LoneContext {
  /** Words (stemmed) seen in lower case in some headline: not names, whatever their capital here. */
  common: ReadonlySet<string>;
  /** Hides the places a text names (Placer.mask). */
  mask: (text: string) => string;
  /** The country (alpha-2) a text names, if it names one. */
  country: (text: string) => string | undefined;
}

/** Every word written in lower case in a headline that isn't in Title Case. */
export function commonWords(titles: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const t of titles)
    if (!isTitleCase(t))
      for (const m of t.matchAll(/(?<![\p{L}'’-])\p{Ll}{2,}/gu)) out.add(stem(m[0]));
  return out;
}

/** Capitalised everyday words the news of one day may never write in lower case. */
const ALSO_COMMON = new Set(
  `monday tuesday wednesday thursday friday saturday sunday january february march april may june
  july august september october november december christmas new year police court supreme ministry
  minister president government army navy coast guard airport hospital university school parliament
  senate house church mosque river lake mount island beach islands sea gulf strait north south east
  west northern southern eastern western central el niño nino boxing day christian muslim jewish hindu
  african european asian american western latin arab un eu us uk usa man men woman women boy girl two three four five six
  seven eight nine ten dozens hundreds thousands state city county district province region
  palestinian palestinians nationwide gunman gunmen tourist tourists passenger passengers driver
  drivers villagers residents workers miners soldiers troops protesters migrants refugees pilgrims
  students militants bandits rebels jihadists officers teenager toddler brothers sisters bus train
  ferry boat plane truck helicopter open mine shaft pit well bridge building house houses drown
  drowns drowned damaged fire fires flood floods storm landslide explosion blast accident dead
  injured missing year olds old`.split(/\s+/),
);

/**
 * Whether a headline about crime or death may name a private person. We can't reword an outlet's
 * headline, so the report is left out unless every capitalised word is a place, an acronym or
 * an everyday word. A public figure's name leaves it out too: telling them apart is not a job
 * for a rule.
 */
export function mayNamePrivate(title: string, ctx: LoneContext): boolean {
  if (privatePeople([title], "").length) return true;
  if (!CRIME_OR_DEATH.test(title)) return false;
  const rest = ctx.mask(title.replace(/^[^:]{2,40}:\s+/, ""));
  return [...rest.matchAll(/(?<![\p{L}\d-])\p{Lu}[\p{L}'’]+(?:-[\p{L}'’]+)*/gu)].some(([w]) => {
    if (/^\p{Lu}{2,}s?$/u.test(w)) return false;
    return !w
      .toLowerCase()
      .replace(/['’]s$/, "")
      .split("-")
      .every((p) => ctx.common.has(stem(p)) || ALSO_COMMON.has(p));
  });
}

/**
 * Why a lone report gets no card, or undefined when it is hard news about one event. An agency's
 * report that several outlets chose to carry (`carried`) is news even when it is a statement
 * ("SpaceX says it slowed Starlink in Ukraine …", three outlets, December 2026).
 */
export function whyNoCard(
  h: Pick<Headline, "title" | "url" | "section">,
  topic: Topic,
  ctx: LoneContext,
  carried = false,
): string | undefined {
  if (NOT_NEWS_TOPICS.includes(topic)) return "sport or culture";
  if (NOT_NEWS_PATH.test(new URL(h.url).pathname)) return "not a news page";
  if (h.section && NOT_NEWS_SECTION.test(h.section)) return "not a news section";
  // The country AllAfrica puts first is not the headline.
  const title = h.title.replace(/^[\p{L}. ]{2,30}:\s+/u, "");
  if (NOT_A_REPORT.test(h.title) || NOT_A_REPORT.test(title)) return "explains or lists";
  // "… is ditching the ban on gas appliances. But that won't fix …": a second sentence comments.
  if (/\p{Ll}[.!] \p{Lu}\p{Ll}/u.test(title)) return "explains or lists";
  // "Increasing Attacks … Harm Us All - UN Rights Chief": AllAfrica's way to name a speaker.
  if (
    !carried &&
    / [-–] [^-–]{2,40}$/.test(title) &&
    !EVENTS.some((e) => e.test(title.split(/ [-–] /).at(-1) ?? ""))
  )
    return "a statement or a plan";
  // A headline that opens with a quote, or is mostly one, is about what someone said.
  if (/^["“‘'🔴]/u.test(title)) return "a quote";
  if (/[“‘"][^”’"]{12,}[”’"]/.test(title)) return "a quote";
  const told = title.replace(SOURCE_TAIL, "");
  if (!carried && STATEMENT.test(told)) return "a statement or a plan";
  if (!carried && !EVENTS.some((e) => e.test(told))) return "no event";
  // "US attacks Cuba" is a whole war, not one event.
  if (telling(title).size < 2) return "too vague";
  if (mayNamePrivate(h.title, ctx)) return "may name a private person";
  return undefined;
}

/** Words so common in the news that sharing them says nothing about sharing an event. */
const GENERIC = new Set(
  words(
    `people person man men woman women police officer official government minister president state
    country national city town killed kills dead death dies died injured hit hits hundreds thousands
    dozens million billion army commander troops military record high year years day days week month december january christmas
    ahead charged arrested arrest taken takes deadly fatal end ends start
    first second new storm rain accident boat home resident launch target border flood niño linked
    shut close airspace two three four five six seven eight nine ten least attack war court election party
    president leader group force forces security warning report north south east west`,
  ),
);
const telling = (title: string) => new Set(words(title).filter((w) => !GENERIC.has(w)));

/**
 * Whether other headlines already tell this event, though they weren't grouped with it: then
 * "reported by one outlet" would be false. Two telling words in common are enough to doubt it.
 */
export function toldElsewhere(title: string, others: readonly string[], ctx: LoneContext): boolean {
  // A place counts as one word, whatever its name ("Hong Kong") or the part named ("Havana").
  const own = telling(ctx.mask(title));
  const where = ctx.country(title);
  return others.some((o) => {
    const shared = [...telling(ctx.mask(o))].filter((w) => own.has(w)).length;
    return shared >= 2 || (shared === 1 && !!where && ctx.country(o) === where);
  });
}

/** Cards in the whole day, and from one outlet: a list to read through, not a second feed. */
export const MAX_CARDS = 20;
export const MAX_PER_OUTLET = 4;

/** How much a card is worth showing: fresh, placed, and many people affected. */
function worth(h: Headline, placed: boolean, now: number): number {
  const hours = Math.max(0, now - Date.parse(h.t)) / 3_600_000;
  const { count, harm } = peopleIn(h.title);
  return (
    3 * Math.exp(-hours / 8) +
    (placed ? 1 : 0) +
    Math.min(4, Math.log10(1 + count)) * (harm ? 1 : 0.6)
  );
}

/**
 * The stories that get a card: lone reports of the last 24 hours that pass whyNoCard and that no
 * other outlet's headline tells, the best first, a few per outlet.
 */
export function pickCards(
  lone: readonly Cluster[],
  headlines: readonly Headline[],
  ctx: LoneContext,
  now: number,
): Cluster[] {
  const byId = new Map(headlines.map((h) => [h.id, h]));
  const fit = lone.flatMap((cluster) => {
    const own = cluster.headlines.flatMap((id) => byId.get(id) ?? []);
    const newest = [...own].sort((a, b) => b.t.localeCompare(a.t))[0];
    if (!newest || independentOutlets(own).length !== 1) return [];
    if (now - Date.parse(newest.t) > 24 * 3_600_000) return [];
    // Every headline the card could show must pass, copies in other outlets included.
    const carried = new Set(own.map((h) => h.outlet)).size > 1;
    if (own.some((h) => whyNoCard(h, cluster.topic, ctx, carried))) return [];
    // The feed names Mozambique and the map says the Gaza Strip: a card would mislead.
    const said = ctx.country(/^([^:]{2,40}):\s/.exec(newest.title)?.[1] ?? "");
    if (said && cluster.place && cluster.place.country !== said) return [];
    const ids = new Set(cluster.headlines);
    const outlets = new Set(cluster.outlets);
    const others = headlines.filter((h) => !ids.has(h.id) && !outlets.has(h.outlet));
    if (
      toldElsewhere(
        newest.title,
        others.map((h) => h.title),
        ctx,
      )
    )
      return [];
    return [
      {
        cluster,
        outlet: newest.outlet,
        title: newest.title,
        worth: worth(newest, !!cluster.place, now),
      },
    ];
  });
  const per = new Map<string, number>();
  const shown: string[] = [];
  return fit
    .sort((a, b) => b.worth - a.worth)
    .filter(({ outlet, title }) => {
      // One event, one card, when an outlet wrote about it twice.
      if (toldElsewhere(title, shown, ctx)) return false;
      const n = (per.get(outlet) ?? 0) + 1;
      per.set(outlet, n);
      if (n > MAX_PER_OUTLET) return false;
      shown.push(title);
      return true;
    })
    .slice(0, MAX_CARDS)
    .map((f) => f.cluster);
}
