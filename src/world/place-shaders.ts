// The GLSL of a place: a sky, and additions to three.js' standard material for ground and walls.
import {
  type MeshStandardMaterial,
  ShaderChunk,
  type WebGLProgramParametersWithUniforms,
} from "three";

type Shader = WebGLProgramParametersWithUniforms;

const NOISE = /* glsl */ `
float hash2(vec2 p) {
  p = fract(p * vec2(.1031, .1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 7.13);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x),
             mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}`;

/** Puts code right after a chunk of three.js, and says so if a new version has dropped it. */
function after(source: string, chunk: string, code: string): string {
  const line = `#include <${chunk}>`;
  if (!(chunk in ShaderChunk) || !source.includes(line))
    throw new Error(`three.js has no ${chunk} here any more`);
  return source.replace(line, `${line}\n${code}`);
}

function before(source: string, chunk: string, code: string): string {
  return after(source, chunk, "").replace(`#include <${chunk}>`, `${code}\n#include <${chunk}>`);
}

/**
 * Haze belongs to the picture, so it is mixed in before tone mapping and in a colour of our own:
 * three.js mixes its fog in after it, with a colour that is already graded.
 */
function addHaze(shader: Shader) {
  shader.fragmentShader = before(
    after(shader.fragmentShader, "common", "uniform vec3 haze;"),
    "tonemapping_fragment",
    "gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, smoothstep(fogNear, fogFar, vFogDepth));",
  ).replace("#include <fog_fragment>", "");
}

/** Adds to a standard material. `name` keeps three.js from sharing one program between two. */
export function extend(
  material: MeshStandardMaterial,
  name: string,
  uniforms: Shader["uniforms"],
  edit: (shader: Shader) => void = () => {},
) {
  material.customProgramCacheKey = () => name;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    addHaze(shader);
    edit(shader);
  };
}

export const SKY_VERTEX = /* glsl */ `
varying vec3 direction;
void main() {
  direction = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  // At the very back, whatever the size of the sphere.
  gl_Position.z = gl_Position.w * .99999;
}`;

export const SKY_FRAGMENT = /* glsl */ `
varying vec3 direction;
uniform float night, time, grey;
uniform vec3 top, edge, glow, sun, haze;
${NOISE}
void main() {
  vec3 v = normalize(direction);
  float y = max(v.y, 0.);
  vec3 c = mix(edge, top, pow(smoothstep(0., .45, y), .6));

  // Glow along the horizon on the sun's side, and close around the sun itself.
  float side = max(dot(normalize(v.xz + 1e-4), normalize(sun.xz + 1e-4)), 0.);
  float close = pow(max(dot(v, sun), 0.), 60.) * step(0., sun.y);
  c += glow * (side * side * exp(-y * 7.) * .75 + close * .6);

  vec2 p = v.xz / (y + .14) * 1.1 + time * .003;
  float cloud = noise2(p) * .5 + noise2(p * 2.1 + 4.) * .27 + noise2(p * 4.4) * .15 + noise2(p * 9.) * .08;
  cloud = smoothstep(.46, .8, cloud) * smoothstep(.015, .14, y);
  c = mix(c, mix(edge * 1.12 + glow * .35, top, .12), cloud * mix(.7, .35, night));

  vec2 star = floor(v.xz / (y + .3) * 260.);
  c += step(.9975, hash2(star)) * night * smoothstep(.08, .3, y) * (1. - cloud) * .5;

  c = mix(c, vec3(dot(c, vec3(.33))), grey);
  // The far edge of the city and the sky meet in the same haze.
  c = mix(haze, c, smoothstep(0., .085, v.y));
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** mask: red street lamps, green runway and taxiway lights, blue water. */
export function editGround(shader: Shader) {
  shader.vertexShader = after(
    after(shader.vertexShader, "common", "varying vec3 place;"),
    "begin_vertex",
    "place = position;",
  );
  let code = after(
    shader.fragmentShader,
    "common",
    `uniform float night, time;
uniform sampler2D mask;
varying vec3 place;
float water;
vec3 lit;
${NOISE}
float waves(vec2 q) {
  return noise2(q * .09 + time * vec2(.15, .05)) * 1.9 + noise2(q * .31 - time * vec2(.08, .25)) * .8;
}`,
  );
  code = after(
    code,
    "map_fragment",
    /* glsl */ `
