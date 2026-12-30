// Whose judgement is it? (docs/RESPONSIBLE-USE.md, rule 6). Pure.
// Some words in a headline are not what happened but what the outlet thinks of it. Said by
// Earthlog they would be Earthlog's judgement, so such a headline gives way to another report
// of the same fact, and with none it is shown in quotation marks, as the outlet's. One list for
// every side: it names words, never parties or outlets.

/** They pass a judgement wherever they stand: only quotation marks make them somebody's. */
const JUDGING = /\b(?:genocidal|brutal(?:ly)?|barbaric|heinous|murderous|so-called)\b/iu;

/** Labels and charges: fine when the headline says who makes them, or names a case or a place. */
const LABEL = new RegExp(
  [
    String.raw`(?<!(?:Rwandan?|Armenian|Srebrenica|1994) )genocide(?! (?:case|ruling|trial|report|charges?|convention|probe|inquiry|investigation|allegations?|claims?|memorial|survivors?|definition)\b)`,
    String.raw`(?<!(?:counter|anti)[- ]?)terrorists?(?! (?:financing|watch ?list|list|designation)\b)`,
    "terror (?:groups?|organi[sz]ations?|states?|leaders?|cells?|networks?)",
    String.raw`(?<!(?:tax|visa|trade|sanctions|training|fitness|legal|regulatory|inspections?) )regimes?(?! change\b)`,
    "massacres?|massacred|butchered|ethnic cleansing|thugs|occupiers|warmongers?|aggressors?",
    "puppet (?:governments?|regimes?|states?|leaders?|rulers?|parliaments?)",
    "(?<!space )invaders",
    String.raw`martyr(?:s|ed|dom)?(?!['’]?s?['’]? (?:Square|Day|Brigades?|Stadium|Cemetery|Bridge|Street|Mosque|Church)\b)`,
  ]
    .map((s) => String.raw`\b(?:${s})\b`)
    .join("|"),
  "iu",
);

const SPEAKS =
  /\b(?:says?|said|tells?|claims?|call(?:s|ed|ing)?|accus(?:es|ed|ing)|designat(?:es|ed)|declar(?:es|ed)|labels?|labell?ed|brand(?:s|ed)|describ(?:es|ed)|condemn(?:s|ed)|decr(?:ies|ied)|den(?:ies|ied)|rejects?|alleg(?:es|ed|edly)|convicted|charged|suspected|according to)\b/i;
/** "…, top UN court rules": who said it, at the end. */
const SAID_LAST = /[,–—-] [^,]{3,60} (?:says?|said|rules?|ruled|finds?|found)[.\s]*$/i;

/** What stands in quotation marks is already somebody's; "Israel's" opens no quote. */
const unquoted = (text: string) =>
  text.replace(/“[^”]*”|"[^"]*"|(?<![\p{L}\d])[‘'][^‘]*?[’'](?![\p{L}\d])/gu, " … ");

/** Whether a text passes a contested judgement in its writer's own voice. */
export function isLoaded(text: string): boolean {
  const own = unquoted(text);
  if (JUDGING.test(own)) return true;
  const m = LABEL.exec(own);
  if (!m) return false;
  return !SPEAKS.test(own.slice(0, m.index)) && !SAID_LAST.test(own);
}

/** The same words, as a quotation; quotation marks inside become single ones. */
export const quoted = (text: string) =>
  `“${text.replace(/[“”"]/g, (q, at: number) => (q === "“" || (q === '"' && (at === 0 || /[\s(]/.test(text[at - 1] ?? ""))) ? "‘" : "’"))}”`;
