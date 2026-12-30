// The film's plan: who speaks when, whose name is shown, and where the camera looks.
import { must } from "../math.ts";
import type { TimedScene } from "../types.ts";
import type { Statement } from "./data.ts";
import { partOfWorld } from "./geometry.ts";

/** Longitude, latitude, and distance from the middle of the Earth in Earth radii. */
export type View = readonly [number, number, number];

interface Shot {
  cam: View;
  /** The camera moves on to here during the scene. */
  to?: View;
  /** How far into the scene it arrives there (0 to 1): 0.75, if left out. */
  by?: number;
  /** Countries that speak in this scene, in this order. */
  say?: readonly string[];
  /** Countries named on the picture; those that speak, if left out. */
  names?: readonly string[];
}

const SHOTS: Readonly<Record<string, Shot>> = {
  strike: { cam: [-68, 16, 4.4], to: [-81, 24, 2.5], names: ["HAV"] },
  stories: { cam: [-87, 30, 2.8], say: ["US", "CU"] },
  proof: { cam: [-82, 26, 2.7] },
  americas: {
    cam: [-66, -4, 2.95],
    say: ["CO", "AR", "SV", "BR", "MX", "UY"],
    names: ["CO", "AR", "SV", "BR", "MX"],
  },
  mexico: { cam: [-101, 22, 2.5], names: ["MX"] },
  argentina: { cam: [-63, -32, 2.6], names: ["AR"] },
  europe: { cam: [8, 50, 2.35], say: ["FR", "ES", "NO", "DE", "GB"] },
  africa: { cam: [2, 7, 2.75], say: ["CV", "KE", "ZA", "NG"], names: ["CV"] },
  // Asia, then on to Oceania, which has no scene of its own.
  asia: { cam: [98, 32, 2.95], to: [118, 0, 2.95], by: 0.55, say: ["CN", "RU", "IN", "JP"] },
  map: { cam: [11, 0, 4.4] },
  home: { cam: [-96, 34, 2.9] },
  next: { cam: [-40, 16, 4.4] },
};

/** From each of these scenes to the next, the rest of these parts of the world speak too. */
const PARTS: readonly (readonly [scene: string, parts: readonly string[]])[] = [
  ["americas", ["americas"]],
  ["europe", ["europe"]],
  ["africa", ["africa"]],
  ["asia", ["asia", "oceania"]],
];

export interface Place {
  name: string;
  at: readonly [number, number];
}

/** Places that are named or speak without being in the list of statements. */
const OWN_PLACES: Readonly<Record<string, Place>> = {
  US: { name: "United States", at: [-98, 39] },
  CU: { name: "Cuba", at: [-79, 21.8] },
  HAV: { name: "Havana", at: [-82.35, 23.14] },
};

export interface Direction {
  places: ReadonlyMap<string, Place>;
  /** The second each place lights up. */
  speaks: ReadonlyMap<string, number>;
  /** Those with a scene of their own send out wider rings. */
  loud: ReadonlySet<string>;
  /** When each of the listed countries spoke, in order. */
  order: readonly number[];
  names: readonly { scene: string; code: string; from: number; to: number }[];
  path: readonly { t: number; view: View }[];
}

export function direct(scenes: readonly TimedScene[], said: readonly Statement[]): Direction {
  const scene = (id: string) =>
    must(
      scenes.find((s) => s.id === id),
      id,
    );
  const places = new Map<string, Place>(said.map((s) => [s.code, { name: s.name, at: s.at }]));
  for (const [code, p] of Object.entries(OWN_PLACES)) places.set(code, p);

  const speaks = new Map<string, number>();
  const strike = scene("strike");
  speaks.set("HAV", strike.t + strike.d * 0.55);
  for (const s of scenes) {
    const say = SHOTS[s.id]?.say ?? [];
    const step = say.length > 4 ? 0.95 : 0.7;
    say.forEach((code, i) => {
      speaks.set(code, s.t + 0.7 + i * step);
    });
  }
  const loud = new Set([...speaks.keys()].filter((c) => c !== "HAV"));
  PARTS.forEach(([id, parts], j) => {
    const from = scene(id).t;
    const until = scene(PARTS[j + 1]?.[0] ?? "map").t;
    const rest = said.filter((s) => !loud.has(s.code) && parts.includes(partOfWorld(s.at)));
    // Not from north to south: here and there, like a room that starts to talk.
    rest.forEach((s, i) => {
      const u = (((i * 5) % rest.length) + 0.5) / rest.length;
      speaks.set(s.code, from + 2.2 + u * (until - from - 3));
    });
  });

  const names = scenes.flatMap((s) => {
    const shot = must(SHOTS[s.id], `shot for ${s.id}`);
    const end = s.t + s.d;
    return (shot.names ?? shot.say ?? []).map((code) => {
      const spoke = speaks.get(code) ?? 0;
      return { scene: s.id, code, from: Math.max(s.t + 0.5, spoke > end ? 0 : spoke), to: end };
    });
  });

  const path = scenes.flatMap((s, i): { t: number; view: View }[] => {
    const { cam, to, by = 0.75 } = must(SHOTS[s.id], `shot for ${s.id}`);
    if (to)
      return [
        // The film opens on its first view; later ones are reached from the scene before.
        { t: s.t + (i > 0 ? 1.7 : 0), view: cam },
        { t: s.t + s.d * by, view: to },
      ];
    if (s.key)
      return [
        { t: s.t, view: cam },
        { t: s.t + s.d, view: cam },
      ];
    return [{ t: s.t + 1.7, view: cam }];
  });

  return {
    places,
    speaks,
    loud,
    order: said.map((s) => must(speaks.get(s.code), s.code)).sort((a, b) => a - b),
    names,
    path,
  };
}
