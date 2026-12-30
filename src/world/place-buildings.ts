// Walls and roofs of a place, as plain numbers for the graphics card.
// Two single files of three.js: this also runs in a worker, which shouldn't load all of it.
import { ShapeUtils } from "three/src/extras/ShapeUtils.js";
import { Vector2 } from "three/src/math/Vector2.js";
import { clamp, groundAt, smoothstep } from "./maths.ts";
import { type PlaceModel, UNKNOWN_HEIGHT } from "./place-model.ts";

/** One block of the city. The graphics card can skip those outside the picture. */
export interface Block {
  position: number[];
  normal: number[];
  /** Metres along the wall, metres above the ground, the building's height, its own number. */
  face: number[];
}

const ACROSS = 7;
/** Walls start this far under the ground, so none floats on a slope. */
const FOOT = 3;

/** A number from 0 to 1 that belongs to the building: the same place always looks the same. */
const seedOf = (index: number) => ((index * 7919) % 1009) / 1009;

/** A height for a building without one in the map: around what is usual here, less for small ones. */
export function guessHeight(typical: number, squareMetres: number, seed: number): number {
  return typical * (0.45 + 0.95 * seed) * smoothstep(8, 130, squareMetres) + 3.2;
}

const toPoints = (ring: readonly number[]): Vector2[] => {
  const out: Vector2[] = [];
  for (let i = 0; i + 1 < ring.length; i += 2)
    out.push(new Vector2((ring[i] ?? 0) / 2, (ring[i + 1] ?? 0) / 2));
  return out;
};

export function buildBlocks(model: PlaceModel, typicalHeight: number): Block[] {
  const blocks = new Map<string, Block>();
  const cell = (v: number) => clamp(Math.floor((v / model.S + 0.5) * ACROSS), 0, ACROSS - 1);
  model.buildings.forEach(([mapped, from, pieces], index) => {
    const areas = pieces.map((rings) => rings.map(toPoints));
    const outer = areas.flatMap(([ring = []]) => ring);
    if (outer.length < 3) return;
    const x = outer.reduce((sum, p) => sum + p.x, 0) / outer.length;
    const z = outer.reduce((sum, p) => sum + p.y, 0) / outer.length;
    const seed = seedOf(index);
    let height = mapped;
    if (mapped === UNKNOWN_HEIGHT) {
      const size = areas.reduce((sum, [ring = []]) => sum + Math.abs(ShapeUtils.area(ring)), 0);
      height = Math.max(guessHeight(typicalHeight, size, seed), from + 3);
    }
    const key = `${cell(x)}-${cell(z)}`;
    let block = blocks.get(key);
    if (!block) {
      block = { position: [], normal: [], face: [] };
      blocks.set(key, block);
    }
    const ground = groundAt(model, x, z);
    const solid = { ground, bottom: from > 0 ? from : -FOOT, height, seed };
    for (const [ring = [], ...holes] of areas) {
      addWalls(block, ring, false, solid);
      for (const hole of holes) addWalls(block, hole, true, solid);
      addRoof(block, ring, holes, solid);
    }
  });
  return [...blocks.values()];
}

interface Solid {
  ground: number;
  /** Metres above the ground, like the height. */
  bottom: number;
  height: number;
  seed: number;
}

function addWalls(block: Block, ring: Vector2[], hole: boolean, solid: Solid) {
  const { ground, bottom, height, seed } = solid;
  // Walls look away from the building, so around a courtyard they turn the other way.
  const forward = ShapeUtils.isClockWise(ring) === hole;
  let along = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    const length = a.distanceTo(b);
    if (length < 0.05) return;
    const side = forward ? 1 : -1;
    const [nx, nz] = [((b.y - a.y) / length) * side, (-(b.x - a.x) / length) * side];
    const start = along;
    const corner = (p: Vector2, y: number) => {
      block.position.push(p.x, ground + y, p.y);
      block.normal.push(nx, 0, nz);
      block.face.push(start + (p === b ? length : 0), y, height, seed);
    };
    const [left, right] = forward ? [a, b] : [b, a];
    corner(left, height);
    corner(right, height);
    corner(left, bottom);
    corner(right, height);
    corner(right, bottom);
    corner(left, bottom);
    along += length;
  });
}

function addRoof(block: Block, ring: Vector2[], holes: Vector2[][], solid: Solid) {
  const points = [ring, ...holes].flat();
  for (const triangle of ShapeUtils.triangulateShape(ring, holes)) {
    const [a, b, c] = triangle.map((i) => points[i]);
    if (!a || !b || !c) continue;
    const down = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y) > 0;
    for (const p of down ? [a, c, b] : [a, b, c]) {
      block.position.push(p.x, solid.ground + solid.height, p.y);
      block.normal.push(0, 1, 0);
      block.face.push(0, solid.height, solid.height, solid.seed);
    }
  }
}
