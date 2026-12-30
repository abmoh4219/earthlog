// The globe's parts as three.js geometry: land points, the dark body, the rings of a voice.
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  FloatType,
  PlaneGeometry,
  RGBAFormat,
} from "three";
import { must } from "../math";
import type { VoicesData } from "./data";
import type { Direction } from "./direction";
import { angleBetween, colorBytes, type Land, RAD } from "./geometry";

const NEVER = 1000;

/** A row of 256 pixels, one per country: when it speaks, and the colour of its group. */
export function countryTables(data: VoicesData, plan: Direction, colors: readonly string[]) {
  const when = new Float32Array(256 * 4);
  const group = new Uint8Array(256 * 4).fill(255);
  for (let i = 0; i < 256; i++) when[i * 4 + 3] = NEVER;
  const groupOf = new Map(data.said.map((s) => [s.code, s.group]));
  data.codes.forEach((code, i) => {
    when[i * 4 + 3] = plan.speaks.get(code) ?? NEVER;
    const color = colors[(groupOf.get(code) ?? 0) - 1];
    group.set(color ? colorBytes(color) : [51, 56, 69], i * 4);
  });
  const tS = new DataTexture(when, 256, 1, RGBAFormat, FloatType);
  const tG = new DataTexture(group, 256, 1);
  tS.needsUpdate = true;
  tG.needsUpdate = true;
  return { tS, tG };
}

export function landGeometry(land: Land, codes: readonly string[], plan: Direction) {
  const { count, ll, owner } = land;
  const id = new Float32Array(count);
  const fromMiddle = new Float32Array(count);
  const middles = codes.map((c) => plan.places.get(c)?.at);
  for (let i = 0; i < count; i++) {
    const o = owner[i] ?? 0;
    id[i] = o;
    const m = middles[o];
    if (m) fromMiddle[i] = angleBetween(ll[i * 2] ?? 0, ll[i * 2 + 1] ?? 0, m[0] * RAD, m[1] * RAD);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("ll", new BufferAttribute(ll, 2));
  g.setAttribute("rgb", new BufferAttribute(land.rgb, 3, true));
  g.setAttribute("id", new BufferAttribute(id, 1));
  g.setAttribute("dl", new BufferAttribute(fromMiddle, 1));
  return g;
}

export function bodyGeometry() {
  const g = new PlaneGeometry(1, 1, 128, 64);
  const p = g.getAttribute("position");
  const ll = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    ll[i * 2] = p.getX(i) * 2 * Math.PI * 0.9999;
    ll[i * 2 + 1] = p.getY(i) * Math.PI * 0.9999;
  }
  g.setAttribute("ll", new BufferAttribute(ll, 2));
  return g;
}

export function ringGeometry(plan: Direction) {
  const SEGMENTS = 72;
  const where: number[] = [];
  const how: number[] = [];
  for (const [code, t] of plan.speaks) {
    const [lon, lat] = must(plan.places.get(code), code).at;
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < SEGMENTS; i++)
        for (const end of [0, 1]) {
          where.push(lon * RAD, lat * RAD, ((i + end) / SEGMENTS) * 2 * Math.PI);
          how.push(t + ring * 0.35, plan.loud.has(code) ? 0.8 : 0.4);
        }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(where, 3));
  g.setAttribute("b", new Float32BufferAttribute(how, 2));
  return g;
}
