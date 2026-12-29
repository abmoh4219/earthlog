// The city flight: one real district as a film set. `draw` shows one moment and remembers
// nothing about the film, so the player's clock can run, stop, jump or go back.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  FloatType,
  FogExp2,
  Frustum,
  HalfFloatType,
  HemisphereLight,
  InstancedMesh,
  type IUniform,
  type Material,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  RawShaderMaterial,
  RGFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { CityLayer, LightStep } from "../scene/schema.ts";
import { buildingTiles } from "./buildings.ts";
import { createFlight } from "./flight.ts";
import { drawNumber, LIGHT_COLOR, layoutColumns, placeOnStreets } from "./lights.ts";
import { drawMaps } from "./maps.ts";
import { type CityModel, clamp, groundAt, seeded } from "./model.ts";
import {
  BUILDING_FRAGMENT,
  BUILDING_VERTEX,
  COLUMNS,
  FINAL_FRAGMENT,
  FINAL_VERTEX,
  GROUND_FRAGMENT,
  LIGHTS_FRAGMENT,
  lightsVertex,
  NUMBER,
  PARTS,
  SKY_FRAGMENT,
  SKY_VERTEX,
  STREETS,
  WATER_FRAGMENT,
  WATER_VERTEX,
} from "./shaders.ts";
import { type Cover, MOVE, type Move, type Shot, SPREAD, sunsetDirection } from "./timeline.ts";

export interface City {
  /** Show one moment. `moving` is false while the film is paused or exported frame by frame. */
  draw: (shot: Shot, move: Move, cover: Cover, moving: boolean) => void;
  /** The words that belong to picture `step`, and where they stand on screen right now. */
  labels: (step: number) => CityLabel[];
  resize: () => void;
  /** Pixels per CSS pixel right now: it follows the computer's speed. */
  dpr: () => number;
  destroy: () => void;
}

export interface CityLabel {
  text: string;
  value?: number;
  color?: string;
  /** CSS pixels from the canvas' top left corner; the words stand on this point. */
  x: number;
  y: number;
  /** CSS pixels the words may take. */
  room: number;
}

export interface CityOptions {
  layer: CityLayer;
  model: CityModel;
  /** The pictures the counted lights form, in order. May be empty. */
  lights: readonly LightStep[];
  fontFamily: string;
}

/** What the mirror in the water leaves out: trees, and most of the lights. */
const NOT_MIRRORED = 1;
const ONLY_MIRRORED = 2;
const MIRROR_THIN = 4;
/** Columns may stand a little wider than the number, for their names. */
const ROW = 1.12;
/** Pixels per row of a digits texture; the shader reads it by the same number. */
const DIGITS_WIDE = 512;

/** Let the page breathe between two heavy steps, so the film on the globe doesn't stop. */
const breathe = () => new Promise((r) => setTimeout(r, 0));

/** three's material with parts of its shader replaced. */
function patch(
  material: Material,
  uniforms: Record<string, IUniform>,
  fragment: Record<string, string>,
  vertex: Record<string, string> = {},
) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    for (const [from, to] of Object.entries(vertex))
      shader.vertexShader = shader.vertexShader.replace(from, to);
    for (const [from, to] of Object.entries(fragment))
      shader.fragmentShader = shader.fragmentShader.replace(from, to);
  };
}

