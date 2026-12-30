// The painted light of a city at dusk and at night. One set of shared uniforms drives them all.
// Every value here is drawn, not measured: which windows are lit, how bright a street is.

const HASH = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;
const NOISE = /* glsl */ `${HASH}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}`;

// ── Buildings: added to three's Lambert material ──────────────────────────────

export const BUILDING_VERTEX = {
  "#include <common>": /* glsl */ `#include <common>
attribute vec3 aFace; attribute float aSeed;
varying vec3 vFace; varying float vSeed; varying float vRoof; varying vec3 vAt;`,
  "#include <begin_vertex>": /* glsl */ `#include <begin_vertex>
vFace = aFace; vSeed = aSeed; vRoof = step(.5, normal.y); vAt = position;`,
};

export const BUILDING_FRAGMENT = {
  "#include <common>": /* glsl */ `#include <common>
// vFace: metres along the wall, metres above the ground, height of the building.
varying vec3 vFace; varying float vSeed; varying float vRoof; varying vec3 vAt;
uniform float uNight, uWindows, uDusk; uniform vec2 uSunset;
${HASH}
float gLit, gGlass; vec3 gColor;`,
  "#include <color_fragment>": /* glsl */ `#include <color_fragment>
float tall = smoothstep(60., 180., vFace.z);
float glassy = tall * step(.35, fract(vSeed * 3.));
diffuseColor.rgb = mix(
  mix(vec3(.40, .37, .34), vec3(.52, .49, .46), fract(vSeed * 7.)),
  mix(vec3(.15, .19, .24), vec3(.24, .28, .33), fract(vSeed * 13.)), glassy);
// A grid of windows, one floor every 3.7 m; edges are softened by how small they are on screen.
vec2 q = vFace.xy / vec2(mix(3.1, 2.7, tall), 3.7) + vec2(vSeed * 17., 0.);
vec2 id = floor(q), f = fract(q), fw = fwidth(q);
vec2 e = smoothstep(vec2(.10, .20) - fw, vec2(.10, .20) + fw, f)
  * (1. - smoothstep(vec2(.90, .84) - fw, vec2(.90, .84) + fw, f));
float win = e.x * e.y;
float busy = mix(.32, .27, tall) * (.35 + 1.2 * fract(vSeed * 29.));
float r = hash(id + vSeed * 91.), fl = hash(vec2(id.y, vSeed * 53.));
float floorOn = step(.82, fl) * tall;
float lit = max(step(1. - busy, r), floorOn * .75);
float on = step(mix(fract(r * 57.), fl, .4), uWindows * 1.02);
// Far away the windows melt into their average, or they would flicker.
float far = smoothstep(.6, 1.6, max(fw.x, fw.y));
gLit = mix(win * lit * on * (.45 + .75 * f.y) * (.25 + 1.1 * fract(r * 31.)),
  (.30 * busy + .07 * floorOn) * uWindows, far) * (1. - vRoof);
vec3 warm = mix(vec3(1., .56, .24), vec3(1., .78, .50), fract(r * 17.));
gColor = mix(warm, vec3(.78, .89, 1.), tall * step(.45, fract(vSeed * 5. + r * .3)));
gGlass = win * (1. - vRoof) * (1. - far) * mix(.5, 1., glassy);
diffuseColor.rgb *= mix(1., .35, gGlass) * (1. - .3 * vRoof);`,
  "#include <emissivemap_fragment>": /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += gColor * gLit * 1.9 * uNight;
// Street light washing up the lowest floors, and a lit crown on the tallest towers.
totalEmissiveRadiance += vec3(1., .50, .20) * exp(-max(vFace.y, 0.) / 13.) * .10 * uNight * uWindows * (1. - vRoof);
float crown = smoothstep(.955, .965, vFace.y / max(vFace.z, 1.)) * step(170., vFace.z) * (1. - vRoof);
totalEmissiveRadiance += mix(vec3(1., .84, .62), vec3(.70, .85, 1.), step(.5, fract(vSeed * 11.)))
  * crown * .75 * uNight * smoothstep(.3, .5, uWindows);
// The sky and the sunset in the glass.
vec3 nn = normalize(cross(dFdx(vAt), dFdy(vAt))), vv = normalize(vAt - cameraPosition);
vec3 rr = reflect(vv, nn * sign(-dot(nn, vv)));
float fr = .06 + .94 * pow(1. - min(abs(dot(nn, vv)), 1.), 4.);
vec3 skyR = mix(vec3(.02, .035, .075), vec3(.05, .09, .18), uDusk)
  + vec3(1., .42, .16) * uDusk * pow(max(dot(normalize(rr.xz + 1e-4), uSunset), 0.), 5.) * exp(-abs(rr.y) * 5.) * 1.1;
totalEmissiveRadiance += skyR * fr * (.35 + .65 * glassy) * (1. - vRoof) * step(0., rr.y + .15);`,
};

// ── Ground: the sea is cut out, the streets glow ──────────────────────────────

export const GROUND_FRAGMENT = {
  "#include <common>": /* glsl */ `#include <common>
uniform sampler2D uWater; uniform float uNight, uWindows;`,
  "#include <map_fragment>": /* glsl */ `if (texture2D(uWater, vMapUv).r > .5) discard;
#include <map_fragment>`,
  "#include <emissivemap_fragment>": /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance *= uNight * .8 * smoothstep(.0, .5, uWindows);`,
};

// ── Sky ───────────────────────────────────────────────────────────────────────

export const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const SKY_FRAGMENT = /* glsl */ `
varying vec3 vDir; uniform float uDusk; uniform vec3 uFog; uniform vec2 uSunset;
${HASH}
void main() {
  vec3 n = normalize(vDir);
  float y = max(n.y, 0.);
  vec3 night = mix(vec3(.030, .032, .055), vec3(.003, .006, .018), smoothstep(0., .45, y));
  vec3 dusk = mix(vec3(.20, .13, .16), vec3(.012, .03, .085), smoothstep(0., .40, y));
  vec3 c = mix(night, dusk, uDusk);
  float s = max(dot(normalize(n.xz + 1e-5), uSunset), 0.);
  c += vec3(1., .36, .10) * uDusk * pow(s, 3.) * exp(-y * 9.) * .75;
  vec2 g = n.xz / (y + .25) * 140.;
  float star = step(.9975, hash(floor(g))) * smoothstep(.5, .0, length(fract(g) - .5));
  c += star * (1. - uDusk) * smoothstep(.05, .35, y) * .45;
  gl_FragColor = vec4(mix(uFog, c, smoothstep(-.012, .02, n.y)), 1.);
}`;

// ── Water: the mirrored picture, stretched and broken by small waves ──────────

export const WATER_VERTEX = /* glsl */ `
uniform mat4 textureMatrix; varying vec4 vMirror; varying vec3 vAt;
void main() {
  vMirror = textureMatrix * vec4(position, 1.);
  vAt = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

export const WATER_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse; uniform float uTime, uDusk; uniform vec3 uFog;
varying vec4 vMirror; varying vec3 vAt;
${NOISE}
void main() {
  vec2 uv = vMirror.xy / vMirror.w, p = vAt.xz;
  float D = length(cameraPosition - vAt), k = 1. / (1. + D * .0012);
  float a = noise(p * .05 + uTime * .35) + .6 * noise(p * .16 - uTime * .6) + .3 * noise(p * .5 + uTime) - .95;
  float b = noise(p * .07 + 9. - uTime * .3) + .5 * noise(p * .3 + uTime * .7) - .75;
  vec3 r = vec3(0.);
  for (int i = -3; i <= 3; i++)
    r += min(texture2D(tDiffuse, uv + vec2(b * .012 * k, a * .030 * k + float(i) * .0065)).rgb, vec3(4.));
  r /= 7.;
  vec3 v = normalize(cameraPosition - vAt);
  float F = .04 + .96 * pow(clamp(1. - v.y, 0., 1.), 3.2);
  vec3 c = mix(vec3(.004, .011, .022), vec3(.012, .019, .034), uDusk) * (1. + a * .3) + r * mix(F, 1., .18) * 1.15;
  gl_FragColor = vec4(mix(uFog, c, exp(-pow(D * .00030, 2.))), 1.);
}`;

// ── The counted lights ────────────────────────────────────────────────────────

export const NUMBER = 1;
export const COLUMNS = 2;
export const STREETS = 3;
/** Most parts (colours or columns) one picture can have. */
export const PARTS = 8;

/**
 * With ON_STREETS defined, for the last picture only: it needs a place and a way for every
 * light, eight times the data of the others.
 *
 * Every light knows its index. Its place in a picture follows from that: its share of the
 * digits from left to right, its column, or its street. `s` is 0 for the picture the lights
 * leave and 1 for the one they form.
 */
export const lightsVertex = (spread: number, move: number) => /* glsl */ `
#define PARTS ${PARTS}
attribute float aSeed;
#ifdef ON_STREETS
attribute vec3 aBend, aFar;
#endif
uniform float uFlow, uGone, uLift[2], uMost[2];
uniform float uTime, uWide, uMove, uPixel, uStride; uniform vec3 uAt, uRight;
uniform int uKind[2]; uniform float uTotal[2], uSize[2], uBright[2];
uniform highp sampler2D uDigitsA, uDigitsB; uniform float uInk[2];
// uBox: middle, width and height of each column. uEnds: the last light of parts 0-3 and 4-7.
uniform vec4 uBox[PARTS * 2], uEnds[4]; uniform vec3 uTint[PARTS * 2];
varying vec3 vColor; varying float vBright;

vec2 digit(int s, float k) {
  ivec2 at = ivec2(int(k) % 512, int(k) / 512);
  return s == 0 ? texelFetch(uDigitsA, at, 0).xy : texelFetch(uDigitsB, at, 0).xy;
}
vec3 place(int s, float i, vec3 r, vec3 ahead, out vec3 tint) {
  vec4 past = step(uEnds[s * 2], vec4(i)) + step(uEnds[s * 2 + 1], vec4(i));
  int part = min(int(dot(past, vec4(1.))), PARTS - 1);
  tint = uTint[s * PARTS + part];
  if (uKind[s] == ${COLUMNS}) {
    vec4 b = uBox[s * PARTS + part];
    return vec3(uAt.x, 3., uAt.z) + uRight * (b.x + (r.x - .5) * b.y)
      + ahead * (r.y - .5) * b.y + vec3(0., r.z * b.z, 0.);
  }
#ifdef ON_STREETS
  if (uKind[s] == ${STREETS}) {
    vec3 unit = vec3(.5, .1, .5);
    float w = uFlow * (.45 + .9 * r.x);
    return w < 1. ? mix(position, aBend * unit, w) : mix(aBend, aFar, min(w - 1., 1.)) * unit;
  }
#endif
  vec2 d = digit(s, min(floor((i + r.x) / max(uTotal[s], 1.) * uInk[s]), uInk[s] - 1.));
  d += (r.yz - .5) / 1800.;
  return uAt + uRight * d.x * uWide + vec3(0., uLift[s] + d.y * uWide, 0.) + ahead * (r.y - .5) * 12.;
}
void main() {
  float i = float(gl_VertexID) * uStride;
  // Three independent random numbers per light (PCG3D, Jarzynski and Olano 2020). Multiples of
  // one seed would line up as stripes in the columns.
  uvec3 h = uvec3(uint(i), 7u, 11u) * 1664525u + 1013904223u;
  h.x += h.y * h.z; h.y += h.z * h.x; h.z += h.x * h.y;
  h ^= h >> 16u;
  h.x += h.y * h.z; h.y += h.z * h.x; h.z += h.x * h.y;
  vec3 r = vec3(h) / 4294967296.;
  float s2 = r.x, s3 = r.y, s4 = r.z;
  vec3 ahead = vec3(uRight.z, 0., -uRight.x), tintA, tintB;
  float hadA = uKind[0] > 0 && i < uTotal[0] ? 1. : 0., hasB = uKind[1] > 0 && i < uTotal[1] ? 1. : 0.;
  if (hadA + hasB == 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
  vec3 b = place(1, i, r, ahead, tintB), a = b;
  tintA = tintB;
  // Settled, or new: no other place to work out. Half the work for half a million lights.
  if (uMove < 1. && hadA > 0.) a = place(0, i, r, ahead, tintA);
  // Near streets first; anywhere else, at random.
  float order = s3;
#ifdef ON_STREETS
  const bool out3 = true;
  order = .7 * clamp(dot(position - uAt, ahead) / 2400., 0., 1.) + .3 * s3;
#else
  const bool out3 = false;
#endif
  // lightProgress() in timeline.ts is the same sum.
  float g = clamp((uMove - order * ${spread.toFixed(3)}) / ${move.toFixed(3)}, 0., 1.);
  g = g * g * (3. - 2. * g);
  vec3 high = b + vec3((s2 - .5) * 1500., 260. + s3 * 700., (s4 - .5) * 900.);
  vec3 lift = vec3((s2 - .5) * 260., 90. + s3 * 170., (s3 - .5) * 200.) * (out3 ? 1. : .35);
  if (uKind[0] == ${NUMBER} && uKind[1] == ${NUMBER}) lift *= .15;
  vec3 mid = mix(a, b, .45) + lift;
  // A light that joins comes from the sky; the others bend from one picture to the next.
  vec3 q = hadA > 0. ? mix(mix(a, mid, g), mix(mid, b, g), g) : mix(high, b, 1. - pow(1. - g, 3.));
  if (!out3) q += vec3(sin(uTime * 1.3 + aSeed * 60.), cos(uTime * 1.1 + s3 * 50.), 0.) * .8;
  vec4 mv = viewMatrix * vec4(q, 1.);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z, size = mix(hadA > 0. ? uSize[0] : uSize[1], uSize[1], g) * uPixel * 900. / d;
  // Close to half a million lights, bigger ones would only blur into a wall and cost a slow
  // computer its frames. They stay small and shine more instead, so one sees single lights.
  float drawn = clamp(size, 1., mix(hadA > 0. ? uMost[0] : uMost[1], uMost[1], g) * uPixel);
  gl_PointSize = drawn;
  vBright = (size < 1. ? size * size : min(size * size / (drawn * drawn), 1.7)) * mix(hadA > 0. ? uBright[0] : .13, uBright[1], out3 ? smoothstep(0., .35, g) : g)
    * mix(hadA, hasB, hadA > 0. ? g : smoothstep(0., .15, g))
    * smoothstep(25., 140., d) * exp(-pow(d * .00036, 2.));
  // Nobody counted where the trips went on to: the lights drive off and go out.
  if (out3) vBright *= 1. - smoothstep(.55, 1., uGone * (.62 + .5 * s4));
  vec3 tint = mix(hadA > 0. ? tintA : tintB, tintB, g);
  vColor = tint * (.8 + .35 * s2) * (.55 + 1.6 * pow(.5 + .5 * sin(uTime * (1.5 + s3 * 2.) + aSeed * 400.), 6.));
}`;

export const LIGHTS_FRAGMENT = /* glsl */ `
varying vec3 vColor; varying float vBright;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vColor * smoothstep(1., .25, d) * vBright, 1.);
}`;

// ── The last pass: film colour, and the cloud between the globe and the city ──

export const FINAL_VERTEX = /* glsl */ `precision highp float;
attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const FINAL_FRAGMENT = /* glsl */ `precision highp float;
uniform sampler2D tDiffuse; uniform float uVeil, uOver, uAspect, uNight;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;
${NOISE}
void main() {
  vec3 c = vec3(0.);
  if (uOver < .5) c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(texture2D(tDiffuse, vUv).rgb), 1.)).rgb;
  if (uVeil > 0.) {
    // Wisps that rush toward us; they close completely only in the middle.
    vec2 p = (vUv - .5) * vec2(uAspect, 1.) * (3.4 - 1.6 * uVeil);
    float n = .5 * noise(p * 1.6 + 7.) + .3 * noise(p * 3.7 + 2.) + .2 * noise(p * 8.3);
    float cloud = smoothstep(0., 1., clamp(uVeil * 1.9 - (1. - n) * .9, 0., 1.));
    vec3 tint = mix(vec3(.63, .60, .69), vec3(.13, .16, .26), uNight) * (.75 + .5 * n);
    if (uOver > .5) { gl_FragColor = vec4(tint * cloud, cloud); return; }
    c = mix(c, tint, cloud);
  }
  gl_FragColor = vec4(c, uOver > .5 ? 0. : 1.);
}`;
