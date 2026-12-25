// Who fought, and who was killed or hurt, read from an article's infobox. Pure.
//
// A wrong word here is false information about deaths, so the reader is strict: a cell is
// read whole or not at all, and a figure whose meaning isn't written beside it is left out.
//   deaths, fatalities      → "dead": the field counts deaths, it doesn't say "killed";
//   injuries, injured       → "injured";
//   casualties              → only entries that say "killed", "wounded"… themselves;
//   casualties1, 2, 3 …     → each side's losses: every one of them named and told, or none.
// Field meanings: Template:Infobox civilian attack, event, military conflict and civil
// conflict, as used by the articles in test/conflict.test.ts (read 2026-12-25).
import { andList } from "./culture.ts";
import { plainText } from "./election/infobox.ts";

/** One infobox figure or side: a panel row, and the text its evidence quotes. */
export interface BoxRow {
  key: string;
  label: string;
  text: string;
  quote: string;
}

/** A caption and the rows it rests on. */
export interface BoxFact {
  text: string;
  rows: BoxRow[];
}

/** The longest caption a film shows comfortably (the scene schema allows 220). */
const MAX = 215;
const UNREADABLE = "\u0000";
/** Templates that add nothing to a cell's words: notes, icons and list wrappers. */
const SILENT =
  /^(efn|refn|sfn|cn|citation needed|flagicon|flagicon image|flagdeco|symbol|(end ?|indented )?plainlist|tree list( ?\/ ?end| end)?)$/;
const LIST = /^(plainlist|ubl|unbulleted list|bulleted list)$/;

