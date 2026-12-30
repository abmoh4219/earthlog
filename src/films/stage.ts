// What every film's picture needs from three.js: a renderer, one camera, bloom, and a size
// that can step down on a weak computer.
import {
  ACESFilmicToneMapping,
  HalfFloatType,
  Line,
  Material,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Vec3 } from "./types";

export interface Stage {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  /** CSS pixels. */
  size: { w: number; h: number; dpr: number };
  /** Moves the picture off centre, as a share of the screen, to leave room for the words. */
  shift(right: number, up: number): void;
  resize(width: number, height: number, dpr: number): void;
  project(p: Vec3): readonly [number, number];
  render(): void;
  dispose(): void;
}

export function createStage(
  canvas: HTMLCanvasElement,
  o: {
    fov: number;
    near: number;
    far: number;
    exposure?: number;
    bloom: { strength: number; radius: number; threshold: number };
  },
): Stage {
  const renderer = new WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.exposure ?? 1;
  const scene = new Scene();
  const camera = new PerspectiveCamera(o.fov, 1, o.near, o.far);
  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(
    new Vector2(4, 4),
    o.bloom.strength,
    o.bloom.radius,
    o.bloom.threshold,
  );
  const output = new OutputPass();
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(output);
  const size = { w: 1, h: 1, dpr: 1 };
  const tmp = new Vector3();

  return {
    renderer,
    scene,
    camera,
    size,
    shift(right, up) {
      camera.setViewOffset(size.w, size.h, -size.w * right, size.h * up, size.w, size.h);
      camera.updateMatrixWorld();
    },
    resize(w, h, dpr) {
      Object.assign(size, { w, h, dpr });
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    project(p) {
      tmp.set(p[0], p[1], p[2]).project(camera);
      return [(tmp.x * 0.5 + 0.5) * size.w, (-tmp.y * 0.5 + 0.5) * size.h];
    },
    render: () => composer.render(),
    dispose() {
      scene.traverse((o) => {
        if (!(o instanceof Mesh || o instanceof Points || o instanceof Line)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) {
          if (!(m instanceof Material)) continue;
          if ("uniforms" in m)
            for (const u of Object.values(m.uniforms as Record<string, { value: unknown }>))
              if (u.value instanceof Texture) u.value.dispose();
          m.dispose();
        }
      });
      bloom.dispose();
      output.dispose();
      composer.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}
