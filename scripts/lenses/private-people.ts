// Private people are never named (docs/RESPONSIBLE-USE.md, rule 8): victims, bystanders and
// suspects who aren't public figures, even when a source names them. Pure.
//
// Captions reach the editor as plain text, so the signal is the sentence itself: a person's
// name tied to a crime or a violent death by its grammar ("charges against N", "N, the
// perpetrator", "N was shot"), with no public role beside it ("President N", "N, a footballer").
// Having a Wikipedia article proves nothing: a convicted killer can have one too.
// People the story's title names are left alone: whether to tell those stories is a decision
// for a person, not for code.

/** Capitalised words that start or belong to places, bodies and events, not people. */
const NOT_A_PERSON = new Set(
  `County City State States Department Police Court Province District Regency Prefecture Region Island Islands
  University School Hospital Church Mosque Center Centre Street Avenue Highway Airport Port Bridge
  River Lake Mount Mountain Sea Ocean Gulf Strait Bay Valley Park Square Tower Prison Embassy
  North South East West Northern Southern Eastern Western Central New San Santa Saint St Los Las El
  United Kingdom Republic Union Nations European Africa Asia America Europe Middle Gaza Strip Bank
  Party League Army Forces Force Navy Guard Corps Ministry Minister Government Parliament Congress
  Senate House Council Commission Committee Agency Authority Office Bureau Service Services Customs
  Border Movement Front Brigade Brigades Battalion Alliance Coalition Islamic Muslim Christian
  Jewish Supreme High Federal National International World Cup Olympic Games War Day Night Week
  Hurricane Typhoon Cyclone Storm Company Group Bank Airlines Air Times Post News Journal
  Israeli Palestinian Palestinians Ukrainian Russian American British Iranian Iraqi Syrian Lebanese
  Chinese Indian Pakistani Afghan French German Turkish Saudi Yemeni Sudanese Nigerian Mexican
  January February March April May June July August September October November December
  Monday Tuesday Wednesday Thursday Friday Saturday Sunday The A An In On At By For From After
  Two Three Four Five Six Seven Eight Nine Ten`
    .split(/\s+/)
    .filter(Boolean),
);

/** Roles that make a person public: they are in the news for what they do. */
const PUBLIC =
  "(?:vice[- ]?president|president|prime minister|minister|premier|chancellor|governor|mayor|senator|representative|congress(?:man|woman)|lawmaker|MP|MEP|politician|statesman|candidate|ambassador|diplomat|king|queen|prince|princess|emperor|sultan|sheikh|pope|bishop|archbishop|cardinal|ayatollah|general|admiral|colonel|commander|chief|head|leader|spokes(?:man|woman|person)|CEO|chairman|chairwoman|founder|co-founder|billionaire|tycoon|oligarch|judge|justice|footballer|player|striker|goalkeeper|coach|athlete|boxer|wrestler|driver|cyclist|swimmer|runner|sprinter|golfer|actor|actress|singer|rapper|musician|composer|artist|comedian|director|filmmaker|producer|presenter|broadcaster|author|writer|novelist|poet|journalist|activist|astronaut|scientist|model|influencer|personality|advis[eo]r|dictator|warlord|drug lord|financier)";

const P = String.raw`\p{Lu}[\p{L}'’-]+`;
/** Two to five words: "Kaiden S. Fitterer", "Alex Jeffrey Pretti", "Brij Bhushan Sharan Singh". */
const NAME = String.raw`(?<![\p{L}-])(?<name>${P}(?: (?:\p{Lu}\.|(?:(?:bin|ibn|al|de|del|la|van|von|der|da|dos) )*${P})){1,4})`;
/** "19-year-old", "two men,", "neo-Nazi": what may stand between a role and its name. */
const DESC = String.raw`(?:(?!(?:in|at|near|on|from|by|of|to|for|after|before|during|with|over|and|as|that|who|when|the)\b)[\p{L}\d'’-]+,? ){0,3}?`;
/** "(born 1977)", ", 37," or ", a nurse from Swindon," after a name. */
const ASIDE = String.raw`(?: \([^)]*\))?(?:, [^.;]{1,160}?,)?`;
const CRIME =
  "(?:murder|manslaughter|homicide|killing|rape|raping|assault|abuse|kidnapping|stabbing|shooting|attack|terror|fraud|theft|robbery|trafficking|arson|conspiracy|spying|espionage|crime|crimes)";