function template(body: string): string {
  const [first = "", ...rest] = body.split("|").map((p) => p.trim());
  const name = first.toLowerCase().replace(/_/g, " ");
  const args = rest.filter((p) => !/^[a-z_ ]+=/i.test(p));
  if (/^(flag|flagcountry|flagu|#invoke:flag)$/.test(name))
    return (
      rest.map((p) => /^name\s*=\s*(.+)/.exec(p)?.[1]).find(Boolean) ?? args.find(Boolean) ?? ""
    );
  if (LIST.test(name) && args.length) return `\n${args.join("\n")}\n`;
  if (SILENT.test(name)) return "";
  if (/^(nowrap|nobr|small)$/.test(name)) return args.join(" ");
  // An unknown template may hold a name or a number: dropping it silently is how Israel and
  // Hezbollah once vanished from a list of sides.
  return UNREADABLE;
}

/**
 * A cell's top-level lines; the bullets under a line only break it down. Undefined when it
 * can't be read whole: an unknown template, or a rule that splits it into several groups.
 */
export function cellLines(raw: string): string[] | undefined {
  let w = raw
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1");
  for (let last = ""; last !== w; ) {
    last = w;
    w = w.replace(/\{\{([^{}]*)\}\}/g, (_, body: string) => template(body));
  }
  if (w.includes(UNREADABLE) || /[{}]|<hr|^\s*-{4,}/im.test(w)) return undefined;
  const lines = w
    .split(/\n|<br\s*\/?>/i)
    .map((l) => ({
      depth: /^\s*(\**)/.exec(l)?.[1]?.length ?? 0,
      text: plainText(l.replace(/^\s*\*+/, "")).replace(/[,;\s]+$/, ""),
    }))
    .filter((l) => l.text);
  const top = Math.min(...lines.map((l) => l.depth));
  return lines.filter((l) => l.depth === top).map((l) => l.text);
}

/** Peacekeepers stand between the sides: a cell that lists them isn't a side. */
const PEACEKEEPERS = /\bUNIFIL\b|\bUnited Nations\b|peacekeep/i;

/** A side's names; undefined for headings ("Supported by:"), notes and long lists. */
function sideNames(raw: string): string | undefined {
  const lines = cellLines(raw);
  if (!lines?.length || lines.length > 4) return undefined;
  const clean = lines.every(
    (l) =>
      /^(\d+ )?\p{L}/u.test(l) &&
      !/:|^(see|for|as of|attacked)\b/i.test(l) &&
      !PEACEKEEPERS.test(l),
  );
  return clean ? andList(lines) : undefined;
}

/** The cells of a numbered field ("casualties1", "casualties2"…), blank ones left out. */
function numbered(params: Map<string, string>, field: RegExp): { n: string; raw: string }[] {
  return [...params].flatMap(([k, raw]) => {
    const n = field.exec(k)?.[1];
    return n && cellLines(raw)?.length !== 0 ? [{ n, raw }] : [];
  });
}

/** The infobox's sides, by number; empty unless every one of them reads cleanly. */
function readSides(params: Map<string, string>): Map<string, string> {
  const sides = new Map<string, string>();
  for (const { n, raw } of numbered(params, /^(?:combatant|side)(\d[a-z]?)$/)) {
    const names = sideNames(raw);
    if (!names) return new Map();
    sides.set(n, names);
  }
  return sides.size >= 2 ? sides : new Map();
}

const COUNT = String.raw`(?:(?:at least|about|around|over|more than|up to) )?(\d[\d,]*)(?:[–-]\d[\d,]*)?\+?`;
/**
 * Up to six words, the last in lower case, so a victim's name never passes as a noun. The
 * patterns using it can't ignore case: with the i flag, \p{Ll} matches capitals too.
 */
const NOUN = String.raw`((?: [\p{L}'-]+){0,5} \p{Ll}[\p{L}'-]*)?`;
const LOSS = new RegExp(`^${COUNT}${NOUN} (killed|dead|injured|wounded)(?: since \\d{4})?$`, "u");
const TOTAL = new RegExp(`^${COUNT}${NOUN}( \\(including the perpetrators?\\))?$`, "u");
/** Losses that are neither deaths nor injuries: true, but not what the caption tells. */
const OTHER = /\d.* (captured|arrested|detained|demobilized)$/i;
/** Words that change what a number counts. */
const DOUBT =
  /\b(killed|dead|deaths?|injured|wounded|missing|captured|presumed|suspected|claimed|unconfirmed|disputed)\b/i;

const lower = (s: string) => s.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());

/** "12 soldiers killed and 30 wounded", from entries that each say what they count. */
function losses(lines: string[]): string | undefined {
  const told: { dead: boolean; text: string }[] = [];
  for (const part of lines.flatMap((l) => l.split(/,? and (?=\d)|, (?=\d)/))) {
    const m = LOSS.exec(lower(part));
    if (m && !DOUBT.test(m[2] ?? ""))
      told.push({ dead: /killed|dead/i.test(m[3] ?? ""), text: lower(part) });
    else if (!OTHER.test(part)) return undefined;
  }
  // Two death counts for one group are rival estimates or parts of a whole: not ours to pick.
  const dead = told.filter((t) => t.dead);
  if (!told.length || dead.length > 1 || told.length - dead.length > 1) return undefined;
  return andList([...dead, ...told.filter((t) => !t.dead)].map((t) => t.text));
}

/** Headings that name a source, a date or a sum, not whose losses follow. */
const NOT_A_GROUP =
  /^(per|according|as of|total|killed|dead|deaths|wounded|injured|civilians (killed|dead))\b/i;

/** Each side's losses, under the cell's own headings or else the side's names. */
function sideLosses(params: Map<string, string>, sides: Map<string, string>): BoxRow[] {
  const cells = numbered(params, /^casualties(\d[a-z]?)$/);
  if (cells.length < Math.max(2, sides.size)) return [];
  const rows: BoxRow[] = [];
  for (const { n, raw } of cells) {
    const groups: { name: string | undefined; lines: string[] }[] = [
      { name: sides.get(n), lines: [] },
    ];
    for (const line of cellLines(raw) ?? [""]) {
      const heading = /^(\D+):$/.exec(line)?.[1];
      if (heading) groups.push({ name: heading, lines: [] });
      else groups.at(-1)?.lines.push(line);
    }
    // A heading may open the cell: then nothing stands under the side's own name.
    for (const g of groups.filter((g, i) => i > 0 || g.lines.length)) {
      const text = losses(g.lines);
      if (!text || !g.name || NOT_A_GROUP.test(g.name)) return [];
      rows.push({
        key: `losses-${rows.length + 1}`,
        label: g.name,
        text,
        quote: `${g.name}: ${g.lines.join("; ")}`,
      });
    }
  }
  return rows;
}

/** A deaths or injuries field in its own words ("24 seafarers and 1 port worker"). */
function total(raw: string): { count: string; note: string } | undefined {
  const lines = cellLines(raw);
  if (!lines?.length) return undefined;
  const parts = lines.map((l) => TOTAL.exec(lower(l).replace(/^(\S+) people$/, "$1")));
  if (parts.some((m) => !m || DOUBT.test(m[2] ?? "") || Number(m[1]?.replace(/,/g, "")) === 0))
    return undefined;
  // Two bare numbers could be anything; a remark belongs to a single count only.
  if (parts.length > 1 && parts.some((m) => !m?.[2] || m[3])) return undefined;
  const note = parts[0]?.[3] ?? "";
  const counts = parts.map((m) => (m?.[0] ?? "").slice(0, note ? -note.length : undefined));
  return { count: andList(counts), note };
}

/** The official body a note credits for the casualty figures (dead and injured), and the note. */
function credit(raw: string): { body: string; note: string } | undefined {
  const text = raw
    .replace(/<ref[\s\S]*?(?:\/>|<\/ref>)/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1");
  const m =
    /The casualty (?:numbers|figures|toll) (?:is|are|were|was) (?:provided|reported|published) by (?:the )?((?:\p{Lu}[\p{L}'’]*|of) ?)+/u.exec(
      text,
    );
  const body = m && / by (?:the )?(.+)$/.exec(m[0].trim())?.[1];
  return body && /\b(Ministry|Office|Authority)\b/.test(body)
    ? { body: `the ${body}`, note: m[0].trim() }
    : undefined;
}

/** The first of some fields that isn't blank. */
function field(params: Map<string, string>, keys: string[]): string | undefined {
  return keys.map((k) => params.get(k)).find((v) => v && cellLines(v)?.length !== 0);
}

/** Dead and injured in the whole event, for infoboxes that don't split them by side. */
function totals(params: Map<string, string>): BoxFact | undefined {
  const deaths = field(params, ["deaths", "fatalities"]);
  const injuries = field(params, ["injuries", "injured", "non-fatal injuries"]);
  const own = params.get("casualties");
  if (!deaths && own) {
    // Entries without a number ("unknown military deaths") say nothing we can tell.
    const lines = (cellLines(own) ?? []).filter((l) => /\d/.test(l) || l.endsWith(":"));
    const text = losses(lines);
    return text
      ? {
          text: `Casualties, as Wikipedia records them from its sources: ${text}.`,
          rows: [{ key: "casualties", label: "Casualties", text, quote: lines.join("; ") }],
        }
      : undefined;
  }
  const dead = deaths ? total(deaths) : undefined;
  // Deaths we can't read must not turn into a story where people were only hurt.
  if (deaths && !dead) return undefined;
  const hurt = injuries ? total(injuries) : undefined;
  if (!dead && !hurt) return undefined;
  const by = deaths ? credit(deaths) : undefined;
  const row = (key: string, label: string, raw: string): BoxRow => {
    const said = (cellLines(raw) ?? []).join("; ");
    return { key, label, text: said, quote: by ? `${said} (note: ${by.note})` : said };
  };
  const words = [
    ...(dead ? [`${dead.count} dead${dead.note}`] : []),
    ...(hurt ? [`${hurt.count} injured${hurt.note}`] : []),
  ];
  return {
    text: `Casualties, as Wikipedia records them ${by ? `from ${by.body}` : "from its sources"}: ${words.join(" and ")}.`,
    rows: [
      ...(dead && deaths ? [row("deaths", "Dead", deaths)] : []),
      ...(hurt && injuries ? [row("injured", "Injured", injuries)] : []),
    ],
  };
}

const fits = (fact: BoxFact | undefined) => (fact && fact.text.length <= MAX ? fact : undefined);

/** The sides and the casualties a film may tell from an infobox, each left out when unclear. */
export function conflictFigures(params: Map<string, string>): {
  sides?: BoxFact;
  casualties?: BoxFact;
} {
  const named = readSides(params);
  const number = ["two", "three", "four", "five"][named.size - 2];
  const sides = number
    ? fits({
        text: `The article lists ${number} sides: ${[...named.values()].join("; ")}.`,
        rows: [...named.values()].map((text, i) => ({
          key: `side-${i + 1}`,
          label: `Side ${i + 1}`,
          text,
          quote: text,
        })),
      })
    : undefined;

  const bySide = [...params].some(
    ([k, v]) => /^casualties\d/.test(k) && cellLines(v)?.length !== 0,
  );
  const hasTotals = field(params, ["deaths", "fatalities", "injuries", "injured", "casualties"]);
  let casualties: BoxFact | undefined;
  if (!bySide) casualties = fits(totals(params));
  // An infobox with both kinds can contradict itself (5 injured by side, 101 in all).
  else if (!hasTotals) {
    const rows = sideLosses(params, named);
    if (rows.length >= 2)
      casualties = fits({
        text: `Losses, as Wikipedia records them from its sources: ${rows.map((r) => `for ${r.label}, ${r.text}`).join("; ")}.`,
        rows,
      });
  }
  return { ...(sides ? { sides } : {}), ...(casualties ? { casualties } : {}) };
}
