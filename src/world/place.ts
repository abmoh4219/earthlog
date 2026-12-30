// Any real place on Earth, in the light it has at this minute. One engine for every kind of story.
import {
  ACESFilmicToneMapping,
  BackSide,
  CircleGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { groundAt } from "./maths.ts";
import { createPlaceBuilder, overtaken } from "./place-builder.ts";
import type { PlaceInfo, PlaceParts } from "./place-desk.ts";
import type { Picture } from "./place-ground.ts";
import { lightFor, type PlaceLight, type Rgb, sunAt } from "./place-light.ts";
import { editBuildings, editGround, extend, SKY_FRAGMENT, SKY_VERTEX } from "./place-shaders.ts";
import { blockGeometry, breathe, createUploader, settle } from "./place-upload.ts";

/** Colours of a place, as CSS hex. */
export interface PlaceLook {
  land: string;
  green: string;
  wood: string;
  water: string;
  road: string;
  edge: string;
  /** Four wall colours. */
  tints: string[];
  /** Three roof colours. */
  roofs: string[];
}

export interface PlaceShot {
  /** Metres from the middle: x to the east, y above the ground, z to the south. */
  eye: [number, number, number];
  target: [number, number, number];
  look: PlaceLook;
  /** Usual height here in metres, for buildings whose height isn't in the map. */
  typicalHeight: number;
  /** Deaths or attacks: grey and calm. */
  grave: boolean;
}

export interface PlaceWorld {
  resize(width: number, height: number, pixelRatio: number): void;
  /** Fetches and checks a place in the background and keeps it. Rejects if that fails. */
  load(url: string): Promise<PlaceInfo>;
  /**
   * Builds the place for this moment, and loads it first if need be; the one before stays in the
   * picture meanwhile. Resolves when it can be drawn, with the sun's height in degrees. Rejects
   * with an "AbortError" when a newer call or `dispose` overtakes it.
   */
  show(url: string, shot: PlaceShot, date: number): Promise<{ sunAltitude: number }>;
  /** Lets go of a loaded place. The one in the picture stays there. */
  forget(url: string): void;
  /** lift 0 to 1 rises into the cloud, turn is the visitor's drag in radians. */
  draw(seconds: number, lift: number, turn: number): void;
  dispose(): void;
}

/** How far the ground goes on past the model, metres. Haze hides where it ends. */
const HORIZON = 16_000;
const SKY_SIZE = 12_000;
/** The picture sits a little higher than its middle, because the words are at the bottom. */
const RAISE = 0.06;

/**
 * Throws when the browser has no WebGL2. After `dispose` the same canvas can hold a new world:
 * its graphics context isn't thrown away, only everything in it.
 */
export function createPlaceWorld(canvas: HTMLCanvasElement): PlaceWorld {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Nothing in a place moves, so its shadows are drawn once.
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 2, 30_000);
  // Only its distances are used; the colour is our own (see addHaze).
  const fog = new Fog(0xffffff, 900, 2500);
  scene.fog = fog;

  const uniforms = skyUniforms();
  const { night, time, haze } = uniforms;

  const skyMaterial = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
  });
  const sky = new Mesh(new SphereGeometry(SKY_SIZE, 40, 24), skyMaterial);
  scene.add(sky);

  const lamp = new DirectionalLight(0xffffff, 1);
  const { shadow } = lamp;
  lamp.castShadow = true;
  Object.assign(shadow.camera, { left: -1300, right: 1300, top: 900, bottom: -900 });
  Object.assign(shadow.camera, { near: 100, far: 6000 });
  const phone = Math.min(window.innerWidth, window.innerHeight) < 600;
  shadow.mapSize.setScalar(Math.min(phone ? 2048 : 4096, renderer.capabilities.maxTextureSize));
  shadow.bias = -0.0006;
  shadow.normalBias = 1.2;
  const skylight = new HemisphereLight(0xffffff, 0x6d675c, 0.5);
  scene.add(lamp, lamp.target, skylight);

  // Reflections in water and glass come from a small copy of the sky.
  const reflections = new PMREMGenerator(renderer);
  // It has values of its own: the next place's sky is worked out while this one is still drawn.
  const mirrorUniforms = skyUniforms();
  const mirrorMaterial = skyMaterial.clone();
  mirrorMaterial.uniforms = mirrorUniforms;
  mirrorMaterial.toneMapped = false;
  const mirror = new Scene();
  const mirrorSky = new Mesh(new SphereGeometry(50, 32, 16), mirrorMaterial);
  mirror.add(mirrorSky);
  let reflected: WebGLRenderTarget | undefined;

  // The materials stay for the next place, so its first frame has nothing to compile.
  const mask: { value: Texture | null } = { value: null };
  const tints = { value: Array.from({ length: 4 }, () => new Color()) };
  const roofs = { value: Array.from({ length: 3 }, () => new Color()) };
  const groundMaterial = new MeshStandardMaterial({ roughness: 0.96 });
  extend(groundMaterial, "place-ground", { night, time, haze, mask }, editGround);
  const farMaterial = new MeshStandardMaterial({ roughness: 1 });
  extend(farMaterial, "place-far", { haze });
  const buildingMaterial = new MeshStandardMaterial({ roughness: 0.82 });
  extend(buildingMaterial, "place-buildings", { night, haze, tints, roofs }, editBuildings);

  const builder = createPlaceBuilder();
  const uploader = createUploader(renderer);
  let now: { shot: PlaceShot; ground: number; group: Group; textures: DataTexture[] } | undefined;
  let width = 1;
  let height = 1;
  /** Goes up with every `show`, and at the end. */
  let latest = 0;
  let disposed = false;

  /** How the sky looks from every side, for water and glass. */
  const reflect = () => reflections.fromScene(mirror, 0, 1, 100);

  /**
   * Compiling is by far the slowest part of a first picture. The browser can do it beside the
   * page, as long as nobody asks for the result too early: so it starts now, with a stand-in for
   * a place, and the real one waits for it.
   */
  const warmUp = async () => {
    const check = () => {
      if (disposed) throw overtaken();
    };
    await breathe();
    // This browser can only compile while the page stands still: not before the page is ready.
    if (!renderer.extensions.has("KHR_parallel_shader_compile")) await pageAtRest();
    check();
    const dot = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    dot.colorSpace = SRGBColorSpace;
    dot.needsUpdate = true;
    const triangle = blockGeometry({
      position: new Float32Array(9),
      normal: new Float32Array(9),
      face: new Float32Array(12),
    });
    const standIns = new Group();
    try {
      // A dry run: everything the reflections would draw is only compiled.
      const compiling: Promise<unknown>[] = [];
      const { render } = renderer;
      try {
        renderer.render = (what, from) => {
          compiling.push(renderer.compileAsync(what, from));
        };
        reflect().dispose();
      } finally {
        renderer.render = render;
      }
      await Promise.all(compiling);
      await settle(renderer);
      check();
      reflected = reflect();
      scene.environment = reflected.texture;
      await settle(renderer);
      check();
      uploader.send([triangle]);

      groundMaterial.map = dot;
      mask.value = dot;
      for (const material of [groundMaterial, farMaterial, buildingMaterial]) {
        const mesh = new Mesh(triangle, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        standIns.add(mesh);
      }
      scene.add(standIns);
      await renderer.compileAsync(scene, camera);
      // The first use of each shader takes a moment too: one at a time.
      const all = [sky, ...standIns.children];
      for (const one of all) {
        await settle(renderer);
        check();
        for (const other of all) other.visible = other === one;
        renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, camera);
      }
    } finally {
      sky.visible = true;
      scene.remove(standIns);
      triangle.dispose();
      dot.dispose();
    }
  };
  const warm = warmUp();
  warm.catch(() => {}); // `show` reports it.

  const texture = ({ size, pixels }: Picture) => {
    const made = new DataTexture(pixels, size, size);
    made.generateMipmaps = true;
    made.minFilter = LinearMipmapLinearFilter;
    made.magFilter = LinearFilter;
    made.anisotropy = 8;
    return made;
  };

  const free = (group: Group, textures: readonly DataTexture[]) => {
    for (const mesh of group.children) if (mesh instanceof Mesh) mesh.geometry.dispose();
    for (const t of textures) t.dispose();
  };

  const clear = () => {
    if (!now) return;
    scene.remove(now.group);
    free(now.group, now.textures);
    now = undefined;
  };

  const setLight = (light: PlaceLight) => {
    setSky(uniforms, light);
    lamp.color.setRGB(...light.lamp.colour);
    lamp.intensity = light.lamp.strength;
    lamp.position
      .set(...light.lamp.from)
      .setLength(3000)
      .add(lamp.target.position);
    skylight.color.setRGB(...light.sky.colour);
    skylight.intensity = light.sky.strength;
    renderer.toneMappingExposure = light.exposure;
    scene.environmentIntensity = 0.75;
    renderer.shadowMap.needsUpdate = true;
  };

  return {
    resize(w, h, pixelRatio) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = width < height ? 52 : 38;
      camera.setViewOffset(width, height, 0, -Math.round(height * RAISE), width, height);
    },

    load: (url) => builder.load(absolute(url)),
    forget: (url) => builder.forget(absolute(url)),

    async show(url, shot, date) {
      const mine = ++latest;
      const check = () => {
        if (mine !== latest) throw overtaken();
      };
      const { look, target, typicalHeight } = shot;
      const [parts] = await Promise.all([
        builder.build({ url: absolute(url), look, typicalHeight }),
        warm,
      ]);
      const sun = sunAt(date, parts.lat, parts.lon);
      const light = lightFor(sun, shot.grave);
      const colours = texture(parts.colours);
      colours.colorSpace = SRGBColorSpace;
      const marks = texture(parts.marks);
      const textures = [colours, marks];
      const group = new Group();
      let sheen: WebGLRenderTarget | undefined;
      try {
        check();
        for (const geometry of await uploader.upload(textures, parts.blocks, check)) {
          const mesh = new Mesh(geometry, buildingMaterial);
          mesh.castShadow = true;
          group.add(mesh);
        }
        group.add(new Mesh(groundGeometry(parts.ground), groundMaterial));
        for (const mesh of group.children) mesh.receiveShadow = true;
        const far = new Mesh(new CircleGeometry(HORIZON, 48).rotateX(-Math.PI / 2), farMaterial);
        far.position.y =
          parts.ground.h.reduce((a, b) => Math.min(a, b), Number.POSITIVE_INFINITY) - 6;
        group.add(far);
        await settle(renderer);
        check();
        setSky(mirrorUniforms, light);
        sheen = reflect();
        await settle(renderer);
        check();
      } catch (error) {
        free(group, textures);
        sheen?.dispose();
        throw error;
      }

      // From one frame to the next: all of the old place goes, all of the new one is there.
      clear();
      reflected?.dispose();
      reflected = sheen;
      scene.environment = sheen.texture;
      groundMaterial.map = colours;
      mask.value = marks;
      farMaterial.color.set(look.land);
      tints.value.forEach((c, i) => {
        c.set(look.tints[i % look.tints.length] ?? look.land);
      });
      roofs.value.forEach((c, i) => {
        c.set(look.roofs[i % look.roofs.length] ?? look.land);
      });
      scene.add(group);
      const level = groundAt(parts.ground, target[0], target[2]);
      now = { shot, ground: level, group, textures };
      lamp.target.position.set(target[0], level, target[2]);
      setLight(light);
      // The first drawing of it is work enough for a step of its own.
      await breathe();
      return { sunAltitude: sun.altitude };
    },

    draw(seconds, lift, turn) {
      if (!now) return;
      const { ground, shot } = now;
      const [tx, ty, tz] = shot.target;
      const [dx, dz] = [shot.eye[0] - tx, shot.eye[2] - tz];
      // An upright screen is narrow: step back a little.
      const far = Math.hypot(dx, dz) * (width < height ? 1.12 : 1);
      const angle = Math.atan2(dx, dz) + Math.sin(seconds * 0.045) * 0.24 + turn;
      time.value = seconds;
      camera.position.set(
        tx + Math.sin(angle) * far,
        ground + shot.eye[1] + lift * 900,
        tz + Math.cos(angle) * far,
      );
      camera.lookAt(tx, ground + ty + lift * 300, tz);
      sky.position.copy(camera.position);
      fog.near = 900 * (1 - lift * 0.95);
      fog.far = 2500 * (1 - lift * 0.8);
      renderer.render(scene, camera);
    },

    dispose() {
      disposed = true;
      latest++;
      builder.dispose();
      uploader.dispose();
      clear();
      reflected?.dispose();
      reflections.dispose();
      shadow.dispose();
      sky.geometry.dispose();
      mirrorSky.geometry.dispose();
      for (const m of [skyMaterial, mirrorMaterial, groundMaterial, farMaterial, buildingMaterial])
        m.dispose();
      renderer.dispose();
    },
  };
}

