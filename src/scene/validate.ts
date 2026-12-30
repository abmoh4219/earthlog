// The validator: the gate every scene passes, whether a template or Claude wrote it
// (CLAUDE.md §3.1, §8.2). It never "fixes" a scene; it only reports what is wrong.
// Schema shape is Zod's job; this checks the rules that span files.
import { isGrave } from "./flag.ts";
import { type Evidence, type Fountains, ms, type Scene, type Source } from "./schema.ts";

export interface BundleInput {
  scene: Scene;
  evidence: Evidence[];
  sources: Source[];
}

export function validateBundle({ scene, evidence, sources }: BundleInput): string[] {
  const errors: string[] = [];
  const start = ms(scene.window.start);
  const end = ms(scene.window.end);
  const inWindow = (t: number) => t >= start && t <= end;

  if (end <= start) errors.push("window: end must be after start");
  if (!inWindow(ms(scene.focus))) errors.push("focus: must fall inside the window");

  // Sources: every one names its licence and attribution (§3.5).
  const sourceIds = new Set<string>();
  for (const s of sources) {
    if (sourceIds.has(s.id)) errors.push(`source ${s.id}: duplicate id`);
    sourceIds.add(s.id);
    if (!s.license.trim()) errors.push(`source ${s.id}: missing licence`);
    if (!s.attribution.trim()) errors.push(`source ${s.id}: missing attribution`);
  }

  // Evidence: unique IDs, known source, reports carry their exact quote and link.
  const byId = new Map<string, Evidence>();
  for (const e of evidence) {
    if (byId.has(e.id)) errors.push(`evidence ${e.id}: duplicate id`);
    byId.set(e.id, e);
    if (!sourceIds.has(e.source)) errors.push(`evidence ${e.id}: unknown source "${e.source}"`);
    if (e.kind === "report" && (!e.quote?.trim() || !e.url)) {
      errors.push(`evidence ${e.id}: a report needs an exact quote and a url`);
    }
  }

  // Beats: in order, inside the window, each citing ≥1 known evidence item from the window.
  let previous = Number.NEGATIVE_INFINITY;
  scene.beats.forEach((beat, i) => {
    const where = `beat ${i + 1} (${beat.t})`;
    const t = ms(beat.t);
    if (!inWindow(t)) errors.push(`${where}: outside the scene window`);
    if (t < previous) errors.push(`${where}: out of order`);
    previous = t;
    if (beat.cites.length === 0) errors.push(`${where}: cites nothing`);
    for (const id of beat.cites) {
      const e = byId.get(id);
      if (!e) errors.push(`${where}: cites unknown evidence "${id}"`);
      else if (!inWindow(ms(e.t))) errors.push(`${where}: cites "${id}", outside the window`);
    }
  });

  // Panels: every value cites known evidence from the window (§3.1 applies to charts too).
  for (const panel of scene.panels) {
    const where = `panel "${panel.id}"`;
    if (!inWindow(ms(panel.t))) errors.push(`${where}: outside the scene window`);
    const cites =
      panel.kind === "line"
        ? panel.series.flatMap((s) => s.cites)
        : panel.items.flatMap((i) => i.cites);
    for (const id of cites) {
      const e = byId.get(id);
      if (!e) errors.push(`${where}: cites unknown evidence "${id}"`);
      else if (!inWindow(ms(e.t))) errors.push(`${where}: cites "${id}", outside the window`);
    }
  }

  // City flights: a span to fly in, and lights that stand for a number somebody reported.
  scene.layers.forEach((layer, i) => {
    const where = `layer ${i + 1} (${layer.kind})`;
    const { lights, fountains } = layer;
    if (lights && layer.kind !== "city") errors.push(`${where}: only a city layer can have lights`);
    if (fountains && layer.kind !== "fountains")
      errors.push(`${where}: only a fountains layer can have fountains`);
    if (layer.kind !== "city" && layer.kind !== "fountains") return;
    const from = layer.from ? ms(layer.from) : Number.NaN;
    const until = layer.until ? ms(layer.until) : Number.NaN;
    if (!(from < until && inWindow(from) && inWindow(until)))
      errors.push(`${where}: needs "from" before "until", both inside the scene window`);
    if (layer.kind === "fountains") {
      if (!fountains) errors.push(`${where}: has no fountains`);
      else
        errors.push(
          ...checkFountains(fountains, from, until, scene, byId).map((e) => `${where}: ${e}`),
        );
    }
    if (!lights) return;
    // Glittering points for the dead or the injured would turn them into a spectacle.
    if (isGrave(scene)) errors.push(`${where}: no lights in a film where people died`);
    let previous = from;
    let counted: number | undefined;
    lights.forEach((step, k) => {
      const at = `${where}, light step ${k + 1}`;
      const t = ms(step.t);
      if (!(t >= previous && t < until)) errors.push(`${at}: out of order or outside the layer`);
      previous = t;
      if (step.show === "streets") {
        if (k !== lights.length - 1) errors.push(`${at}: "streets" must be the last step`);
        if (!counted) errors.push(`${at}: no counted lights to send to the streets`);
        return;
      }
      const cited: Evidence[] = [];
      if (step.cites.length === 0) errors.push(`${at}: cites nothing`);
      for (const id of step.cites) {
        const e = byId.get(id);
        if (!e) errors.push(`${at}: cites unknown evidence "${id}"`);
        else if (!inWindow(ms(e.t))) errors.push(`${at}: cites "${id}", outside the window`);
        else cited.push(e);
      }
      const values =
        step.show === "number"
          ? [step.value, ...(step.parts ?? []).map((p) => p.value)]
          : step.columns.map((c) => c.value);
      for (const v of values)
        if (!cited.some((e) => statesNumber(e, v)))
          errors.push(`${at}: no cited evidence states the number ${v}`);
      const sum = (list: { value: number }[]) => list.reduce((n, p) => n + p.value, 0);
      if (step.show === "number") {
        counted = step.value;
        if (step.parts && sum(step.parts) !== step.value)
          errors.push(`${at}: the parts don't add up to ${step.value}`);
      } else if (!counted) errors.push(`${at}: columns need a number before them`);
      else if (step.counted && sum(step.columns) !== counted)
        errors.push(`${at}: the columns don't add up to the ${counted} lights`);
    });
  });

  // Story films: chapters in order and inside the window.
  scene.chapters.forEach((c, i) => {
    if (!inWindow(ms(c.t))) errors.push(`chapter ${i + 1}: outside the scene window`);
    const prev = scene.chapters[i - 1];
    if (prev && ms(c.t) <= ms(prev.t)) errors.push(`chapter ${i + 1}: out of order`);
  });

  // Camera and pacing must be chronological, or interpolation goes backwards.
  for (const [name, list] of [
    ["camera", scene.camera],
    ["pacing", scene.pacing],
  ] as const) {
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      if (a && b && ms(b.t) < ms(a.t)) errors.push(`${name} ${i + 1}: out of order`);
    }
  }

  return errors;
}