vec3 marks = texture2D(mask, vMapUv).rgb;
water = smoothstep(.35, .65, marks.b);
float worn = .84 + .3 * noise2(place.xz * .12) * (.7 + .6 * noise2(place.xz * .9));
diffuseColor.rgb *= mix(worn, 1., water);
// Taxiway lights are blue, runway lights white.
vec3 field = mix(vec3(.12, .32, 1.), vec3(1., .95, .85), step(.3, marks.r)) * 2.6;
lit = night * (1. - water) * mix(vec3(1., .64, .30) * marks.r * .9, field, smoothstep(.12, .6, marks.g));`,
  );
  code = code.replace(
    "#include <roughnessmap_fragment>",
    "float roughnessFactor = mix(roughness, .13, water);",
  );
  code = after(
    code,
    "normal_fragment_maps",
    /* glsl */ `
if (water > .01) {
  // Calmer with distance, or far water glitters.
  float f = .3 / (1. + length(vViewPosition) * .004);
  float here = waves(place.xz);
  vec3 wave = normalize(vec3((here - waves(place.xz + vec2(.4, 0.))) * f, 1.,
                             (here - waves(place.xz + vec2(0., .4))) * f));
  normal = normalize(mix(normal, normalize((viewMatrix * vec4(wave, 0.)).xyz), water));
}`,
  );
  shader.fragmentShader = after(code, "emissivemap_fragment", "totalEmissiveRadiance += lit;");
}

/** face: metres along the wall, metres above the ground, the building's height, its own number. */
export function editBuildings(shader: Shader) {
  shader.vertexShader = after(
    after(
      shader.vertexShader,
      "common",
      "attribute vec4 face;\nvarying vec4 vFace;\nvarying vec3 place;\nvarying float up;",
    ),
    "begin_vertex",
    "vFace = face;\nplace = position;\nup = normal.y;",
  );
  let code = after(
    shader.fragmentShader,
    "common",
    `uniform float night;
uniform vec3 tints[4], roofs[3];
varying vec4 vFace;
varying vec3 place;
varying float up;
float glassy;
vec3 lit;
${NOISE}`,
  );
  code = after(
    code,
    "map_fragment",
    /* glsl */ `
float seed = vFace.w;
float roof = step(.5, up);
float tall = smoothstep(55., 120., vFace.z);
vec3 tint = seed < .3 ? tints[0] : seed < .58 ? tints[1] : seed < .82 ? tints[2] : tints[3];
// Many high towers are glass.
vec3 glass = mix(vec3(.16, .21, .26), vec3(.30, .33, .35), fract(seed * 7.));
tint = mix(tint, glass, tall * step(.35, fract(seed * 13.))) * (.86 + .28 * fract(seed * 31.));

// Windows: one every few metres, a floor every 3.3 metres. Too small to see, they turn into
// their average, or far walls flicker.
float u = vFace.x / mix(2.6, 3.8, fract(seed * 17.)), v = vFace.y / 3.3;
vec2 size = fwidth(vec2(u, v));
float near = 1. - smoothstep(.35, .95, max(size.x, size.y));
float window = smoothstep(.2, .26, fract(u)) * (1. - smoothstep(.74, .8, fract(u)))
             * smoothstep(.25, .31, fract(v)) * (1. - smoothstep(.78, .84, fract(v))) * step(.4, v);
vec3 wall = mix(tint, vec3(.045, .055, .07), mix(.33, window * .86, near));
wall *= .9 + .2 * noise2(place.xz * .2 + place.y * .13);
wall *= mix(.55, 1., smoothstep(0., 14., vFace.y));
vec3 cover = seed < .45 ? roofs[0] : seed < .8 ? roofs[1] : roofs[2];
diffuseColor.rgb = mix(wall, cover * (.82 + .3 * noise2(place.xz * .35)), roof);
glassy = (1. - roof) * mix(.3 * window, .75, tall);

float on = step(1. - mix(.3, .44, tall), hash2(vec2(floor(u) + seed * 919., floor(v) + seed * 77.)));
vec3 lamp = mix(vec3(1., .62, .28), vec3(1., .86, .66), hash2(vec2(floor(v), seed * 51.)));
lit = lamp * mix(.15, window * on * 1.35, near);
// Street light on the lowest floors.
lit += vec3(1., .55, .22) * .12 * (1. - smoothstep(0., 9., vFace.y));
lit *= (1. - roof) * night;`,
  );
  code = code.replace(
    "#include <roughnessmap_fragment>",
    "float roughnessFactor = mix(roughness, .22, glassy);",
  );
  shader.fragmentShader = after(code, "emissivemap_fragment", "totalEmissiveRadiance += lit;");
}