const HARMED =
  "(?:killed|murdered|shot|stabbed|beaten|raped|assaulted|abused|abducted|kidnapped|drugged|injured|wounded|executed)";
const TRIED =
  "(?:charged|arrested|detained|convicted|sentenced|indicted|jailed|imprisoned|extradited|acquitted|prosecuted)";
const ROLE =
  "(?:victims?|suspects?|accused|perpetrators?|gunman|gunmen|shooter|attacker|assailant|killer|murderer|bomber|trafficker|rapist|hostage|offender)";

const re = (s: string) => new RegExp(s, "gu");
const TIED = [
  // "charged Jesus Ochoa", "killed 37-year-old N", "named N as the perpetrator".
  re(String.raw`\b(?:${TRIED}|${HARMED}) ${DESC}${NAME}`),
  re(String.raw`\b(?:named|identified) ${DESC}${NAME}[^.;]{0,60}? as [^.;]{0,30}?${ROLE}\b`),
  re(String.raw`\baccus(?:ed|es|ing) ${DESC}${NAME} of [^.;]{0,60}?\b${CRIME}\b`),
  // "charges against N", "the murder of N", "conviction of N".
  re(
    String.raw`\b(?:charges against|(?:murder|killing|shooting|stabbing|rape|abduction|kidnapping|arrest|conviction|indictment|trial|extradition) of) ${DESC}${NAME}`,
  ),
  // "shot by N", "the suspect, N", "N, the perpetrator of", "suspect was identified as N".
  re(String.raw`\b${HARMED} (?:dead )?by ${DESC}${NAME}`),
  re(String.raw`\b${ROLE},? (?:(?:was )?(?:named|identified) as |named )?${NAME}`),
  re(String.raw`${NAME}${ASIDE},? (?:is |was )?(?:the|an?) (?:[\p{L}-]+ ){0,4}?${ROLE}\b`),
  // "N (born 1977) is a woman who was drugged and raped", "N was shot", "N gets 35 years".
  re(
    String.raw`${NAME}${ASIDE} (?:(?:is|was) an? [^.;]{1,90}? who )?(?:is|was|were|has been|had been|had) (?:[\p{L}]+ (?:and |to be )?){0,3}?(?:${TRIED}|${HARMED})\b`,
  ),
  re(String.raw`${NAME}['’]s (?:[\p{L}-]+ )?(?:murder|killing|killer|attacker)\b`),
  re(String.raw`${NAME}${ASIDE} (?:${TRIED}|accused of|is accused of|pleaded|found guilty)\b`),
  re(`${NAME}${ASIDE} (?:is (?:an? )?[^.;]{1,60}? who )?(?:shot|stabbed|killed|murdered|raped) `),
];
/** "N tells men …, after ex-husband given life sentence for drugging and raping her". */
const WRONGED = re(
  String.raw`^${NAME}\b[^.;]{0,200}\b(?:raping|abusing|assaulting|attacking|stabbing|shooting|murdering|killing|beating|kidnapping|drugging) (?:her|him)\b`,
);
/** A surname alone is a person when it's charged with what only people are charged with. */
const SURNAME = re(
  String.raw`\b(?:charged|convicted) (?<name>${P}) (?:with|of) [^.;]{0,60}?\b(?:murder|manslaughter|homicide|rape|assault|kidnapping)\b`,
);

/** "president N", "financier and child sex offender N". */
const PUBLIC_BEFORE = new RegExp(
  String.raw`\b${PUBLIC}(?:'s|’s)?,? (?:and (?:[\p{L}-]+ ){1,4})?$`,
  "iu",
);
const PUBLIC_AFTER = new RegExp(
  String.raw`^(?: \([^)]*\))?(?:,| is| was) (?:the |an? )?(?:[\p{L}'’-]+,? ){0,5}?${PUBLIC}\b`,
  "iu",
);
const PUBLIC_IN = new RegExp(`^${PUBLIC}$`, "iu");

