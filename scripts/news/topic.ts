// The topic of a story from its headlines' words and the feeds' own sections. Pure.
// Keyword rules, not a model: predictable, testable, free. Each headline votes; the cluster
// takes the topic with most votes, ties broken by the order of RULES (more specific first).
import type { Topic } from "../../src/scene/topics.ts";

/**
 * Lower-case phrases matched at word starts ("flood" matches "floods", "flooding"). A phrase
 * ending in "$" must end with the word too (a plural allowed): "author$" is not "authorities".
 */
const RULES: [Topic, string[]][] = [
  [
    "conflict",
    [
      "war",
      "airstrike",
      "air strike",
      "drone strike",
      "missile",
      "shelling",
      "troops",
      "ceasefire",
      "truce",
      "militant",
      "insurgen",
      "rebel",
      "invasion",
      "offensive",
      "hostage",
      "frontline",
      "front line",
      "hamas",
      "hezbollah",
      "houthi",
      "jihadist",
      "islamic state",
      "al-shabaab",
      "rapid support forces",
      "m23",
      "massacre",
      "genocide",
      "armed forces",
      "army",
      "military",
      "battle",
      "occupied",
      "bombard",
      "warplane",
      "soldier",
      "idf",
      "nato",
    ],
  ],
  [
    "disaster",
    [
      "earthquake",
      "quake",
      "tsunami",
      "flood",
      "landslide",
      "cyclone",
      "hurricane",
      "typhoon",
      "storm",
      "wildfire",
      "bushfire",
      "volcano",
      "eruption",
      "crash",
      "collision",
      "collid",
      "derail",
      "capsiz",
      "shipwreck",
      "sink",
      "sank",
      "sinking",
      "drown",
      "avalanche",
      "heatwave",
      "collapse",
      "blaze",
      "evacuat",
      "mudslide",
      "tornado",
      "death toll",
    ],
  ],
  [
    "climate",
    [
      "climate",
      "cop31",
      "cop30",
      "emission",
      "carbon",
      "net zero",
      "fossil fuel",
      "renewable",
      "deforestation",
      "biodiversity",
      "glacier",
      "sea level",
      "pollution",
      "environment",
      "global warming",
    ],
  ],
  [
    "health",
    [
      "health",
      "hospital",
      "virus",
      "outbreak",
      "cholera",
      "ebola",
      "mpox",
      "measles",
      "malaria",
      "vaccin",
      "pandemic",
      "cancer",
      "disease",
      "doctor",
      "nurse",
      "medic",
      "who chief",
      "dengue",
      "obesity",
      "mental health",
    ],
  ],
  [
    "sports",
    [
      "football",
      "soccer",
      "world cup",
      "premier league",
      "champions league",
      "olympic",
      "tennis",
      "cricket",
      "rugby",
      "golf",
      "formula one",
      "formula 1",
      "grand prix",
      "nba",
      "nfl",
      "striker",
      "goalkeeper",
      "coach",
      "championship",
      "tournament",
      "marathon",
      "boxing",
      "ufc",
      "athlete",
      "medal",
      "match",
      "fifa",
      "uefa",
      "wimbledon",
      "derby",
    ],
  ],
  [
    "tech",
    [
      "artificial intelligence",
      "ai ",
      "ai-",
      "chatbot",
      "tech",
      "chip",
      "semiconductor",
      "openai",
      "nvidia",
      "microsoft",
      "google",
      "apple",
      "meta ",
      "tiktok",
      "cyber",
      "hacker",
      "hack",
      "software",
      "internet",
      "social media",
      "robot",
      "smartphone",
      "data breach",
      "startup",
      "silicon valley",
      "app store",
      "algorithm",
    ],
  ],
  [
    "science",
    [
      "space",
      "nasa",
      "rocket",
      "satellite",
      "moon",
      "mars",
      "asteroid",
      "telescope",
      "scientist",
      "researcher",
      "study find",
      "fossil",
      "dinosaur",
      "species",
      "astronaut",
      "spacex",
      "physics",
      "archaeolog",
    ],
  ],
  [
    "crime",
    [
      "police",
      "arrest",
      "court",
      "trial",
      "sentenced",
      "jailed",
      "prison",
      "murder",
      "gunman",
      "shooting",
      "stabbing",
      "fraud",
      "corruption",
      "charged",
      "convicted",
      "verdict",
      "lawsuit",
      "judge",
      "extradit",
      "smuggl",
      "cartel",
      "gang",
      "killer",
      "kidnap",
      "trafficking",
    ],
  ],
  [
    "business",
    [
      "economy",
      "economic",
      "inflation",
      "interest rate",
      "house price",
      "borrowing cost",
      "central bank",
      "stock",
      "market",
      "shares",
      "trade",
      "tariff",
      "gdp",
      "recession",
      "oil price",
      "profit",
      "bank",
      "debt",
      "imf",
      "world bank",
      "budget",
      "investment",
      "jobs",
      "unemployment",
      "currency",
      "export",
      "import",
      "company",
      "billion",
      "ceo",
      "merger",
      "airline",
    ],
  ],
  [
    "politics",
    [
      "election",
      "vote",
      "voter",
      "president",
      "prime minister",
      "parliament",
      "senate",
      "congress",
      "government",
      "minister",
      "opposition",
      "coalition",
      "protest",
      "referendum",
      "impeach",
      "resign",
      "sanction",
      "summit",
      "diplomat",
      "policy",
      "party",
      "campaign",
      "coup",
      "lawmaker",
      "white house",
      "kremlin",
      "downing street",
      "ballot",
      "polls",
      "trump",
      "press secretary",
      "security council",
      "u.n. ",
      "cabinet",
    ],
  ],
  [
    "culture",
    [
      "film",
      "premiere",
      "movie",
      "music",
      "album",
      "singer",
      "actor",
      "actress",
      "festival",
      "museum",
      "novel$",
      "author$",
      "oscar",
      "grammy",
      "fashion",
      "celebrity",
      "tv series",
      "concert",
      "artist",
      "box office",
      "netflix",
      "pop star",
      "rapper",
      "theatre",
      "booker",
    ],
  ],
];

