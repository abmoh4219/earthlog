// The evening at the ground. uG is the light that the wall of runs throws on everything.
const HASH = /* glsl */ `
float h1(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`;

const HAZE = /* glsl */ `
vec3 haze(vec3 c, vec3 w) {
  return mix(c, vec3(.050, .040, .062), 1. - exp(-pow(length(cameraPosition - w) * .0012, 2.)));
}`;

const LOW_SUN = "normalize(vec3(-.86, .25, -.5))";

export const SKY = {
  vertexShader: /* glsl */ `
varying vec3 d;
void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */ `${HASH}
varying vec3 d;
void main() {
  vec3 n = normalize(d);
  float y = max(n.y, 0.);
  vec3 c = mix(vec3(.075, .062, .105), vec3(.006, .012, .040), smoothstep(0., .42, y));
  float s = max(dot(normalize(n.xz + 1e-5), normalize(vec2(-.86, -.5))), 0.);
  c += vec3(.95, .34, .10) * pow(s, 2.5) * exp(-y * 8.) * .42;
  vec2 g = n.xz / (y + .25) * 150.;
  c += step(.9975, h1(floor(g))) * smoothstep(.5, 0., length(fract(g) - .5)) * smoothstep(.12, .45, y) * .5;
  gl_FragColor = vec4(c, 1.);
}`,
};

export const GROUND = {
  vertexShader: /* glsl */ `
varying vec2 u; varying vec3 w;
void main() { u = uv; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */ `${HASH}${HAZE}
uniform sampler2D tM, tL; uniform vec3 uG;
varying vec2 u; varying vec3 w;
void main() {
  vec3 c = texture2D(tM, u).rgb;
  float d = length(w.xz);
  vec3 V = normalize(cameraPosition - w), H = normalize(V + normalize(vec3(0., 45., 0.) - w));
  float grass = step(.02, c.g - c.r);
  float sheen = pow(max(H.y, 0.), 26.) * exp(-d * d / 16000.) * grass;
  vec3 l = vec3(.13, .15, .23) + uG * 14000. / (d * d + 7000.) + vec3(1., .97, .9) * .62 * exp(-d * d / 12000.);
  c *= .86 + .28 * h1(floor(w.xz * 3.));
  c += uG * sheen * .22;
  gl_FragColor = vec4(haze(c * l + texture2D(tL, u).rgb * .85, w), 1.);
}`,
};

export const HOUSES = {
  vertexShader: /* glsl */ `
attribute float k; varying float vK; varying vec3 n, w;
void main() { vK = k; n = normal; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */ `${HASH}${HAZE}
uniform vec3 uG; varying float vK; varying vec3 n, w;
void main() {
  vec3 L = vec3(0., 45., 0.) - w, N = normalize(n);
  float d = length(L);
  vec3 light = vec3(.17, .19, .30) * (.55 + .45 * abs(n.y)) + vec3(.55, .24, .12) * max(dot(N, ${LOW_SUN}), 0.) * .5
    + uG * abs(dot(N, L / d)) * 18000. / (d * d + 9000.);
  vec3 c = vec3(.34, .31, .28) * vK * light;
  // Lit windows are drawn, not mapped.
  float al = abs(n.x) > abs(n.z) ? w.z : w.x;
  vec2 cell = vec2(al / 3.4, w.y / 3.3), id = floor(cell), ff = fract(cell), fw = fwidth(cell);
  float win = smoothstep(.16 - fw.x, .22 + fw.x, ff.x) * (1. - smoothstep(.78 - fw.x, .84 + fw.x, ff.x))
    * smoothstep(.25 - fw.y, .32 + fw.y, ff.y) * (1. - smoothstep(.72 - fw.y, .8 + fw.y, ff.y));
  float lit = step(.62, h1(id + floor(vK * 900.)));
  c += mix(vec3(1., .62, .30), vec3(1., .82, .58), h1(id * 1.7)) * win * lit * (1. - step(.5, abs(n.y))) * .75
    * (1. - smoothstep(.5, 1.6, max(fw.x, fw.y)));
  gl_FragColor = vec4(haze(c, w), 1.);
}`,
};

export const TREES = {
  vertexShader: /* glsl */ `
varying vec3 n, w; varying float k;
void main() {
  vec4 q = instanceMatrix * vec4(position * (1. + .18 * sin(position.x * 9. + position.z * 7.)), 1.);
  n = normalize(normal); w = q.xyz; k = fract(q.x * .37 + q.z * .71);
  gl_Position = projectionMatrix * modelViewMatrix * q;
}`,
  fragmentShader: /* glsl */ `${HAZE}
uniform vec3 uG; varying vec3 n, w; varying float k;
void main() {
  vec3 L = vec3(0., 45., 0.) - w;
  float d = length(L);
  vec3 c = mix(vec3(.055, .10, .05), vec3(.10, .13, .055), k)
    * (vec3(.30, .34, .52) * (.5 + .5 * n.y) + vec3(.9, .38, .16) * max(dot(n, ${LOW_SUN}), 0.) * .7
    + uG * max(dot(n, L / d), 0.) * 26000. / (d * d + 9000.));
  gl_FragColor = vec4(haze(c, w), 1.);
}`,
};

/**
 * One light per run. t: when it is scored, when its wall falls. k.x: 0 an empty place, 1 a run,
 * more a bigger ball. k.y: until then it is gold (the runs of one man).
 */
export const RUNS = {
  vertexShader: /* glsl */ `
attribute vec3 c; attribute vec2 t, k; attribute float s;
uniform float uT, uPx; varying vec3 vC; varying float vK, vS;
void main() {
  float big = max(1., k.x), kx = min(1., k.x), a = (uT - t.x) / 1.05;
  float on = clamp(a + 1., 0., 1.), f = 1. - pow(1. - on, 2.4);
  vec3 from = vec3((s - .5) * 3., 1., (fract(s * 31.) - .5) * 18.);
  vec3 p = mix(from, position, kx > .5 ? f : 1.);
  p.y += kx * sin(f * 3.14159) * (16. + s * 16.);
  float gone = smoothstep(t.y - .7, t.y, uT);
  p.y -= gone * gone * 26. * (.4 + s);
  p.x += gone * (s - .5) * 16.;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float land = exp(-max(uT - t.x, 0.) * 2.6) * kx * step(0., a);
  vS = 1. - kx;
  float born = kx > .5 ? step(.001, on) : smoothstep(t.x - .2, t.x + .3, uT);
  vK = born * (1. - gone);
  vec3 cc = mix(c, vec3(1., .55, .12), k.y > 0. ? 1. - smoothstep(k.y + s * 1.2, k.y + s * 1.2 + .6, uT) : 0.);
  float lum = dot(cc, vec3(.3, .59, .11));
  vC = cc * (mix(1.7, .72, smoothstep(.3, .9, lum)) + land * 1.5 + .12 * sin(uT * 2. + s * 40.));
  gl_PointSize = uPx * mix(2.45, 3.3, kx) * big * (1. + land * .5) * 900. / -mv.z;
}`,
  fragmentShader: /* glsl */ `
varying vec3 vC; varying float vK, vS;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  if (vK < .004 || d > 1.) discard;
  if (vS > .5) {
    float r = smoothstep(.62, .72, d) * (1. - smoothstep(.88, 1., d));
    gl_FragColor = vec4(mix(vC * .35, vec3(.30, .34, .42), .75), r * vK * .9);
  } else {
    vec2 q = gl_PointCoord * 2. - 1.;
    vec3 n = vec3(q.x, -q.y, sqrt(max(0., 1. - dot(q, q))));
    float l = .42 + .75 * max(dot(n, normalize(vec3(-.45, .65, .6))), 0.)
      + .5 * pow(max(dot(n, normalize(vec3(-.3, .5, .8))), 0.), 30.);
    gl_FragColor = vec4(vC * l, vK * smoothstep(1., .86, d));
  }
}`,
};