const words = (s: string) => s.split(/[\s-]+/).filter(Boolean);
const quoteRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const surname = (name: string) => name.split(" ").at(-1) ?? name;
/** Whole-word search that treats accented letters as letters. */
const says = (text: string, name: string) =>
  new RegExp(`(?<![\\p{L}])${quoteRe(name)}(?![\\p{L}])`, "u").test(text);

/** Whether the text gives this person a public role right beside the name. */
function isPublic(text: string, name: string): boolean {
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1))
    if (PUBLIC_BEFORE.test(text.slice(0, at)) || PUBLIC_AFTER.test(text.slice(at + name.length)))
      return true;
  return false;
}

/** The private people a film's texts tie to a crime or a violent death, by the name used. */
export function privatePeople(texts: string[], title: string): string[] {
  const found = new Set<string>();
  for (const text of texts)
    for (const pattern of [...TIED, WRONGED, SURNAME])
      for (const m of text.matchAll(pattern)) {
        const name = m.groups?.name?.replace(/['’]s$/, "");
        if (!name || words(name).some((w) => NOT_A_PERSON.has(w) || PUBLIC_IN.test(w))) continue;
        if (says(title, surname(name)) || texts.some((t) => isPublic(t, name))) continue;
        found.add(name);
      }
  return [...found];
}

/** Given names that are also places, faiths or words in the news: alone, they prove nothing. */
const ALSO_A_WORD = new Set(
  "Jesus Christian Jordan Israel Georgia Chad Kenya Paris Sydney Santiago Victoria Virginia Florence Austin Houston Dallas Carolina Mary Joseph Will Mark Grace Hope Faith Rose April May June August".split(
    " ",
  ),
);

/**
 * Whether a text names one of these people, in full, by surname or by given name alone ("called
 * Joanne a hero"). A surname after another
 * given name is someone else: "Jensen Huang" isn't Alice Huang.
 */
export function namesAny(text: string, people: string[]): boolean {
  return people.some((p) => {
    if (says(text, p)) return true;
    const alone = new RegExp(
      `(?:(\\p{Lu}[\\p{L}.'’-]*) )?(?<![\\p{L}])${quoteRe(surname(p))}(?![\\p{L}])`,
      "gu",
    );
    if ([...text.matchAll(alone)].some((m) => !m[1] || NOT_A_PERSON.has(m[1]))) return true;
    const given = p.split(" ")[0] ?? "";
    return (
      given !== p &&
      given.length > 2 &&
      !ALSO_A_WORD.has(given) &&
      new RegExp(
        `(?<![\\p{L}-]|\\p{Lu}[\\p{L}.'’-]* )${quoteRe(given)}(?![\\p{L}-]| \\p{Lu})`,
        "u",
      ).test(text)
    );
  });
}

/** The private people a story's headlines (and its article's lead) name. */
export function privateInStory(
  story: { title: string; about?: string | undefined },
  headlines: string[],
): string[] {
  return privatePeople([...headlines, ...(story.about ? [story.about] : [])], story.title);
}

/**
 * Evidence of an outlet's report whose headline names a private person: the outlet, the link and
 * the longest part of the headline without the name, still its exact words.
 */
export function withoutNames<E extends { label: string; quote?: string | undefined }>(
  e: E,
  people: string[],
): E {
  if (!e.quote || !namesAny(e.quote, people)) return e;
  const names = people.flatMap((p) => [p, surname(p), p.split(" ")[0] ?? p]).map(quoteRe);
  const part = e.quote
    .split(new RegExp(names.join("|"), "u"))
    .map((s) => s.replace(/^['’]s\b/, "").replace(/^[\s,:;–-]+|[\s,:;–-]+$/g, ""))
    .sort((a, b) => b.length - a.length)[0];
  if (!part) return e;
  return { ...e, label: e.label.replace(e.quote, `“… ${part}”`), quote: part };
}
