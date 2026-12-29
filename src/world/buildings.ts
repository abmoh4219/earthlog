// Buildings pulled up from their map outlines, in square tiles so that only the ones in view
// are drawn, nearest first.
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import { type CityModel, groundAt } from "./model.ts";

/** Never invent a height: one that isn't mapped stays low (the baker writes 5 m). */
const LOWEST = 4;

interface Parts {
  position: number[];
  normal: number[];
  face: number[];
  seed: number[];
}

export function buildingTiles(m: CityModel, across = 6): BufferGeometry[] {
  const { S } = m;
  const tiles = new Map<number, Parts>();
  const onEdge = (p: Vector2) => Math.abs(p.x) > S / 2 - 0.6 || Math.abs(p.y) > S / 2 - 0.6;
  const cell = (v: number) => Math.min(across - 1, Math.max(0, Math.floor((v / S + 0.5) * across)));

  m.buildings.forEach(([height, from, area], index) => {
    const rings = area.map((r) => {
      const out: Vector2[] = [];
      for (let i = 0; i + 1 < r.length; i += 2)
        out.push(new Vector2((r[i] ?? 0) / 2, (r[i + 1] ?? 0) / 2));
      return out;
    });
    const outline = rings[0];
    if (!outline?.length) return;
    let cx = 0;
    let cz = 0;
    let low = Number.POSITIVE_INFINITY;
    for (const p of outline) {
      cx += p.x / outline.length;
      cz += p.y / outline.length;
      low = Math.min(low, groundAt(m, p.x, p.y));
    }
    const ground = groundAt(m, cx, cz);
    const top = ground + Math.max(height, LOWEST);
    const bottom = from ? ground + from : low - 2;
    const seed = ((index * 7919) % 1009) / 1009;

    const key = cell(cz) * across + cell(cx);
    const parts = tiles.get(key) ?? { position: [], normal: [], face: [], seed: [] };
    tiles.set(key, parts);
    const corner = (p: Vector2, y: number, n: [number, number, number], u: number, v: number) => {
      parts.position.push(p.x, y, p.y);
      parts.normal.push(...n);
      parts.face.push(u, v, height);
      parts.seed.push(seed);
    };

    for (const ring of rings) {
      let along = 0;
      const side = ShapeUtils.isClockWise(ring) ? -1 : 1;
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length] ?? a;
        const dx = b.x - a.x;
        const dz = b.y - a.y;
        const length = Math.hypot(dx, dz);
        // Where the square cuts a building there is no real wall.
        if (length < 0.05 || (onEdge(a) && onEdge(b))) return;
        const n: [number, number, number] = [(dz / length) * side, 0, (-dx / length) * side];
        const u = along;
        along += length;
        corner(a, bottom, n, u, bottom - low);
        corner(b, bottom, n, along, bottom - low);
        corner(b, top, n, along, top - low);
        corner(a, bottom, n, u, bottom - low);
        corner(b, top, n, along, top - low);
        corner(a, top, n, u, top - low);
      });
    }
    const all = rings.flat();
    for (const triangle of roof(rings))
      for (const i of triangle) {
        const p = all[i];
        if (p) corner(p, top, [0, 1, 0], p.x, p.y);
      }
  });

  return [...tiles.values()].map((t) => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(t.position, 3));
    g.setAttribute("normal", new Float32BufferAttribute(t.normal, 3));
    g.setAttribute("aFace", new Float32BufferAttribute(t.face, 3));
    g.setAttribute("aSeed", new Float32BufferAttribute(t.seed, 1));
    return g;
  });
}

function roof(rings: Vector2[][]): number[][] {
  const [outline = [], ...holes] = rings;
  try {
    return ShapeUtils.triangulateShape(outline.slice(), holes);
  } catch {
    // A few map outlines cross themselves. Such a building goes without a roof.
    return [];
  }
}
