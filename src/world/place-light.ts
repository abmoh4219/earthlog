// The light a place has at a moment, from the sun's real position. Pure numbers, no three.js.
import { subsolarPoint } from "../globe/sun.ts";
import { clamp, smoothstep } from "./maths.ts";

const RAD = Math.PI / 180;

export type Rgb = [number, number, number];

/** Where the sun stands, in degrees: height over the horizon, and compass direction (0 north). */
export function sunAt(date: number, lat: number, lon: number) {
  const over = subsolarPoint(new Date(date));
  const hour = (lon - over.lon) * RAD;
  const [here, sun] = [lat * RAD, over.lat * RAD];
  const up = Math.sin(here) * Math.sin(sun) + Math.cos(here) * Math.cos(sun) * Math.cos(hour);
  const east = -Math.cos(sun) * Math.sin(hour);
  const north = Math.cos(here) * Math.sin(sun) - Math.sin(here) * Math.cos(sun) * Math.cos(hour);
  return {
    altitude: Math.asin(clamp(up, -1, 1)) / RAD,
    azimuth: (Math.atan2(east, north) / RAD + 360) % 360,
  };
}

/** Colours in linear light by the sun's height in degrees; blended in between. */
type Stops = readonly (readonly [altitude: number, colour: Rgb])[];

const SKY_TOP: Stops = [
  [-14, [0.006, 0.011, 0.032]],
  [-7, [0.018, 0.04, 0.13]],
  [-1, [0.06, 0.14, 0.34]],
  [8, [0.12, 0.29, 0.6]],
  [30, [0.1, 0.3, 0.68]],
];
const SKY_EDGE: Stops = [
  [-14, [0.03, 0.036, 0.07]],
  [-7, [0.085, 0.12, 0.24]],
  [-1, [0.36, 0.4, 0.52]],
  [8, [0.66, 0.74, 0.8]],
  [30, [0.66, 0.79, 0.88]],
];
/** The glow around the sun, still there a while after it has set. */
const GLOW: Stops = [
  [-14, [0, 0, 0]],
  [-8, [0.22, 0.08, 0.05]],
  [-2, [0.85, 0.36, 0.14]],
  [5, [0.7, 0.4, 0.18]],
  [20, [0.22, 0.17, 0.1]],
];
const SUNLIGHT: Stops = [
  [0, [1, 0.5, 0.22]],
  [10, [1, 0.78, 0.54]],
  [30, [1, 0.94, 0.85]],
];
/** #8fa9e6 in linear light. */
const MOONLIGHT: Rgb = [0.275, 0.397, 0.791];
/** The moon is drawn, not computed: always high, so that a night city keeps its shape. */
const MOON_FROM: Rgb = [-0.5, 0.75, 0.42];

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function colourAt(stops: Stops, altitude: number): Rgb {
  const after = stops.findIndex(([at]) => at > altitude);
  const last = stops.length - 1;
  const [from, a] = stops[after < 0 ? last : Math.max(0, after - 1)] ?? [0, [0, 0, 0] as Rgb];
  const [to, b] = stops[after < 0 ? last : after] ?? [0, a];
  return to === from ? [...a] : mix(a, b, clamp((altitude - from) / (to - from), 0, 1));
}

export interface PlaceLight {
  /** 0 by day, 1 at night: how much of the lamps and windows shows. */
  night: number;
  /** How much of the sky's colour is taken away. */
  grey: number;
  /** Toward the sun, x to the east, z to the south. */
  sun: Rgb;
  top: Rgb;
  edge: Rgb;
  glow: Rgb;
  haze: Rgb;
  /** The one light with shadows: the sun, or the moon after sunset. */
  lamp: { from: Rgb; colour: Rgb; strength: number };
  sky: { colour: Rgb; strength: number };
  exposure: number;
}

export function lightFor(sun: { altitude: number; azimuth: number }, grave: boolean): PlaceLight {
  const { altitude } = sun;
  const [height, compass] = [altitude * RAD, sun.azimuth * RAD];
  const toward: Rgb = [
    Math.sin(compass) * Math.cos(height),
    Math.sin(height),
    -Math.cos(compass) * Math.cos(height),
  ];
  const night = 1 - smoothstep(-7, 3, altitude);
  const top = colourAt(SKY_TOP, altitude);
  const edge = colourAt(SKY_EDGE, altitude);
  const glow = colourAt(GLOW, altitude);
  let haze = mix(edge, glow, 0.14);
  if (grave) {
    const plain = (haze[0] + haze[1] + haze[2]) / 3;
    haze = mix(haze, [plain, plain, plain], 0.55);
  }
  const day = altitude > -0.5;
  const strength = day ? 4.6 * smoothstep(-1, 8, altitude) : 0.55;
  return {
    night,
    grey: grave ? 0.55 : 0,
    sun: toward,
    top,
    edge,
    glow,
    haze,
    lamp: {
      // Never flatter than this, or one shadow covers the whole city.
      from: day ? [toward[0], Math.max(toward[1], 0.16), toward[2]] : MOON_FROM,
      colour: day ? colourAt(SUNLIGHT, altitude) : MOONLIGHT,
      strength: strength * (grave ? 0.45 : 1),
    },
    sky: {
      colour: mix(top, edge, 0.65),
      strength: (grave ? 1.5 : 1) * (0.55 + 0.45 * (1 - night)),
    },
    exposure: (grave ? 0.74 : 0.95) + 0.75 * night,
  };
}
