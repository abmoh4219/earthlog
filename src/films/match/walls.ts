// The runs as walls of lights: how many, in which flag, where, and when. No three.js here, so
// the test can count the lights: each number on screen has exactly that many.
import { must } from "../math.ts";
import type { Tag, TimedScene, Vec3 } from "../types.ts";

export type Rgb = readonly [number, number, number];
type Paint = (u: number, v: number) => Rgb;

const hex = (h: string): Rgb => {
  const part = (i: number) => (Number.parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2;
  return [part(1), part(3), part(5)];
};
const WHITE = hex("#f4f4f0");
const RED = hex("#ce1124");
const GREEN = hex("#007a4d");
const GOLD = hex("#ffb612");
const BALL: Rgb = [0.62, 0.02, 0.02];

/** The flags as rules, asked at the middle of each light. u from the left, v from the foot. */
const england: Paint = (u, v) =>
  Math.abs(u - 0.5) < 0.068 || Math.abs(v - 0.5) < 0.105 ? RED : WHITE;

const southAfrica: Paint = (u, v) => {
  const x = u * 1.5;
  const y = Math.abs(v - 0.5);
  const arm = 0.5 - x * (0.5 / 0.75);
  const away = x < 0.75 ? Math.min(Math.abs(y - arm) * 0.83, x > 0.6 ? y : 9) : y;
  const inside = x < 0.75 && y < arm;
  if (away < 0.1) return GREEN;
  if (away < 0.17) return inside ? GOLD : WHITE;
  if (inside) return [0.012, 0.012, 0.014];
  return v > 0.5 ? hex("#de3831") : hex("#002395");
};

export interface Wall {
  scene: string;
  /** Places, and how many of them are lit. */
  places: number;
  lit: number;
  position: number[];
  color: number[];
  /** Per light: when it arrives, when it falls. */
  time: number[];
  /** Per light: 0 an empty place or the size of a run; gold until then. */
  kind: number[];
}

interface Build {
  scene: string;
  lit?: number;
  paint: Paint;
  at: Vec3;
  gap: number;
  /** First and last light arrive; the wall falls. */
  from: number;
  until: number;
  end: number;
  columns?: number;
  size?: number;
  /** When the empty places appear. */
  empty?: number;
  /** The first so many are gold until `turns` (never, if left out). */
  gold?: { count: number; turns?: number };
}

const NEVER = 1e6;

/** A wall a little wider than high, filled from the foot like a score going up. */
function build(places: number, o: Build): Wall & { top: Vec3 } {
  const columns = o.columns ?? Math.round(Math.sqrt(places * 1.5));
  const rows = Math.ceil(places / columns);
  const lit = o.lit ?? places;
  const [x, y, z] = o.at;
  const w: Wall = {
    scene: o.scene,
    places,
    lit,
    position: [],
    color: [],
    time: [],
    kind: [],
  };
  for (let i = 0; i < places; i++) {
    const r = Math.floor(i / columns);
    const c = i % columns;
    const on = i < lit;
    w.position.push(x + (c - (columns - 1) / 2) * o.gap, y + (r + 0.5) * o.gap, z);
    w.color.push(...o.paint((c + 0.5) / columns, (r + 0.5) / rows));
    w.time.push(
      on
        ? o.from + (o.until - o.from) * (i / Math.max(1, lit - 1))
        : (o.empty ?? o.from) + 0.5 + r * 0.05,
      o.end,
    );
    w.kind.push(on ? (o.size ?? 1) : 0, o.gold && i < o.gold.count ? (o.gold.turns ?? NEVER) : 0);
  }
  return { ...w, top: [x, y + rows * o.gap + o.gap * 0.9, z] };
}

export function buildWalls(scenes: readonly TimedScene[]): { walls: Wall[]; tags: Tag[] } {
  const walls: Wall[] = [];
  const tags: Tag[] = [];
  const index = (id: string) => scenes.findIndex((s) => s.id === id);
  /** A moment of a scene: a share of its length, plus seconds. */
  const at = (id: string, share = 0, seconds = 0) => {
    const s = must(scenes[index(id)], id);
    return s.t + s.d * share + seconds;
  };
  const endOf = (id: string) => at(id, 1);
  const add = (places: number, o: Build) => {
    const { top, ...wall } = build(places, o);
    walls.push(wall);
    return top;
  };
  const tag = (value: number, text: string, point: Vec3, from: number, to: number) =>
    tags.push({ id: `${text}-${from}`, value: String(value), text, at: point, from, to });

  const pair = (
    scene: string,
    [sa, eng]: readonly [number, number],
    x: readonly [number, number],
    y: number,
    gap: number,
    until: number,
  ) => {
    const o = { scene, gap, from: at(scene, 0, 0.7), until: at(scene, until), end: endOf(scene) };
    const shown = at(scene, until - 0.1);
    tag(sa, "South Africa", add(sa, { ...o, paint: southAfrica, at: [x[0], y, 0] }), shown, o.end);
    tag(eng, "England", add(eng, { ...o, paint: england, at: [x[1], y, 0] }), shown, o.end);
  };
  pair("result", [675, 484], [-46, 50], 14, 2.9, 0.72);
  pair("defeat", [482, 700], [-50, 46], 14, 2.9, 0.6);
  pair("behind", [247, 267], [-41, 41], 16, 3.7, 0.6);

  // Bedingham's runs in gold; then the same 182 find their place in the wall of 428.
  const middle: Vec3 = [0, 14, 0];
  add(182, {
    scene: "bedingham",
    paint: southAfrica,
    at: middle,
    gap: 4.1,
    columns: 25,
    from: at("bedingham", 0, 1.2),
    until: at("bedingham", 0.85),
    end: endOf("bedingham"),
    gold: { count: 182 },
  });
  tag(182, "Bedingham", [0, 14 + 7.5 * 4.1, 0], at("bedingham", 0.7), endOf("bedingham"));
  const total = add(428, {
    scene: "total",
    paint: southAfrica,
    at: middle,
    gap: 4.1,
    from: at("total", -0.25, -1.2),
    until: at("total", 0.5),
    end: endOf("total"),
    gold: { count: 182, turns: at("total", 0.66) },
  });
  tag(428, "South Africa", total, at("total", 0.45), endOf("total"));

  const target = add(409, {
    scene: "unfinished",
    lit: 217,
    paint: england,
    at: middle,
    gap: 4.1,
    from: at("unfinished", 0, 0.8),
    until: at("unfinished", 0, 6.2),
    end: endOf("unfinished"),
    empty: at("target", 0, 0.6),
  });
  tag(409, "to win", target, at("target", 0, 1.2), at("unfinished", 0, 0.4));
  const lastRow: Vec3 = [0, 14 + (Math.floor(217 / 25) + 1) * 4.1 + 2, 0];
  tag(217, "all out", lastRow, at("unfinished", 0, 6.2), endOf("unfinished"));

  const wickets = (n: number, x: number, text: string, from: number, until: number) =>
    tag(
      n,
      text,
      add(n, {
        scene: "nortje",
        paint: () => BALL,
        at: [x, 24, 0],
        gap: 12,
        columns: 3,
        size: 3.4,
        from,
        until,
        end: endOf("nortje"),
      }),
      until - 0.3,
      endOf("nortje"),
    );
  wickets(9, -34, "in the defeat", at("nortje", 0, 1), at("nortje", 0.4));
  wickets(8, 34, "in the victory", at("nortje", 0.45), at("nortje", 0.72));

  // The two flags whole again: not a score, so no number.
  for (const [paint, x] of [
    [southAfrica, -52],
    [england, 52],
  ] as const)
    add(486, {
      scene: "next",
      paint,
      at: [x, 22, 0],
      gap: 3.4,
      columns: 27,
      from: at("next", 0, 0.5),
      until: at("next", 0, 3.6),
      end: NEVER,
    });
  return { walls, tags };
}