/** Does this evidence itself contain the number, as a value or in the quoted words? */
function statesNumber(e: Evidence, value: number): boolean {
  if (e.value === value) return true;
  const numbers = (e.quote ?? "").match(/\d[\d,]*/g) ?? [];
  return numbers.some((n) => Number(n.replaceAll(",", "")) === value);
}

/** A row of measured heights: each one cited, in order, and no show over people who died. */
function checkFountains(
  { row, steps }: Fountains,
  from: number,
  until: number,
  scene: Scene,
  byId: ReadonlyMap<string, Evidence>,
): string[] {
  const errors: string[] = [];
  if (isGrave(scene)) errors.push("no fountains in a film where people died");
  const states = (cites: readonly string[], metres: number) =>
    cites.some((id) => {
      const e = byId.get(id);
      const t = e ? ms(e.t) : Number.NaN;
      const inside = t >= ms(scene.window.start) && t <= ms(scene.window.end);
      return e !== undefined && inside && statesNumber(e, metres);
    });
  row.forEach((f, i) => {
    if (!states(f.cites, f.metres))
      errors.push(`no cited evidence states ${f.metres} metres for number ${f.n}`);
    const before = row[i - 1];
    if (before && (f.n <= before.n || f.day < before.day)) errors.push(`${f.n} is out of order`);
  });
  const known = new Set(row.map((f) => f.n));
  let previous = from;
  steps.forEach((step, k) => {
    const at = `step ${k + 1}`;
    const t = ms(step.t);
    if (!(t >= previous && t < until)) errors.push(`${at}: out of order or outside the layer`);
    previous = t;
    if ("until" in step && !(ms(step.until) >= t && ms(step.until) <= until))
      errors.push(`${at}: ends before it begins, or after the layer`);
    const named = step.show === "play" ? [step.first, step.last] : "n" in step ? [step.n] : [];
    for (const n of named) if (!known.has(n)) errors.push(`${at}: there is no number ${n}`);
    if (step.show === "measure" && step.line && !states(step.line.cites, step.line.metres))
      errors.push(`${at}: no cited evidence states ${step.line.metres} metres`);
  });
  return errors;
}
