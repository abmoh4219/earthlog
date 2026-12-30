// Every run is one light, and the lights build the flag of the team that scored them.
import {
  BackSide,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { loadData } from "../load";
import { mix, must, smooth } from "../math";
import { createStage } from "../stage";
import { sceneAtTime } from "../timing";
import type { MakePicture } from "../types";
import { GROUND_URL, GroundData } from "./data";
import { HALF, houses, paintLand, paintStreetLight, trees } from "./ground";
import { GROUND, HOUSES, RUNS, SKY, TREES } from "./shaders";
import { buildWalls, type Rgb, type Wall } from "./walls";

interface Shot {
  /** Angle around the field, distance and height in metres. */
  cam: readonly [angle: number, distance: number, height: number];
  /** How much further a phone has to stand back. */
  phone: number;
  /** The light the wall throws on the ground. */
  glow: Rgb;
}

const SHOTS: Readonly<Record<string, Shot>> = {
  result: { cam: [-0.5, 250, 80], phone: 2.15, glow: [0.9, 0.7, 0.4] },
  defeat: { cam: [0.35, 255, 62], phone: 2.15, glow: [1, 0.75, 0.7] },
  behind: { cam: [-0.25, 200, 50], phone: 2.15, glow: [0.9, 0.8, 0.7] },
  bedingham: { cam: [0.3, 165, 46], phone: 1.75, glow: [1, 0.6, 0.2] },
  total: { cam: [-0.35, 190, 58], phone: 1.75, glow: [0.7, 0.8, 0.45] },
  target: { cam: [0.12, 205, 40], phone: 1.75, glow: [0.18, 0.2, 0.26] },
  unfinished: { cam: [-0.3, 175, 44], phone: 1.75, glow: [0.95, 0.6, 0.56] },
  nortje: { cam: [0.16, 205, 46], phone: 2.15, glow: [1, 0.25, 0.15] },
  next: { cam: [0.1, 262, 64], phone: 2.15, glow: [0.9, 0.8, 0.7] },
};

function lights(walls: readonly Wall[]): BufferGeometry {
  const g = new BufferGeometry();
  const put = (name: string, values: number[], size: number) =>
    g.setAttribute(name, new Float32BufferAttribute(values, size));
  put(
    "position",
    walls.flatMap((w) => w.position),
    3,
  );
  put(
    "c",
    walls.flatMap((w) => w.color),
    3,
  );
  put(
    "t",
    walls.flatMap((w) => w.time),
    2,
  );
  put(
    "k",
    walls.flatMap((w) => w.kind),
    2,
  );
  // Each light's own small difference, the same on every visit.
  const count = walls.reduce((n, w) => n + w.places, 0);
  put(
    "s",
    Array.from({ length: count }, (_, i) => ((i * 7919) % 997) / 997),
    1,
  );
  return g;
}

export const makePicture: MakePicture = async (canvas, scenes) => {
  const data = await loadData(GROUND_URL, GroundData);
  const { walls, tags } = buildWalls(scenes);
  const shots = scenes.map((s) => must(SHOTS[s.id], `shot for ${s.id}`));
  const stage = createStage(canvas, {
    fov: 42,
    near: 1,
    far: 9000,
    bloom: { strength: 0.26, radius: 0.55, threshold: 0.7 },
  });
  const { camera, scene, size } = stage;
  const uniforms = {
    uT: { value: 0 },
    uPx: { value: 1 },
    uG: { value: new Vector3() },
    tM: { value: paintLand(data) },
    tL: { value: paintStreetLight(data) },
  };

  const sky = new Mesh(
    new SphereGeometry(6000, 32, 20),
    new ShaderMaterial({ ...SKY, side: BackSide, depthWrite: false }),
  );
  sky.renderOrder = -2;
  const wood = trees(data, new ShaderMaterial({ ...TREES, uniforms }));
  const runs = new Points(
    lights(walls),
    new ShaderMaterial({ ...RUNS, uniforms, transparent: true, depthWrite: false }),
  );
  wood.frustumCulled = runs.frustumCulled = false;
  scene.add(
    sky,
    new Mesh(
      new PlaneGeometry(2 * HALF, 2 * HALF).rotateX(-Math.PI / 2),
      new ShaderMaterial({ ...GROUND, uniforms }),
    ),
    new Mesh(houses(data), new ShaderMaterial({ ...HOUSES, uniforms, side: DoubleSide })),
    wood,
    runs,
  );

  return {
    tags,
    draw(t, hand) {
      const i = sceneAtTime(scenes, t);
      const now = must(scenes[i]);
      const b = must(shots[i]);
      const a = shots[i - 1] ?? b;
      const since = t - now.t;
      const e = smooth(0, 2.6, since);
      const wide = size.w > size.h;
      // The film begins high above the ground and comes down to it.
      const dive = 1 - smooth(0, 5, t);
      const angle = mix(a.cam[0], b.cam[0], e) + Math.sin(t * 0.13) * 0.16 + hand.x;
      const back = wide ? 1 : mix(a.phone, b.phone, e);
      const distance = mix(a.cam[1], b.cam[1], e) * back - (since / now.d) * 10;
      const height = mix(a.cam[2], b.cam[2], e);
      const tilt = Math.atan2(height - 20, distance) + hand.y * 0.9;
      const r = distance * hand.zoom;
      const flat = r * Math.cos(tilt);
      camera.position.set(
        Math.sin(angle) * flat,
        Math.max(4, 20 + Math.sin(tilt) * r + dive * 170),
        Math.cos(angle) * (flat + dive * 160),
      );
      camera.lookAt(wide ? -10 : 0, 40 - dive * 20, 0);
      stage.shift(wide ? 0.07 : 0, wide ? 0.05 : 0.1);

      const glow = (k: 0 | 1 | 2) => mix(a.glow[k], b.glow[k], e) * 0.5 * smooth(0.6, 2.5, t);
      uniforms.uG.value.set(glow(0), glow(1), glow(2));
      uniforms.uT.value = t;
      stage.render();
    },
    resize(w, h, dpr) {
      stage.resize(w, h, dpr);
      uniforms.uPx.value = (dpr * h) / 900;
    },
    project: stage.project,
    dispose: stage.dispose,
  };
};