export async function createCity(canvas: HTMLCanvasElement, options: CityOptions): Promise<City> {
  const { layer, model } = options;
  const { S, G, h } = model;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  const phone = Math.min(window.innerWidth, window.innerHeight) < 600;
  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 3, 70_000);
  const fog = new FogExp2("#000", 0.00036);
  scene.fog = fog;
  const sunset = sunsetDirection(layer.lat, layer.date);
  const maps = drawMaps(model, Math.min(phone ? 2048 : 4096, renderer.capabilities.maxTextureSize));
  await breathe();

  const shared = {
    uTime: { value: 0 },
    uNight: { value: 1 },
    uDusk: { value: 0 },
    uWindows: { value: 1 },
    uFog: { value: fog.color },
    uSunset: { value: new Vector2(...sunset) },
    uWater: { value: maps.water },
  };

  // Ground.
  const land = new PlaneGeometry(S, S, G - 1, G - 1).rotateX(-Math.PI / 2);
  const landAt = land.getAttribute("position");
  h.forEach((y, i) => {
    landAt.setY(i, y);
  });
  land.computeVertexNormals();
  const landMaterial = new MeshLambertMaterial({
    map: maps.colour,
    emissiveMap: maps.glow,
    emissive: "#fff",
  });
  patch(landMaterial, shared, GROUND_FRAGMENT);
  scene.add(new Mesh(land, landMaterial));

  // Buildings.
  const wall = new MeshLambertMaterial({ side: DoubleSide });
  patch(wall, shared, BUILDING_FRAGMENT, BUILDING_VERTEX);
  for (const tile of buildingTiles(model)) scene.add(new Mesh(tile, wall));
  await breathe();

  // Trees, scattered where the map has parks and woods.
  {
    const random = seeded(7);
    const at: [number, number][] = [];
    const most = phone ? 9000 : 20_000;
    for (let i = 0; i < 90_000 && at.length < most; i++) {
      const x = (random() - 0.5) * S * 0.995;
      const z = (random() - 0.5) * S * 0.995;
      if (random() * 255 < maps.trees(x, z) && !maps.isWater(x, z)) at.push([x, z]);
    }
    const trees = new InstancedMesh(
      new OctahedronGeometry(1, 0),
      new MeshLambertMaterial(),
      at.length,
    );
    const m = new Matrix4();
    const turn = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const colour = new Color();
    at.forEach(([x, z], i) => {
      const s = 3 + random() * 4;
      turn.setFromAxisAngle(up, random() * 6);
      m.compose(
        new Vector3(x, groundAt(model, x, z) + s * 0.6, z),
        turn,
        new Vector3(s, s * 1.2, s),
      );
      trees.setMatrixAt(i, m);
      colour.setHSL(0.27 + random() * 0.06, 0.25, 0.1 + random() * 0.08);
      trees.setColorAt(i, colour);
    });
    trees.layers.set(NOT_MIRRORED);
    scene.add(trees);
  }

  const sky = new Mesh(
    new SphereGeometry(50_000, 32, 24),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: shared,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
    }),
  );
  sky.renderOrder = -2;
  scene.add(sky);

  // Water, with a mirror. three clones the uniforms, so the shared ones are put back by hand.
  const water = new Reflector(new PlaneGeometry(26_000, 26_000), {
    textureWidth: phone ? 512 : 768,
    textureHeight: phone ? 512 : 768,
    clipBias: 0.001,
    multisample: 0,
    shader: {
      name: "CityWater",
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
      },
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
    },
  });
  const waterMaterial = water.material;
  if (waterMaterial instanceof ShaderMaterial) Object.assign(waterMaterial.uniforms, shared);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 1;
  scene.add(water);
  // The mirror draws the city a second time: only when water is in view, and every second
  // frame while the film moves.
  const shore: Vector3[] = [];
  for (let z = -S / 2 + 40; z < S / 2; z += 80)
    for (let x = -S / 2 + 40; x < S / 2; x += 80)
      if (maps.isWater(x, z)) shore.push(new Vector3(x, 1, z));
  const frustum = new Frustum();
  const seen = new Matrix4();
  let frame = 0;
  let live = false;
  // The mirror's camera is a copy made on first use: make it now, before this camera is told to
  // see what the mirror leaves out.
  water.getReflectionCamera(camera).layers.enable(ONLY_MIRRORED);
  camera.layers.enable(NOT_MIRRORED);
  const mirror = water.onBeforeRender;
  water.onBeforeRender = (...args) => {
    if (live && frame % 2) return;
    seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(seen);
    if (shore.some((p) => frustum.containsPoint(p))) mirror.apply(water, args);
  };
  await breathe();

  // The counted lights. One set of points forms every picture; between two pictures each light
  // travels from its place in one to its place in the other.
  const flight = createFlight(model.path, layer.opening);
  const steps = options.lights;
  const count = Math.max(0, ...steps.map((s) => (s.show === "number" ? s.value : 0)));
  const blank = new DataTexture(new Float32Array(2), 1, 1, RGFormat, FloatType);
  const digits = new Map<number, { texture: DataTexture; pixels: number }>();
  for (const step of steps) {
    if (step.show !== "number" || digits.has(step.value)) continue;
    const g = drawNumber(step.value.toLocaleString("en-GB"), options.fontFamily);
    const pixels = g.pixels.length / 2;
    const data = new Float32Array(DIGITS_WIDE * Math.ceil(pixels / DIGITS_WIDE) * 2);
    for (let i = 0; i < pixels; i++) {
      data[i * 2] = ((g.pixels[i * 2] ?? 0) - g.width / 2) / g.width;
      data[i * 2 + 1] = (g.height / 2 - (g.pixels[i * 2 + 1] ?? 0)) / g.width;
    }
    const t = new DataTexture(
      data,
      DIGITS_WIDE,
      data.length / 2 / DIGITS_WIDE,
      RGFormat,
      FloatType,
    );
    t.needsUpdate = true;
    digits.set(step.value, { texture: t, pixels });
    await breathe();
  }
  const spots = {
    uTime: shared.uTime,
    uAt: { value: new Vector3() },
    uRight: { value: flight.right },
    uWide: { value: 600 },
    uMove: { value: 0 },
    uPixel: { value: 1 },
    uKind: { value: [0, 0] },
    uTotal: { value: [0, 0] },
    uInk: { value: [1, 1] },
    uSize: { value: [1.5, 1.5] },
    uBright: { value: [0.1, 0.1] },
    uDigitsA: { value: blank },
    uDigitsB: { value: blank },
    uBox: { value: Array.from({ length: PARTS * 2 }, () => new Vector4()) },
    uEnds: { value: Array.from({ length: 4 }, () => new Vector4()) },
    uTint: { value: Array.from({ length: PARTS * 2 }, () => new Color(LIGHT_COLOR)) },
  };
  if (count) {
    const { street, seed } = placeOnStreets(model, count);
    const add = (every: number, onLayer: number) => {
      const n = Math.floor(count / every);
      const at = every === 1 ? street : new Float32Array(n * 3);
      const seeds = every === 1 ? seed : new Float32Array(n);
      if (every > 1)
        for (let i = 0; i < n; i++) {
          at.set(street.subarray(i * every * 3, i * every * 3 + 3), i * 3);
          seeds[i] = seed[i * every] ?? 0;
        }
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(at, 3));
      g.setAttribute("aSeed", new BufferAttribute(seeds, 1));
      const points = new Points(
        g,
        new ShaderMaterial({
          uniforms: { ...spots, uStride: { value: every } },
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          vertexShader: lightsVertex(SPREAD, MOVE),
          fragmentShader: LIGHTS_FRAGMENT.replace("* vBright", `* vBright * ${every.toFixed(1)}`),
        }),
      );
      points.frustumCulled = false;
      points.layers.set(onLayer);
      scene.add(points);
    };
    add(1, NOT_MIRRORED);
    add(MIRROR_THIN, ONLY_MIRRORED);
  }
  await breathe();

  /** Tell the graphics card about picture `index`, as the one being left (0) or formed (1). */
  const describe = (side: 0 | 1, index: number, wide: number, perMetre: number) => {
    const step = steps[index];
    const part = (i: number, x: number, width: number, height: number, end: number) => {
      spots.uBox.value[side * PARTS + i]?.set(x, width, height, 0);
      spots.uEnds.value[side * 2 + (i >> 2)]?.setComponent(i % 4, end);
    };
    const tint = (i: number) => spots.uTint.value[side * PARTS + i];
    for (let i = 0; i < PARTS; i++) {
      part(i, 0, 0, 0, count + 1);
      tint(i)?.set(LIGHT_COLOR);
    }
    spots.uKind.value[side] =
      step?.show === "number" ? NUMBER : step?.show === "columns" ? COLUMNS : step ? STREETS : 0;
    if (!step) return;
    // Half a million lights on few pixels would burn white, and 565 would vanish: size and dim
    // each one by how crowded its picture is on this screen.
    let area = 0;
    let lit = count;
    if (step.show === "number") {
      const d = digits.get(step.value);
      lit = step.value;
      if (d) {
        spots[side ? "uDigitsB" : "uDigitsA"].value = d.texture;
        spots.uInk.value[side] = d.pixels;
        area = (d.pixels / 1800 ** 2) * wide ** 2;
      }
      let end = 0;
      step.parts?.forEach((p, i) => {
        end += p.value;
        part(i, 0, 0, 0, end);
        tint(i)?.set(p.color);
      });
    } else if (step.show === "columns") {
      for (const [i, c] of layoutColumns(step, count, wide * ROW, camera.aspect < 1).entries()) {
        part(i, c.x, c.width, c.height, c.end);
        tint(i)?.set(c.color);
        area += c.width * c.height;
      }
    }
    spots.uTotal.value[side] = lit;
    const px = spots.uPixel.value;
    const metresToPx = (px * 900) / layer.opening.distance;
    if (step.show === "streets") {
      spots.uSize.value[side] = 1.9;
      spots.uBright.value[side] = 0.13;
      return;
    }
    const covered = area * perMetre ** 2;
    const size = clamp(Math.sqrt((0.55 * covered) / lit) / metresToPx, 1.5, 7);
    spots.uSize.value[side] = size;
    const drawn = Math.max(1, size * metresToPx);
    spots.uBright.value[side] = clamp(
      ((step.show === "columns" ? 1.3 : 3) * covered) / (lit * drawn * drawn),
      0.01,
      1.2,
    );
  };

  const moon = new DirectionalLight("#8ea6e2", 0.5);
  moon.position.set(0.55, 0.62, -0.7);
  const west = new DirectionalLight("#ff9a62", 0);
  west.position.set(sunset[0], 0.16, sunset[1]);
  const around = new HemisphereLight("#33456f", "#1a1512", 0.5);
  for (const light of [moon, west, around]) {
    light.layers.enableAll();
    scene.add(light);
  }

  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.renderToScreen = false;
  const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.2, 0.4, 0.9);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  const final = {
    tDiffuse: { value: composer.readBuffer.texture },
    toneMappingExposure: { value: 1.08 },
    uVeil: { value: 0 },
    uOver: { value: 0 },
    uAspect: { value: 1 },
    uNight: shared.uNight,
  };
  const screen = new FullScreenQuad(
    new RawShaderMaterial({
      uniforms: final,
      vertexShader: FINAL_VERTEX,
      fragmentShader: FINAL_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    }),
  );

  // Fewer pixels before fewer frames: the picture's sharpness follows the computer's speed.
  let dpr = Math.min(window.devicePixelRatio, 1.25);
  let last = 0;
  let pace = 16;
  const resize = () => {
    const w = canvas.clientWidth || 1;
    const hh = canvas.clientHeight || 1;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, hh, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, hh);
    camera.aspect = w / hh;
    final.uAspect.value = w / hh;
    spots.uPixel.value = (dpr * hh) / 900;
  };
  resize();
  // Going back up is tried again only in a new picture, or it would swing up and down forever.
  let ceiling = 2;
  let pictured = -1;
  const govern = (picture: number) => {
    const now = performance.now();
    const dt = now - last;
    last = now;
    if (picture !== pictured) ceiling = 2;
    pictured = picture;
    if (!live || dt > 400) return;
    pace = pace * 0.93 + dt * 0.07;
    if (frame % 25 || frame < 25) return;
    const most = Math.min(window.devicePixelRatio, phone ? 1.25 : 1.5, ceiling);
    let next = dpr;
    if (pace > 21) {
      ceiling = dpr * 0.95;
      next = Math.max(phone ? 0.75 : 0.6, dpr * 0.88);
    } else if (pace < 17.4) next = Math.max(dpr, Math.min(most, dpr * 1.1));
    if (Math.abs(next - dpr) < 0.02) return;
    dpr = next;
    resize();
  };

  const DUSK = { fog: new Color("#66525d"), sky: new Color("#7d86b8") };
  const NIGHT = { fog: new Color("#0a0f1e"), sky: new Color("#33456f") };

  return {
    draw(shot, move, cover, moving) {
      frame++;
      live = moving;
      govern(move.to);
      const dusk = 1 - shot.night;
      shared.uTime.value = shot.time;
      shared.uDusk.value = dusk;
      shared.uNight.value = 0.55 + 0.45 * shot.night;
      // The windows go down while columns stand in front of them, so the words can be read.
      const hushed = (i: number) => (steps[i]?.show === "columns" ? 1 : 0);
      const hush = hushed(move.from) * (1 - move.u) + hushed(move.to) * move.u;
      shared.uWindows.value = shot.windows * (1 - 0.7 * hush);
      fog.color.lerpColors(NIGHT.fog, DUSK.fog, dusk);
      west.intensity = 0.9 * dusk;
      around.intensity = 0.42 + 0.85 * dusk;
      around.color.lerpColors(NIGHT.sky, DUSK.sky, dusk);
      final.uVeil.value = cover.veil;
      final.uOver.value = cover.globe ? 1 : 0;

      if (!cover.globe) {
        flight.pose(camera, shot);
        const { at, width } = flight.number(camera);
        spots.uAt.value.copy(at);
        spots.uWide.value = width;
        spots.uMove.value = move.u;
        const tan = Math.tan((camera.fov * Math.PI) / 360);
        const perMetre = canvas.height / 2 / tan / layer.opening.distance;
        describe(0, move.from, width, perMetre);
        describe(1, move.to, width, perMetre);
        composer.render();
        final.tDiffuse.value = composer.readBuffer.texture;
      }
      renderer.setRenderTarget(null);
      screen.render(renderer);
    },
    labels(index) {
      const step = steps[index];
      if (!step || step.show === "streets") return [];
      const { at, width } = flight.number(camera);
      const w = canvas.clientWidth;
      const hh = canvas.clientHeight;
      const point = new Vector3();
      const show = (across: number, y: number) => {
        point.copy(at).addScaledVector(flight.right, across).setY(y).project(camera);
        return { x: ((point.x + 1) / 2) * w, y: ((1 - point.y) / 2) * hh };
      };
      if (step.show === "number")
        return step.label
          ? [{ text: step.label, ...show(0, at.y + width * 0.115), room: w * 0.8 }]
          : [];
      const list = layoutColumns(step, count, width * ROW, camera.aspect < 1);
      const room = ((show(width / 2, 0).x - show(-width / 2, 0).x) * ROW) / list.length - 4;
      return list.map((c) => ({
        text: c.label,
        value: c.value,
        color: c.color,
        ...show(c.x, c.height + 8),
        room,
      }));
    },
    resize,
    dpr: () => dpr,
    destroy() {
      scene.traverse((o) => {
        if (!(o instanceof Mesh || o instanceof Points)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) m.dispose();
        if (o instanceof InstancedMesh) o.dispose();
      });
      for (const t of [maps.colour, maps.glow, maps.water, blank]) t.dispose();
      for (const d of digits.values()) d.texture.dispose();
      water.dispose();
      bloom.dispose();
      composer.dispose();
      target.dispose();
      screen.material.dispose();
      screen.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
