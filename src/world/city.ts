// The city flight: one real district as a film set. `draw` shows one moment and remembers
// nothing about the film, so the player's clock can run, stop, jump or go back.
import {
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
  HemisphereLight,
  InstancedMesh,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  type IUniform,
  type Material,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Points,
  Quaternion,
  RGFormat,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import type { CityLayer, LightStep } from "../scene/schema.ts";
import { buildingTiles } from "./buildings.ts";
import { createDirection, frameFor, ROW } from "./direction.ts";
import { drawNumber, LIGHT_COLOR, layoutColumns, placeOnStreets } from "./lights.ts";
import { drawMaps } from "./maps.ts";
import { type CityModel, clamp, groundAt, seeded } from "./model.ts";
import {
  BUILDING_FRAGMENT,
  BUILDING_VERTEX,
  COLUMNS,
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
import { breathe, createStage, type World } from "./stage.ts";
import { MOVE, moveAt, type Plan, SPREAD, shotAt, sunsetDirection } from "./timeline.ts";

export interface CityOptions {
  layer: CityLayer;
  model: CityModel;
  /** The pictures the counted lights form, in order, with their times in the layer. May be empty. */
  lights: readonly (LightStep & { at: number })[];
  plan: Plan;
  /** Reduced motion: one still view. */
  still: boolean;
  fontFamily: string;
}

/** What the mirror in the water leaves out: trees, and most of the lights. */
const NOT_MIRRORED = 1;
const ONLY_MIRRORED = 2;
const MIRROR_THIN = 4;
/** Pixels per row of a digits texture; the shader reads it by the same number. */
const DIGITS_WIDE = 512;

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

export async function createCity(canvas: HTMLCanvasElement, options: CityOptions): Promise<World> {
  const { layer, model } = options;
  const { S, G, h } = model;
  const stage = createStage({
    canvas,
    exposure: 1.08,
    samples: 4,
    bloom: { strength: 0.2, radius: 0.4, threshold: 0.9 },
    onSize: (aspect, px) => sized(aspect, px),
  });
  const { renderer, scene, camera, phone } = stage;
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
  const { lights: steps, plan, still } = options;
  const directed = () =>
    createDirection(model.path, layer.opening, steps, plan, frameFor(camera.aspect), still);
  let direction = directed();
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
    uRight: { value: direction.right },
    uWide: { value: 600 },
    uLift: { value: [0, 0] },
    uFlow: { value: 0 },
    uGone: { value: 0 },
    uMove: { value: 0 },
    uPixel: { value: 1 },
    uKind: { value: [0, 0] },
    uTotal: { value: [0, 0] },
    uInk: { value: [1, 1] },
    uSize: { value: [1.5, 1.5] },
    uBright: { value: [0.1, 0.1] },
    uMost: { value: [12, 12] },
    uDigitsA: { value: blank },
    uDigitsB: { value: blank },
    uBox: { value: Array.from({ length: PARTS * 2 }, () => new Vector4()) },
    uEnds: { value: Array.from({ length: 4 }, () => new Vector4()) },
    uTint: { value: Array.from({ length: PARTS * 2 }, () => new Color(LIGHT_COLOR)) },
  };
  const clouds: { points: Points; every: number; streets: boolean }[] = [];
  if (count) {
    const { street, drive, seed } = placeOnStreets(model, count);
    const add = (every: number, onLayer: number) => {
      /** Every nth light of an array that has `size` numbers for each. */
      const pick = <T extends Float32Array | Int16Array>(all: T, size: number): T => {
        if (every === 1) return all;
        const n = Math.floor(count / every);
        const out = all.slice(0, n * size) as T;
        for (let i = 0; i < n; i++)
          out.set(all.subarray(i * every * size, (i * every + 1) * size), i * size);
        return out;
      };
      const seeds = new BufferAttribute(pick(seed, 1), 1);
      const plain = new BufferGeometry();
      plain.setAttribute("aSeed", seeds);
      const onStreets = new BufferGeometry();
      onStreets.setAttribute("aSeed", seeds);
      onStreets.setAttribute("position", new BufferAttribute(pick(street, 3), 3));
      const way = new InterleavedBuffer(pick(drive, 8), 8);
      onStreets.setAttribute("aBend", new InterleavedBufferAttribute(way, 3, 0));
      onStreets.setAttribute("aFar", new InterleavedBufferAttribute(way, 3, 4));
      for (const g of [plain, onStreets]) {
        const points = new Points(
          g,
          new ShaderMaterial({
            uniforms: { ...spots, uStride: { value: every } },
            defines: g === onStreets ? { ON_STREETS: "" } : {},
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
        clouds.push({ points, every, streets: g === onStreets });
      }
    };
    add(1, NOT_MIRRORED);
    add(MIRROR_THIN, ONLY_MIRRORED);
  }
  await breathe();

  const columnsOf = (step: Extract<LightStep, { show: "columns" }>, index: number) => {
    const { width, tallest } = direction.stage;
    return layoutColumns(step, count, width * ROW, camera.aspect < 1, tallest(index));
  };

  const eye = new Vector3();
  /** Tell the graphics card about picture `index`, as the one being left (0) or formed (1). */
  const describe = (side: 0 | 1, index: number, perMetre: number) => {
    const wide = direction.stage.width;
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
    spots.uTotal.value[side] = 0;
    if (!step) return;
    spots.uLift.value[side] = direction.stage.lift(index);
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
      for (const [i, c] of columnsOf(step, index).entries()) {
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
      spots.uMost.value[side] = 7;
      spots.uBright.value[side] = 0.13;
      return;
    }
    // Seen from the side, the same lights stand on fewer pixels.
    eye.copy(camera.position).sub(direction.middle).setY(0).normalize();
    const facing = Math.max(0.4, Math.abs(eye.x * direction.right.z - eye.z * direction.right.x));
    const covered = area * facing * perMetre ** 2;
    const size = clamp(Math.sqrt((0.55 * covered) / lit) / metresToPx, 1.5, 7);
    spots.uSize.value[side] = size;
    spots.uMost.value[side] = lit > 100_000 ? 2.2 : 12;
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

  // Another shape of screen gets shots of its own.
  let shape = 0;
  const sized = (aspect: number, px: number) => {
    spots.uPixel.value = px;
    if (Math.abs(aspect - shape) < 1e-4) return;
    shape = aspect;
    camera.fov = frameFor(aspect).fov;
    camera.updateProjectionMatrix();
    direction = directed();
  };
  stage.resize();

  const DUSK = { fog: new Color("#66525d"), sky: new Color("#7d86b8") };
  const NIGHT = { fog: new Color("#0a0f1e"), sky: new Color("#33456f") };

  return {
    draw(seconds, cover, moving, hand) {
      const shot = shotAt(seconds, plan, still);
      const move = moveAt(seconds, steps, plan, still);
      frame++;
      live = moving;
      stage.govern(move.to, moving);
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

      if (!cover.globe) {
        stage.aim(direction.pose(seconds), hand);
        spots.uAt.value.copy(direction.middle);
        spots.uWide.value = direction.stage.width;
        spots.uMove.value = move.u;
        spots.uFlow.value = shot.flow;
        spots.uGone.value = shot.gone;
        const tan = Math.tan((camera.fov * Math.PI) / 360);
        const perMetre = canvas.height / 2 / tan / layer.opening.distance;
        describe(0, move.from, perMetre);
        describe(1, move.to, perMetre);
        const lit = Math.max(...spots.uTotal.value);
        for (const { points, every, streets } of clouds) {
          points.visible = streets === (steps[move.to]?.show === "streets");
          points.geometry.setDrawRange(0, Math.ceil(lit / every));
        }
      }
      stage.render(cover, shared.uNight.value);
    },
    words(seconds) {
      const { to: index, u } = moveAt(seconds, steps, plan, still);
      const step = steps[index];
      const words = {
        key: `${index}|${shape < 1}`,
        step: index,
        opacity: clamp(u * 4 - 1.4, 0, 1),
      };
      if (!step || step.show === "streets") return { ...words, labels: [] };
      const { width, lift } = direction.stage;
      const at = new Vector3();
      const show = (across: number, y: number) =>
        stage.see(at.copy(direction.middle).addScaledVector(direction.right, across).setY(y));
      if (step.show === "number") {
        const room = canvas.clientWidth * 0.8;
        const top = show(0, lift(index) + width * 0.115);
        return {
          ...words,
          labels: step.label ? [{ text: step.label, big: true, ...top, room }] : [],
        };
      }
      const labels = columnsOf(step, index).map((c) => {
        const top = show(c.x, c.height + 6);
        const beside = show(c.x + (width * ROW) / step.columns.length, c.height + 6);
        const room = clamp(Math.abs(beside.x - top.x) - 6, 64, 240);
        return {
          text: c.label,
          sub: c.value.toLocaleString("en-GB"),
          color: c.color,
          ...top,
          room,
        };
      });
      return { ...words, labels };
    },
    resize: stage.resize,
    dpr: stage.dpr,
    lost: stage.lost,
    destroy() {
      for (const t of [maps.colour, maps.glow, maps.water, blank]) t.dispose();
      for (const d of digits.values()) d.texture.dispose();
      water.dispose();
      stage.destroy();
    },
  };
}
