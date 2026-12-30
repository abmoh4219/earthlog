// What a story is called. Pure. A film is titled with its story's own title: what happened, in
// the news item's or an outlet's words. An article's name is a title only when it names the
// event ("2026 Barič explosion"), or when nothing better was reported.
import { outletById } from "../../src/scene/outlets.ts";
import { words } from "../news/text.ts";
import { quoted } from "./neutral.ts";

/** Longer than this, a title is cut where a reader can stop. */
const MAX_TITLE = 120;

/**
 * An outlet's headline as a title: without emoji, a short label ("LIVE:", "Ukraine:"), the notes
 * of a live page ("– as it happened") or a newsletter's second story ("… And, teen charged").
 */
export function cleanTitle(headline: string): string {
  const text = headline
    .replace(/[\u200b-\u200f\u202a-\u202e]/g, "")
    // Emoji, bullets and spaces before the first letter, number, quote or currency sign.
    .replace(/^[^\p{L}\p{N}"'“‘$£€¥(]+/u, "")
    .replace(/\s+LIVE(?=:)/, "")
    .replace(/^[^:]{2,32}:\s+(?=\S)(?!(?:Part|Chapter|Season|Episode)\b)/, (m) =>
      m.trim().split(/\s+/).length <= 4 && !/ vs? /.test(m) ? "" : m,
    )
    .replace(/\.\s+(And|Also|Plus),?\s.*$/, "")
    .replace(/\s+[–—-]\s+(as it happened|live( updates)?)$/i, "")
    .replace(/:\s+What we know( so far)?$/i, "")
    .replace(/([^.])\.$/, "$1")
    .trim();
  const out = text || headline.trim();
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** " · headline from BBC News" when a title is one outlet's headline, else nothing. */
export function titleCredit(title: string, headlines: { outlet: string; title: string }[]): string {
  const from = headlines.find((h) =>
    [h.title, cleanTitle(h.title), quoted(cleanTitle(h.title))].includes(title),
  );
  return from ? ` · headline from ${outletById(from.outlet)?.name ?? from.outlet}` : "";
}

/** A finite verb opening a clause: "are killed…", "rises to 115", never "as" or "its". */
const VERB =
  /^(?:is|are|was|were|has|have|had|(?!(?:as|its|this|his|us|across|towards)\b)[a-z]+s)\b/;

/**
 * A title from a news sentence: the whole first sentence when it is short enough, else cut at
 * the last natural end that fits, never inside a number or before the verb.
 */
export function titleFromText(text: string): string {
  const sentence = /^.*?(?:[^\s.]{3,}|\d)[.!?…](?=\s+\p{Lu}|\s*$)/su.exec(text)?.[0] ?? text;
  // Sports items open with the sport ("In association football, …"): skip that lead-in.
  let body = sentence.replace(/^In [a-z][^,]{2,39}, /, "").replace(/[.…\s]+$/, "");
  body = body.charAt(0).toUpperCase() + body.slice(1);
  if (body.length <= MAX_TITLE && !/^[^,]{3,80}, (?:a|an|the) /.test(body)) return body;
  // An aside between the subject and its verb goes ("The court in Amsterdam, Netherlands, bans
  // …"), so a cut never leaves a title without its verb. Commas inside numbers don't count.
  const parts = body.split(/, (?!\d{3}\b)/);
  const verb = parts.findIndex((p, i) => i >= 2 && VERB.test(p));
  if (verb > 0 && !/\b(?:is|are|was|were|has|have)\b/.test(parts[0] ?? ""))
    body = `${parts[0]} ${parts.slice(verb).join(", ")}`;
  if (body.length <= MAX_TITLE) return body;
  const ends = [
    ...body.matchAll(
      /,(?!\d)| (?=(?:after|following|when|while|amid|before|during|as part of|in connection with|with|who|over(?! \d)|for|seeking|rather than)\b)|;| – | — | and (?=(?:caught|left|took|(?!as |its |this |his )[a-z]+(?:s|ed))\b)/g,
    ),
  ]
    .map((m) => m.index)
    .filter((i) => i >= 30);
  const cut = ends.filter((i) => i <= MAX_TITLE).at(-1) ?? ends[0];
  if (!cut) return body;
  return body
    .slice(0, cut)
    .replace(/(?:,|\s+(?:shortly|soon|just|hours|days|in connection))+$/, "");
}

/** One event with its own name: the name says what happened. */
const EVENT_NAME =
  /\b(elections?|selection|referendum|explosions?|shooting|earthquake|crash|collision|disaster|floods?|fire|wildfires?|bombing|hurricane|typhoon|cyclone|landslide|derailment|attack|stabbing)$/i;

export interface TitleInput {
  /** The story's article or running topic. */
  article?: string | undefined;
  /** The article is the story's own (not a broader topic it was filed under). */
  own?: boolean;
  /** What a Current events item says happened that day. */
  news?: string | undefined;
  /** The outlets' headlines that day. */
  headlines: string[];
}

/** The title of a story Wikipedia's lists found: what happened first, a bare name last. */
export function storyTitle({ article, own: isOwn, news, headlines }: TitleInput): string {
  if (article && isOwn && /\b20\d{2}\b/.test(article) && EVENT_NAME.test(article)) return article;
  const own = news ? titleFromText(news) : undefined;
  if (own && own.length <= MAX_TITLE) return own;
  // The headline closest to the news item, or one that names the article. Coverage is matched
  // by words and can hold another story's headline, so what they share is checked again.
  const about = new Set(words(`${news ?? ""} ${article ?? ""}`));
  // On a tie, the headline whose words the others use most.
  const all = headlines.flatMap((h) => words(h));
  const best = headlines
    .filter((h) => !/\?\s*$/.test(h))
    .map((h) => {
      const ws = [...new Set(words(h))];
      const common = ws.reduce((s, w) => s + all.filter((x) => x === w).length, 0) / ws.length;
      return { h: cleanTitle(h), n: ws.filter((w) => about.has(w)).length, common };
    })
    .filter((x) => x.n >= (news ? 3 : 1))
    .sort((a, b) => b.n - a.n || b.common - a.common)[0];
  return best?.h ?? own ?? article ?? "Untitled";
}
