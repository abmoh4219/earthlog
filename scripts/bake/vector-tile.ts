// A small reader for Mapbox Vector Tiles, so baking a place needs no dependency.
// Spec: https://github.com/mapbox/vector-tile-spec/tree/master/2.1
import { varint, varints } from "./protobuf.ts";

export type Point = [number, number];

export interface Feature {
  /** Pieces of one shape in neighbouring tiles share it. 0 when the tile has none. */
  id: number;
  type: "point" | "line" | "polygon" | "unknown";
  /** Straight from the file: check it with Zod before use. */
  properties: Record<string, unknown>;
  /** In tile units, 0 to the layer's extent. Rings aren't closed: the last point isn't the first. */
  parts: Point[][];
}

export interface Layer {
  name: string;
  extent: number;
  features: Feature[];
}

const TYPES = ["unknown", "point", "line", "polygon"] as const;

/** One field of a protobuf message: a number, or the bytes of a string or a message. */
type Field =
  | { no: number; wire: 0; value: number }
  | { no: number; wire: 1 | 2 | 5; bytes: Uint8Array };

function* fields(buf: Uint8Array): Generator<Field> {
  let at = 0;
  while (at < buf.length) {
    const [key, start] = varint(buf, at);
    const no = Math.floor(key / 8);
    const wire = key % 8;
    if (wire === 0) {
      const [value, next] = varint(buf, start);
      at = next;
      yield { no, wire, value };
      continue;
    }
    if (wire !== 1 && wire !== 2 && wire !== 5)
      throw new Error(`vector tile: unknown wire type ${wire}`);
    const [long, from] = wire === 2 ? varint(buf, start) : [wire === 1 ? 8 : 4, start];
    at = from + long;
    if (at > buf.length) throw new Error("vector tile: cut off in the middle of a field");
    yield { no, wire, bytes: buf.subarray(from, at) };
  }
}

const text = new TextDecoder();
const zigzag = (n: number) => (n % 2 ? -(n + 1) / 2 : n / 2);

function readValue(buf: Uint8Array): unknown {
  for (const f of fields(buf)) {
    if (f.wire === 0) {
      if (f.no === 7) return f.value !== 0;
      return f.no === 6 ? zigzag(f.value) : f.value;
    }
    if (f.no === 1) return text.decode(f.bytes);
    const view = new DataView(f.bytes.buffer, f.bytes.byteOffset, f.bytes.byteLength);
    if (f.no === 2) return view.getFloat32(0, true);
    if (f.no === 3) return view.getFloat64(0, true);
  }
  return undefined;
}

/** Commands: 1 moves (a new part), 2 draws lines, 7 closes the ring. */
function readGeometry(commands: readonly number[]): Point[][] {
  const parts: Point[][] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < commands.length; ) {
    const command = commands[i++] ?? 0;
    const id = command & 7;
    if (id === 7) continue;
    if (id !== 1 && id !== 2) throw new Error(`vector tile: unknown command ${id}`);
    for (let n = command >> 3; n > 0; n--) {
      x += zigzag(commands[i++] ?? 0);
      y += zigzag(commands[i++] ?? 0);
      if (id === 1) parts.push([]);
      parts.at(-1)?.push([x, y]);
    }
  }
  return parts;
}

function readLayer(buf: Uint8Array): Layer {
  let name = "";
  let extent = 4096;
  const keys: string[] = [];
  const values: unknown[] = [];
  const raw: Uint8Array[] = [];
  for (const f of fields(buf)) {
    if (f.wire === 0) {
      if (f.no === 5) extent = f.value;
    } else if (f.no === 1) name = text.decode(f.bytes);
    else if (f.no === 2) raw.push(f.bytes);
    else if (f.no === 3) keys.push(text.decode(f.bytes));
    else if (f.no === 4) values.push(readValue(f.bytes));
  }
  const features = raw.map((bytes): Feature => {
    const feature: Feature = { id: 0, type: "unknown", properties: {}, parts: [] };
    for (const f of fields(bytes)) {
      if (f.wire === 0) {
        if (f.no === 1) feature.id = f.value;
        if (f.no === 3) feature.type = TYPES[f.value] ?? "unknown";
      } else if (f.no === 2) {
        const tags = varints(f.bytes);
        for (let i = 0; i + 1 < tags.length; i += 2) {
          const key = keys[tags[i] ?? -1];
          if (key !== undefined) feature.properties[key] = values[tags[i + 1] ?? -1];
        }
      } else if (f.no === 4) feature.parts = readGeometry(varints(f.bytes));
    }
    return feature;
  });
  return { name, extent, features };
}

export function readVectorTile(buf: Uint8Array): Layer[] {
  const layers: Layer[] = [];
  for (const f of fields(buf)) if (f.wire === 2 && f.no === 3) layers.push(readLayer(f.bytes));
  return layers;
}

/** Twice the signed area of a ring. */
export function ringArea(ring: readonly Point[]): number {
  let sum = 0;
  ring.forEach(([x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length] ?? [x, y];
    sum += x * ny - nx * y;
  });
  return sum;
}

/** Sorts rings into outlines with their holes: an outline turns the way the first one does. */
export function outlines(rings: readonly Point[][]): Point[][][] {
  const out: Point[][][] = [];
  let outer: boolean | undefined;
  for (const ring of rings) {
    const area = ringArea(ring);
    if (area === 0) continue;
    outer ??= area > 0;
    if (area > 0 === outer) out.push([ring]);
    else out.at(-1)?.push(ring);
  }
  return out;
}