/** Attacks by armed forces, not a train strike or an attack on a temple. */
const ARMED =
  /\b(?:(?:us|u\.s\.|russian|israeli|iranian|american|ukrainian|military|air) (?:air)?(?:strikes?|attacks?)|(?:trump['’]s|us|u\.s\.) (?:strikes?|attacks?) on|strikes? on (?=\p{Lu})(?!Mon|Tue|Wed|Thu|Fri|Sat|Sun|New Year|Christmas)|(?:us|u\.s\.|trump) (?:attack(?:s|ed)?|str(?:ikes?|uck)) (?=\p{Lu}))/iu;
/** "Trade verbal blows": nobody buys or sells anything. */
const TRADE_BLOWS =
  /\btrad(?:e|es|ed|ing) (?:\w+ )?(?:blows|barbs|insults|accusations|fire|places|blame|threats)\b/gi;

/** Feed sections that settle the topic outright (DW's dc:subject, AllAfrica's categories). */
const SECTIONS: [RegExp, Topic][] = [
  [/^sport|football|soccer/i, "sports"],
  [/environment|climate/i, "climate"],
  [/^science|space/i, "science"],
  [/technology|^tech/i, "tech"],
  [/^health/i, "health"],
  [/^business|econom|finance|markets/i, "business"],
  [/^culture|arts|entertainment|music|film/i, "culture"],
  [/conflict|war|military/i, "conflict"],
];

function votes(title: string): Map<Topic, number> {
  const text = ` ${title.replace(TRADE_BLOWS, "").toLowerCase().replace(/[’']/g, "'")} `;
  const out = new Map<Topic, number>();
  for (const [topic, phrases] of RULES) {
    let n = 0;
    for (const phrase of phrases) {
      const whole = phrase.endsWith("$");
      const p = whole ? phrase.slice(0, -1) : phrase;
      // Word start: "war" must not match "award" or "toward"; trailing letters are allowed.
      for (let i = text.indexOf(p); i > 0; i = text.indexOf(p, i + 1)) {
        if (/[a-z0-9]/.test(text[i - 1] ?? "")) continue;
        // Short words (and "$" phrases) must end there too, plural allowed: "war" is not
        // "warning", "author" is not "authorities".
        const after = text.slice(i + p.length, i + p.length + 2);
        if ((whole || p.length <= 4) && /^[a-z0-9]/.test(after) && !/^s[^a-z0-9]/.test(after))
          continue;
        n++;
        break;
      }
    }
    if (topic === "conflict" && ARMED.test(title)) n++;
    if (n) out.set(topic, n);
  }
  return out;
}

export function topicOf(items: { title: string; section?: string | undefined }[]): Topic {
  const tally = new Map<Topic, number>();
  for (const { title, section } of items) {
    const fromSection = section ? SECTIONS.find(([re]) => re.test(section))?.[1] : undefined;
    if (fromSection) tally.set(fromSection, (tally.get(fromSection) ?? 0) + 2);
    for (const [t, n] of votes(title)) tally.set(t, (tally.get(t) ?? 0) + n);
  }
  const order = RULES.map(([t]) => t);
  const best = [...tally.entries()].sort(
    (a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]),
  )[0];
  return best?.[0] ?? "world";
}