/** A worker reads addresses from where its own file is, not from the page. */
const absolute = (url: string) => new URL(url, window.location.href).href;

/** Loaded, and nothing left to do for the moment. */
async function pageAtRest() {
  if (document.readyState !== "complete")
    await new Promise((done) => window.addEventListener("load", done, { once: true }));
  if ("requestIdleCallback" in window)
    await new Promise((done) => window.requestIdleCallback(done, { timeout: 3000 }));
}

function skyUniforms() {
  return {
    night: { value: 0 },
    time: { value: 0 },
    grey: { value: 0 },
    top: { value: new Color() },
    edge: { value: new Color() },
    glow: { value: new Color() },
    haze: { value: new Color() },
    sun: { value: new Vector3(0, 1, 0) },
  };
}

function setSky(uniforms: ReturnType<typeof skyUniforms>, light: PlaceLight) {
  const set = (c: Color, [r, g, b]: Rgb) => c.setRGB(r, g, b);
  uniforms.night.value = light.night;
  uniforms.grey.value = light.grey;
  uniforms.sun.value.set(...light.sun);
  set(uniforms.top.value, light.top);
  set(uniforms.edge.value, light.edge);
  set(uniforms.glow.value, light.glow);
  set(uniforms.haze.value, light.haze);
}

function groundGeometry({ S, G, h }: PlaceParts["ground"]): PlaneGeometry {
  const plane = new PlaneGeometry(S, S, G - 1, G - 1).rotateX(-Math.PI / 2);
  const { position, uv } = plane.attributes;
  h.forEach((y, i) => {
    position?.setY(i, y);
    if (position) uv?.setXY(i, position.getX(i) / S + 0.5, position.getZ(i) / S + 0.5);
  });
  plane.computeVertexNormals();
  return plane;
}
