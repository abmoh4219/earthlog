// The globe's arithmetic, without three.js: unpacking the land and bending it like the shader.
import { mix, must } from "../math.ts";
import type { VoicesData } from "./data.ts";

export const RAD = Math.PI / 180;

/** An angle brought into -π..π. */
export const wrap = (x: number) => ((((x + Math.PI) % TURN) + TURN) % TURN) - Math.PI;
const TURN = 2 * Math.PI;

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export interface Land {
  count: number;
  /** Longitude, latitude in radians. */
  ll: Float32Array;
  rgb: Uint8Array;
  /** Index into codes. */
  owner: Uint8Array;
}

/** The land points, from their places on a spiral that covers the sphere evenly. */
export function unpackLand(d: VoicesData): Land {
  const owner = bytes(d.owners);
  const gaps = bytes(d.gaps);
  const colors = new Uint16Array(bytes(d.colors).buffer);
  if (owner.length !== d.n || colors.length !== d.n) throw new Error("The land file is damaged");
  const ll = new Float32Array(d.n * 2);
  const rgb = new Uint8Array(d.n * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  let p = 0;
  let j = 0;
  for (let i = 0; i < d.n; i++) {
    while (gaps[j] === 255) {
      p += 255;
      j++;
    }
    p += gaps[j++] ?? 0;
    ll[i * 2] = wrap(p * golden);
    ll[i * 2 + 1] = Math.asin(1 - (2 * (p + 0.5)) / d.N);
    const v = colors[i] ?? 0;
    rgb.set([((v >> 11) & 31) * 8.22, ((v >> 5) & 63) * 4.04, (v & 31) * 8.22], i * 3);
  }
  return { count: d.n, ll, rgb, owner };
}

/** How the sheet is bent: k 1 globe, 0 flat; m 1 Equal Earth; l0 the middle meridian. */
export interface Bend {
  k: number;
  m: number;
  l0: number;
}

/** `bend` of shaders.ts. Longitude and latitude in radians. */
export function bend(
  lon: number,
  ph: number,
  h: number,
  b: Bend,
): readonly [number, number, number] {
  const la = wrap(lon - b.l0);
  const th = Math.asin(0.8660254 * Math.sin(ph));
  const t2 = th * th;
  const t6 = t2 * t2 * t2;
  const ew =
    Math.cos(th) / (0.8660254 * (1.340264 - 0.243318 * t2 + t6 * (0.006251 + 0.034164 * t2)));
  const ey = th * (1.340264 - 0.081106 * t2 + t6 * (0.000893 + 0.003796 * t2));
  const w = mix(Math.cos(ph), ew * 0.92, b.m);
  const y = mix(Math.sin(ph), ey * 0.92, b.m);
  const k = Math.max(b.k, 0.0005);
  const nx = mix(0, Math.cos(ph) * Math.sin(la * k), b.k);
  const ny = mix(0, Math.sin(ph), b.k);
  const nz = mix(1, Math.cos(ph) * Math.cos(la * k), b.k);
  const f = h / Math.hypot(nx, ny, nz);
  return [
    (w * Math.sin(la * k)) / k + nx * f,
    y + ny * f,
    (w * (Math.cos(la * k) - 1)) / k + w * b.k + nz * f,
  ];
}

/** The part of the world a statement comes from: the film visits them one by one. */
export function partOfWorld([lon, lat]: readonly [number, number]): string {
  if (lon < -30) return "americas";
  if (lon > 110 && lat < -8) return "oceania";
  if (lat > 36 && lon < 45) return "europe";
  if (lat < 37 && lon < 52 && !(lon > 34 && lat > 12)) return "africa";
  return "asia";
}

/** Angle between two places, radians. */
export function angleBetween(lon0: number, lat0: number, lon1: number, lat1: number): number {
  const c =
    Math.sin(lat0) * Math.sin(lat1) + Math.cos(lat0) * Math.cos(lat1) * Math.cos(lon0 - lon1);
  return Math.acos(Math.min(1, Math.max(-1, c)));
}

export const colorBytes = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(must(hex.slice(i, i + 2)), 16));
