// What every 3D world in a film shares: the renderer, the light bloom, the film colour, the cloud
// that hides the change from the globe, and a sharpness that follows the computer's speed.
import {
  ACESFilmicToneMapping,
  HalfFloatType,
  PerspectiveCamera,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Pose } from "./direction.ts";
import { FINAL_FRAGMENT, FINAL_VERTEX } from "./shaders.ts";
import type { Cover } from "./timeline.ts";

/** Words that stand at a place in the picture. */
export interface WorldLabel {
  text: string;
  /** The figure under it. */
  sub?: string;
  color?: string;
  /** CSS pixels from the canvas' top left corner; the words stand on this point. */
  x: number;
  y: number;
  /** CSS pixels the words may take. */
  room: number;
  /** Metres from the camera: nearer words win when two would overlap. */
  metres: number;
  /** False while the place is out of the picture. */
  seen: boolean;
  /** Large, like a year over its number. */
  big?: boolean;
}

export interface Words {
  /** Changes whenever other words are on screen. */
  key: string;
  /** Index of the layer's step they belong to. */
  step: number;
  labels: WorldLabel[];
  /** 0..1 */
  opacity: number;
}

/** How far the visitor has turned the camera, radians. */
export interface Hand {
  x: number;
  y: number;
}

/** A world a film can fly into. It remembers nothing about the film: every draw is one moment. */
export interface World {
  /** `moving` is false while the film is paused or exported frame by frame. */
  draw: (seconds: number, cover: Cover, moving: boolean, hand: Hand) => void;
  words: (seconds: number) => Words;
  resize: () => void;
  /** Pixels per CSS pixel right now. */
  dpr: () => number;
  /** True when the graphics card has dropped this picture for good. */
  lost: () => boolean;
  destroy: () => void;
}

/** Let the page breathe between two heavy steps, so the film on the globe doesn't stop. */
export const breathe = () => new Promise((r) => setTimeout(r, 0));

export interface StageOptions {
  canvas: HTMLCanvasElement;
  exposure: number;
  samples: number;
  bloom: { strength: number; radius: number; threshold: number };
  /** After every change of size or sharpness. `px`: point size of 900 lines of picture. */
  onSize: (aspect: number, px: number) => void;
}

const UP = new Vector3(0, 1, 0);

export function createStage(options: StageOptions) {
  const { canvas } = options;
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

  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: options.samples });
  const composer = new EffectComposer(renderer, target);
  composer.renderToScreen = false;
  const { strength, radius, threshold } = options.bloom;
  const bloom = new UnrealBloomPass(new Vector2(4, 4), strength, radius, threshold);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  const final = {
    tDiffuse: { value: composer.readBuffer.texture },
    toneMappingExposure: { value: options.exposure },
    uVeil: { value: 0 },
    uOver: { value: 0 },
    uAspect: { value: 1 },
    uNight: { value: 1 },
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
  // A step down is quick, a step up is careful, because every step costs a hitch by itself.
  const LEAST = phone ? 0.75 : 0.6;
  const most = () => Math.min(window.devicePixelRatio, phone ? 1.25 : 1.5);
  let dpr = Math.min(most(), 1.25);
  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    final.uAspect.value = w / h;
    options.onSize(w / h, (dpr * h) / 900);
  };
  let last = 0;
  let ceiling = 2;
  let since = 0;
  let frames = 0;
  let pictured = -1;
  /** Call once a frame; `picture` is any number that changes with the picture. */
  const govern = (picture: number, live: boolean) => {
    const now = performance.now();
    const dt = now - last;
    last = now;
    // Going back up is tried again only in a new picture, or it would swing up and down forever.
    if (picture !== pictured) ceiling = Math.max(ceiling, dpr * 1.12);
    pictured = picture;
    // Paused, or back from another tab: this gap says nothing about speed.
    if (!live || dt > 3000) {
      since = now;
      frames = 0;
      return;
    }
    frames++;
    const long = now - since;
    if (long < 900 || (frames < 12 && long < 1500)) return;
    const pace = long / frames;
    since = now;
    frames = 0;
    let next = dpr;
    // Very slow: straight to the coarsest picture, not one step a second.
    if (pace > 70) next = LEAST;
    else if (pace > 21) next = Math.max(LEAST, dpr * 0.85);
    else if (pace < 17.4) next = Math.max(dpr, Math.min(most(), ceiling, dpr * 1.12));
    if (next < dpr) ceiling = dpr * 0.95;
    if (Math.abs(next - dpr) < 0.03) return;
    dpr = next;
    resize();
  };

  const point = new Vector3();
  return {
    renderer,
    scene,
    camera,
    phone,
    resize,
    govern,
    dpr: () => dpr,
    lost: () => renderer.getContext().isContextLost(),
    /** Put the camera where the direction says, turned by the visitor's hand. */
    aim({ eye, look, lean }: Pose, hand: Hand) {
      camera.position.copy(eye);
      camera.lookAt(look);
      camera.rotateZ(lean);
      if (hand.x) camera.rotateOnWorldAxis(UP, hand.x);
      if (hand.y) camera.rotateX(hand.y);
      camera.updateMatrixWorld();
    },
    /** `night` 0..1 colours the cloud. While the globe shows, only the cloud is drawn. */
    render(cover: Cover, night: number) {
      final.uVeil.value = cover.veil;
      final.uOver.value = cover.globe ? 1 : 0;
      final.uNight.value = night;
      if (!cover.globe) {
        composer.render();
        final.tDiffuse.value = composer.readBuffer.texture;
      }
      renderer.setRenderTarget(null);
      screen.render(renderer);
    },
    /** Where a point of the set is on screen, in CSS pixels. */
    see(at: Vector3) {
      point.copy(at);
      const metres = point.distanceTo(camera.position);
      point.project(camera);
      return {
        x: ((point.x + 1) / 2) * canvas.clientWidth,
        y: ((1 - point.y) / 2) * canvas.clientHeight,
        metres,
        seen: point.z < 1 && Math.abs(point.x) < 0.96 && point.y > -0.3,
      };
    },
    /** Free everything, including what was put into the scene. */
    destroy() {
      scene.traverse((o) => {
        if (!("geometry" in o && "material" in o)) return;
        const { geometry, material } = o as { geometry: Disposable; material: Disposable };
        geometry.dispose();
        for (const m of [material].flat()) m.dispose();
        if ("dispose" in o && typeof o.dispose === "function") o.dispose();
      });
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
interface Disposable {
  dispose: () => void;
}
