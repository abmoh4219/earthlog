// The globe that unrolls into a map. `bend` is the same sheet of paper everywhere: uK 1 is the
// globe, 0 the flat map (Equal Earth, so sizes stay honest). geometry.ts has it in TypeScript.
const BEND = /* glsl */ `
uniform float uK, uM, uL0;
vec3 bend(vec2 ll, float h) {
  float ph = ll.y, la = mod(ll.x - uL0 + 3.14159265, 6.2831853) - 3.14159265;
  float th = asin(.8660254 * sin(ph)), t2 = th * th, t6 = t2 * t2 * t2;
  float ew = cos(th) / (.8660254 * (1.340264 - .243318 * t2 + t6 * (.006251 + .034164 * t2)));
  float ey = th * (1.340264 - .081106 * t2 + t6 * (.000893 + .003796 * t2));
  float w = mix(cos(ph), ew * .92, uM), y = mix(sin(ph), ey * .92, uM);
  float k = max(uK, .0005);
  vec3 p = vec3(w * sin(la * k) / k, y, w * (cos(la * k) - 1.) / k + w * uK);
  vec3 n = normalize(mix(vec3(0., 0., 1.), vec3(cos(ph) * sin(la * k), sin(ph), cos(ph) * cos(la * k)), uK));
  return p + n * h;
}`;

/** Land: a point per piece of ground. A country lights up from its middle outward. */
export const LAND = {
  vertexShader: /* glsl */ `${BEND}
attribute vec2 ll; attribute vec3 rgb; attribute float id, dl;
uniform sampler2D tS, tG; uniform float uT, uG, uPx, uWake;
varying vec3 vC; varying float vA;
void main() {
  vec2 q = vec2((id + .5) / 256., .5);
  float t0 = texture2D(tS, q).a, age = uT - t0 - dl * 2.6;
  float on = smoothstep(0., .45, age), pop = on * exp(-max(age, 0.) * 1.7), h = on * .012 + pop * .055;
  vec4 mv = modelViewMatrix * vec4(bend(ll, h * (1. - .6 * uM)), 1.);
  gl_Position = projectionMatrix * mv;
  vec3 n = normalize(mix(vec3(0., 0., 1.), vec3(cos(ll.y) * sin(ll.x - uL0), sin(ll.y), cos(ll.y) * cos(ll.x - uL0)), uK));
  float f = dot(normalize((modelViewMatrix * vec4(n, 0.)).xyz), normalize(-mv.xyz));
  vec3 flag = pow(rgb, vec3(1.9));
  float lum = dot(flag, vec3(.3, .59, .11));
  flag = mix(vec3(lum), flag, 1.25) * mix(1.15, .42, smoothstep(.35, .95, lum)) + vec3(.02);
  vec3 grp = pow(texture2D(tG, q).rgb, vec3(1.8)) * 1.05;
  vec3 idle = vec3(.040, .052, .078) * (.8 + .5 * fract(ll.x * 913.7 + ll.y * 517.3));
  float spoke = step(t0, 900.);
  vec3 lit = mix(flag, mix(grp, flag, step(uG, .001)), uG * step(.5, spoke));
  vC = mix(idle, lit * (1. + 1.1 * pop), on) * uWake;
  vA = smoothstep(.02, .22, f);
  gl_PointSize = uPx * (2.35 + on * .75 + pop * 1.5) * 2.9 / -mv.z;
}`,
  fragmentShader: /* glsl */ `
varying vec3 vC; varying float vA;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  if (vA < .02 || d > 1.) discard;
  gl_FragColor = vec4(vC * smoothstep(1.05, .55, d), vA);
}`,
};

/** The dark body of the Earth, so that the far side stays hidden. */
export const BODY = {
  vertexShader: /* glsl */ `${BEND}
attribute vec2 ll; varying vec3 vN, vV; varying vec2 vL;
void main() {
  vec4 mv = modelViewMatrix * vec4(bend(vec2(ll.x + uL0, ll.y), -.012), 1.);
  vec3 n = mix(vec3(0., 0., 1.), vec3(cos(ll.y) * sin(ll.x), sin(ll.y), cos(ll.y) * cos(ll.x)), uK);
  vN = (modelViewMatrix * vec4(n, 0.)).xyz; vV = -mv.xyz; vL = ll;
  gl_Position = projectionMatrix * mv;
}`,
  fragmentShader: /* glsl */ `
uniform float uK, uWake; varying vec3 vN, vV; varying vec2 vL;
void main() {
  float f = 1. - max(dot(normalize(vN), normalize(vV)), 0.);
  vec3 c = vec3(.0045, .0075, .015) + vec3(.05, .13, .30) * pow(f, 4.) * uK;
  vec2 g = abs(fract(vL * 57.29578 / 30. + .5) - .5) / fwidth(vL * 57.29578 / 30.);
  c += vec3(.010, .016, .028) * (1. - min(min(g.x, g.y), 1.));
  gl_FragColor = vec4(c * uWake, 1.);
}`,
};

/** A voice: rings leaving the country that speaks, drawn along the ground. */
export const RINGS = {
  vertexShader: /* glsl */ `${BEND}
attribute vec2 b; uniform float uT; varying float vA;
void main() {
  float a = (uT - b.x) / 1.9;
  float r = .02 + .30 * b.y * (1. - pow(1. - clamp(a, 0., 1.), 2.));
  float s = asin(clamp(sin(position.y) * cos(r) + cos(position.y) * sin(r) * cos(position.z), -1., 1.));
  float l = position.x + atan(sin(position.z) * sin(r) * cos(position.y), cos(r) - sin(position.y) * sin(s));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(bend(vec2(l, s), .02), 1.);
  vA = step(0., a) * step(a, 1.) * pow(1. - clamp(a, 0., 1.), 1.6) * .55 * b.y;
}`,
  fragmentShader: /* glsl */ `
varying float vA;
void main() {
  if (vA < .004) discard;
  gl_FragColor = vec4(vec3(1., .95, .86) * vA, 1.);
}`,
};
