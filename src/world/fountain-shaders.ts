// Lava at night: drops thrown to their measured height, the light they cast on the ground, the
// lava that spreads, and smoke. The flow and the smoke are drawn, not mapped.
// Shared uniforms: uTime (s), uPixel, uMeasure, uMeasured, uSpread, uHot, uGlow (first x, last x,
// strength), uLevel and uRow (height and z of the row), uLast (x of the newest one).

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}`;

export const CRATER_VERTEX = /* glsl */ `
varying vec3 vAt, vUp;
void main() { vAt = position; vUp = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const CRATER_FRAGMENT = /* glsl */ `
varying vec3 vAt, vUp;
uniform vec3 uGlow; uniform float uTime, uSpread, uHot, uLevel, uRow, uLast;
${NOISE}
// Light from a jet at from on rock that faces n.
float lamp(vec3 from, vec3 n, float around) {
  vec3 L = from - vAt; float d = length(L);
  return (max(dot(n, L / d), 0.) + around) / (d * d + 9000.);
}
void main() {
  float r = noise(vAt.xz * .02) * .5 + noise(vAt.xz * .09) * .3 + noise(vAt.xz * .4) * .2;
  vec3 n = normalize(normalize(vUp) + vec3(noise(vAt.xz * .15) - .5, 0., noise(vAt.xz * .15 + 7.) - .5) * .5);
  vec3 rock = mix(vec3(.055, .05, .05), vec3(.13, .115, .105), r);
  float moon = max(dot(n, normalize(vec3(-.5, .55, -.6))), 0.);
  vec3 c = rock * vec3(.16, .21, .36) * (.25 + 1.1 * moon);
  float x = clamp(vAt.x, uGlow.x, uGlow.y);
  c += rock * vec3(1., .30, .07) * uGlow.z * lamp(vec3(x, uLevel + 90., uRow), n, .12) * 42000. * (.9 + .1 * sin(uTime * 9.));
  c += rock * vec3(1., .32, .08) * uHot * lamp(vec3(uLast, uLevel + 70., uRow), n, .15) * 90000.;
  // Lava from the newest one: lobes that grow, a dark crust with bright cracks.
  vec2 q = vAt.xz - vec2(uLast, uRow);
  float d = length(q), way = atan(q.y, q.x + 1e-4);
  float edge = uSpread * 720. * (.55 + .45 * noise(vec2(way * 2.2, 3.))) * (1. - .35 * step(0., -q.y));
  float lava = (1. - smoothstep(edge * .86, edge + 1., d)) * step(.01, uSpread);
  float crack = pow(1. - abs(2. * noise(vAt.xz * .045 + vec2(uTime * .10, -uTime * .05)) - 1.), 7.)
    + .6 * pow(1. - abs(2. * noise(vAt.xz * .12 - vec2(uTime * .08, 0.)) - 1.), 9.);
  float hot = exp(-d / 260.);
  c = mix(c, vec3(.035, .012, .008) + uHot * (vec3(1.5, .24, .025) * crack * (.45 + 1.1 * hot) + vec3(1., .20, .03) * hot * hot * .6), lava);
  float fog = 1. - exp(-pow(length(cameraPosition - vAt) * .00021, 2.));
  gl_FragColor = vec4(mix(c, vec3(.012, .013, .024), fog), 1.);
}`;

/** Most times one fountain can start and stop in a film. */
export const SPANS = 3;

/**
 * One point is one drop, thrown again and again. aJet: height in metres, index, seed, 1 for the
 * newest. aFrom and aUntil: the spans in which it throws (litSpans); unused ones lie after the
 * film. A drop shows only if it left the ground while its fountain was throwing, so a jet that
 * stops empties from the bottom up. The sums are launchSpeed() and airTime() in fountains.ts.
 */
export const dropsVertex = (dying: number) => /* glsl */ `
#define DYING ${dying.toFixed(1)}
attribute vec4 aJet; attribute vec3 aFrom, aUntil;
uniform float uTime, uPixel, uMeasure, uMeasured, uSpread;
varying vec3 vColor; varying float vBright;
float rand(float x) { return fract(sin(x * 91.7) * 43758.5); }
void main() {
  float big = aJet.w, seed = aJet.z;
  float a = rand(seed + aJet.y), b = rand(seed * 3.1 + aJet.y), c = rand(seed * 7.7 + aJet.y);
  // Some drops reach the measured height, none goes beyond it.
  float v = sqrt(19.62 * aJet.x * mix(.42, 1., pow(a, .55)));
  float T = 2. * v / 9.81, age = mod(uTime + b * T, T), born = uTime - age;
  vec3 in3 = step(aFrom, vec3(born)) * (1. - step(aUntil, vec3(born)));
  float on = min(1., in3.x + in3.y + in3.z);
  // A fountain that ends doesn't break off: its last drops are thrown lower and lower.
  vec3 left = mix(vec3(DYING), clamp(aUntil - vec3(born), 0., DYING), in3) / DYING;
  float low = min(left.x, min(left.y, left.z));
  float y = v * sqrt(low) * age - 4.905 * age * age;
  if (y < 0. && low < 1.) on = 0.;
  float sideways = (.6 + c * 1.7) * mix(1.15, 4.6, big) * age, way = 6.2832 * rand(seed * 13. + aJet.y);
  vec3 p = position + vec3(cos(way) * sideways + sin(uTime * .7 + aJet.y) * y * .012, max(y, 0.), sin(way) * sideways);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float cool = age / T;
  gl_PointSize = clamp((2.4 + 2.6 * c) * mix(1., 1.7, big) * uPixel * 900. / -mv.z, 1., 14. * uPixel);
  vColor = mix(vec3(1., .50, .12), vec3(.95, .10, .015), smoothstep(0., .75, cool));
  // While one is measured, or the newest plays, the others step back.
  float chosen = uMeasure * step(abs(aJet.y - uMeasured), .5);
  float others = mix(1., mix(.30, 1., max(chosen, big)), max(uMeasure, uSpread));
  vBright = on * mix(.34, .085, big) * (1. - .55 * cool) * others;
}`;

export const DROPS_FRAGMENT = /* glsl */ `
varying vec3 vColor; varying float vBright;
void main() {
  if (vBright <= 0.) discard;
  gl_FragColor = vec4(vColor * smoothstep(1., .1, length(gl_PointCoord - .5) * 2.) * vBright, 1.);
}`;

/** Smoke over the newest one, lit from below. `position` holds three random numbers. */
export const SMOKE_VERTEX = /* glsl */ `
uniform float uTime, uHot, uPixel, uLevel, uRow, uLast;
varying float vRise, vThick;
void main() {
  float a = fract(position.x + uTime * .018), y = a * 1500., wide = 110. + y * .42;
  vec3 p = vec3(uLast - a * a * 520. + (position.y - .5) * wide, uLevel + 120. + y, uRow + (position.z - .5) * wide);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(280. * uPixel * 900. / max(-mv.z, 1.) * (.5 + a), 420. * uPixel);
  vRise = a;
  vThick = uHot * smoothstep(0., .1, a) * (1. - smoothstep(.5, 1., a)) * .05;
}`;

export const SMOKE_FRAGMENT = /* glsl */ `
varying float vRise, vThick;
void main() {
  vec3 c = mix(vec3(.42, .10, .03), vec3(.06, .062, .09), smoothstep(0., .42, vRise));
  gl_FragColor = vec4(c, smoothstep(1., 0., length(gl_PointCoord - .5) * 2.) * vThick);
}`;

export const NIGHT_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const NIGHT_FRAGMENT = /* glsl */ `
varying vec3 vDir; uniform vec3 uGlow; uniform float uHot;
${NOISE}
void main() {
  vec3 n = normalize(vDir); float y = max(n.y, 0.);
  vec3 c = mix(vec3(.013, .014, .026), vec3(.002, .003, .010), smoothstep(0., .5, y));
  c += vec3(.30, .075, .015) * exp(-y * 7.) * (uGlow.z * .35 + uHot * .28);
  vec2 g = n.xz / (y + .25) * 150.;
  c += step(.9972, hash(floor(g))) * smoothstep(.5, 0., length(fract(g) - .5)) * smoothstep(.04, .3, y) * .6;
  gl_FragColor = vec4(c, 1.);
}`;
