// Brings a place to the graphics card in small steps, with room for the page between them.
import {
  BufferGeometry,
  type DataTexture,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { BlockArrays } from "./place-desk.ts";

/** Bytes in one step. */
const STEP = 7_000_000;

/** Lets the page draw and answer before going on. */
export const breathe = () => new Promise<void>((done) => setTimeout(done, 0));

/** Longer than this a step never takes; go on, even if the page has to wait then. */
const PATIENCE = 5000;

/**
 * Waits until the graphics card has done all it was given, while the page goes on. Any question
 * three.js asks the card before that (and it asks some at the first use of everything) would
 * stop the page until the card has caught up.
 */
export async function settle(renderer: WebGLRenderer) {
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) return breathe();
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const until = performance.now() + PATIENCE;
  do await breathe();
  while (
    fence &&
    gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED &&
    performance.now() < until
  );
  gl.deleteSync(fence);
}

export function blockGeometry(block: BlockArrays): BufferGeometry {
  const geometry = new BufferGeometry();
  const parts = [
    ["position", block.position, 3],
    ["normal", block.normal, 3],
    ["face", block.face, 4],
  ] as const;
  for (const [name, values, size] of parts) {
    const attribute = new Float32BufferAttribute(values, size);
    // Once on the graphics card, the page's own copy of a city is 30 MB of nothing.
    attribute.onUpload(() => {
      attribute.array = new Float32Array(0);
    });
    geometry.setAttribute(name, attribute);
  }
  // Now, while the numbers are still here: three.js needs it to skip blocks out of sight.
  geometry.computeBoundingSphere();
  return geometry;
}

export function createUploader(renderer: WebGLRenderer) {
  // three.js only uploads a shape by drawing it, so it is drawn into one pixel nobody sees.
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  const pixel = new WebGLRenderTarget(1, 1);
  const material = new MeshBasicMaterial();

  const send = (geometries: readonly BufferGeometry[]) => {
    for (const geometry of geometries) {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(pixel);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    scene.clear();
  };

  return {
    send,

    /** `check` throws when the work is no longer wanted. */
    async upload(
      textures: readonly DataTexture[],
      blocks: readonly BlockArrays[],
      check: () => void,
    ) {
      const made: BufferGeometry[] = [];
      try {
        for (const texture of textures) {
          const { data, width, height } = texture.image;
          const row = width * 4;
          const band = Math.max(1, Math.floor(STEP / row));
          for (let first = 0; first < height; first += band) {
            await settle(renderer);
            check();
            // three.js takes a range of one row at most.
            for (let y = first; y < Math.min(height, first + band); y++)
              texture.addUpdateRange(y * row, row);
            texture.needsUpdate = true;
            renderer.initTexture(texture);
          }
          // The graphics card has it now: let the page's copy go.
          if (data) texture.image = { data: null, width, height };
        }
        let step: BufferGeometry[] = [];
        let bytes = 0;
        for (const [i, block] of blocks.entries()) {
          const geometry = blockGeometry(block);
          made.push(geometry);
          step.push(geometry);
          bytes += block.position.byteLength + block.normal.byteLength + block.face.byteLength;
          if (bytes < STEP && i < blocks.length - 1) continue;
          send(step);
          step = [];
          bytes = 0;
          await settle(renderer);
          check();
        }
        return made;
      } catch (error) {
        for (const geometry of made) geometry.dispose();
        throw error;
      }
    },

    dispose() {
      pixel.dispose();
      material.dispose();
    },
  };
}
