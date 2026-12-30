// The ground at Centurion and the streets around it, from the map: painted once as two
// pictures (land, street light), with houses and drawn trees standing on it.
import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  type ShaderMaterial,
  ShapeUtils,
  SRGBColorSpace,
  Vector2,
} from "three";
import { must, seeded } from "../math";
import type { GroundData } from "./data";

/** Half the side of the painted square, metres. */
export const HALF = 900;
const PIXELS = 2048;

function trace(g: CanvasRenderingContext2D, ring: readonly number[], close: boolean) {
  for (let i = 0; i < ring.length; i += 2) {
    const x = ring[i] ?? 0;
    const y = ring[i + 1] ?? 0;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  if (close) g.closePath();
}

function paint(background: string, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PIXELS;
  const g = must(canvas.getContext("2d") ?? undefined, "2D canvas");
  g.fillStyle = background;
  g.fillRect(0, 0, PIXELS, PIXELS);
  g.scale(PIXELS / 2 / HALF, PIXELS / 2 / HALF);
  g.translate(HALF, HALF);
  g.lineCap = "round";
  draw(g);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const ROAD_WIDTH: Record<string, number> = {
  motorway: 15,
  primary: 12,
  secondary: 10,
  tertiary: 8,
};
const LIGHT_WIDTH: Record<string, number> = {
  motorway: 13,
  trunk: 13,
  primary: 11,
  secondary: 9,
  tertiary: 7,
};

export function paintLand(d: GroundData): CanvasTexture {
  return paint("#3a3b3a", (g) => {
    const fill = (rings: readonly number[][], color: string) => {
      g.fillStyle = color;
      for (const r of rings) {
        g.beginPath();
        trace(g, r, true);
        g.fill();
      }
    };
    fill(d.green, "#1d2a20");
    g.strokeStyle = "#55565a";
    for (const [kind, line] of d.roads) {
      g.lineWidth = ROAD_WIDTH[kind] ?? 5;
      g.beginPath();
      trace(g, line, false);
      g.stroke();
    }
    fill(d.ground, "#27382a");
    fill(d.field, "#4e8a48");
    // Mown stripes and the pitch, drawn inside the mapped field.
    g.save();
    g.beginPath();
    for (const r of d.field) trace(g, r, true);
    g.clip();
    g.fillStyle = "#5c9a53";
    for (let x = -100; x < 100; x += 14) g.fillRect(x, -120, 7, 240);
    g.fillStyle = "#b9a679";
    g.fillRect(-1.6, -11, 3.2, 22);
    g.restore();
  });
}

export function paintStreetLight(d: GroundData): CanvasTexture {
  return paint("#000", (g) => {
    for (const [kind, line] of d.roads) {
      const width = LIGHT_WIDTH[kind] ?? 4;
      for (const [wide, strength] of [
        [5, 0.05],
        [2.2, 0.1],
        [0.6, 0.5],
      ] as const) {
        g.strokeStyle = `rgba(255,158,74,${strength * (width > 5 ? 1 : 0.6)})`;
        g.lineWidth = width * wide;
        g.beginPath();
        trace(g, line, false);
        g.stroke();
      }
    }
  });
}

export function houses(d: GroundData): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const shade: number[] = [];
  const corner = (
    x: number,
    y: number,
    z: number,
    n: readonly [number, number, number],
    k: number,
  ) => {
    position.push(x, y, z);
    normal.push(...n);
    shade.push(k);
  };
  for (const [height, ring] of d.b) {
    const [cx = 0, cy = 0] = ring;
    if (Math.hypot(cx, cy) > HALF - 20) continue;
    const k = 0.6 + 0.4 * Math.abs(Math.sin(cx * 7.1 + cy * 3.3));
    const points: Vector2[] = [];
    for (let i = 0; i < ring.length; i += 2) points.push(new Vector2(ring[i], ring[i + 1]));
    points.forEach((a, i) => {
      const b = must(points[(i + 1) % points.length]);
      const length = a.distanceTo(b);
      if (length < 0.1) return;
      const n = [(b.y - a.y) / length, 0, (a.x - b.x) / length] as const;
      for (const [p, y] of [
        [a, 0],
        [b, 0],
        [b, height],
        [a, 0],
        [b, height],
        [a, height],
      ] as const)
        corner(p.x, y, p.y, n, k);
    });
    for (const i of ShapeUtils.triangulateShape(points, []).flat()) {
      const p = must(points[i]);
      corner(p.x, height, p.y, [0, 1, 0], k);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  g.setAttribute("k", new Float32BufferAttribute(shade, 1));
  return g;
}

function inside(ring: readonly number[], x: number, y: number): boolean {
  let odd = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi = 0, yi = 0, xj = 0, yj = 0] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
}

/** Trees are drawn: scattered where the map is green, never on the field or in a house. */
export function trees(d: GroundData, material: ShaderMaterial): InstancedMesh {
  const random = seeded(11);
  const spots: [number, number][] = [];
  for (let i = 0; i < 26_000 && spots.length < 2600; i++) {
    const x = (random() - 0.5) * 1700;
    const y = (random() - 0.5) * 1700;
    if (Math.hypot(x, y) < 96 || d.b.some(([, r]) => inside(r, x, y))) continue;
    const chance = d.ground.some((r) => inside(r, x, y)) ? 0.12 : 0.05;
    if (d.green.some((r) => inside(r, x, y)) || random() < chance) spots.push([x, y]);
  }
  const mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), material, spots.length);
  const m = new Matrix4();
  spots.forEach(([x, y], i) => {
    const r = 2.6 + random() * 3.4;
    m.makeScale(r, r * (0.9 + random() * 0.5), r);
    m.setPosition(x, r * 0.95, y);
    mesh.setMatrixAt(i, m);
  });
  return mesh;
}
