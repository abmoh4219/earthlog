// Reads single map tiles out of a PMTiles archive of the whole planet, by asking only for the
// bytes needed. Spec, version 3: https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md
import { gunzipSync } from "node:zlib";
import { varint } from "./protobuf.ts";

/** Gives `length` bytes from `offset` on. */
export type ReadRange = (offset: number, length: number) => Promise<Uint8Array>;

export interface Header {
  root: [offset: number, length: number];
  leaves: number;
  data: number;
  maxZoom: number;
}

export interface Entry {
  id: number;
  offset: number;
  length: number;
  /** How many tiles in a row share these bytes. 0: the entry points to a further directory. */
  run: number;
}

const HEADER = 127;
const GZIP = 2;
const VECTOR = 1;

export function readHeader(buf: Uint8Array): Header {
  if (new TextDecoder().decode(buf.subarray(0, 7)) !== "PMTiles" || buf[7] !== 3)
    throw new Error("not a PMTiles archive of version 3");
  if (buf[97] !== GZIP || buf[98] !== GZIP || buf[99] !== VECTOR)
    throw new Error("only gzipped vector tiles can be read");
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const at = (i: number) => Number(view.getBigUint64(i, true));
  return { root: [at(8), at(16)], leaves: at(40), data: at(56), maxZoom: buf[101] ?? 0 };
}

/** Four columns one after the other: ids (as steps), runs, lengths, offsets. */
export function readDirectory(gzipped: Uint8Array): Entry[] {
  const buf = gunzipSync(gzipped);
  let at = 0;
  const next = () => {
    const [value, after] = varint(buf, at);
    at = after;
    return value;
  };
  const entries: Entry[] = [];
  const count = next();
  let id = 0;
  for (let i = 0; i < count; i++) {
    id += next();
    entries.push({ id, offset: 0, length: 0, run: 0 });
  }
  for (const e of entries) e.run = next();
  for (const e of entries) e.length = next();
  let end = 0;
  for (const e of entries) {
    const offset = next();
    // 0: right after the entry before.
    e.offset = offset === 0 ? end : offset - 1;
    end = e.offset + e.length;
  }
  return entries;
}

/** A tile's number in the archive: all smaller zooms first, then along a Hilbert curve. */
export function tileId(zoom: number, column: number, row: number): number {
  let id = (4 ** zoom - 1) / 3;
  let x = column;
  let y = row;
  for (let s = 2 ** zoom / 2; s >= 1; s /= 2) {
    const right = (x & s) > 0;
    const low = (y & s) > 0;
    id += s * s * (right ? (low ? 2 : 3) : low ? 1 : 0);
    x &= s - 1;
    y &= s - 1;
    if (low) continue;
    [x, y] = right ? [s - 1 - y, s - 1 - x] : [y, x];
  }
  return id;
}

/** The entry that holds the tile, or the directory to look in next. */
export function findEntry(entries: readonly Entry[], id: number): Entry | undefined {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if ((entries[mid]?.id ?? 0) <= id) low = mid + 1;
    else high = mid;
  }
  const entry = entries[low - 1];
  return entry && (entry.run === 0 || id < entry.id + entry.run) ? entry : undefined;
}

/** Opens an archive. The function it gives back returns a tile's bytes, or nothing if it's empty. */
export async function openArchive(read: ReadRange) {
  const header = readHeader(await read(0, HEADER));
  const directories = new Map<number, Promise<Entry[]>>();
  const directory = (offset: number, length: number) => {
    let known = directories.get(offset);
    if (!known) {
      known = read(offset, length).then(readDirectory);
      directories.set(offset, known);
    }
    return known;
  };
  const tile = async (zoom: number, x: number, y: number): Promise<Uint8Array | undefined> => {
    const id = tileId(zoom, x, y);
    let [offset, length] = header.root;
    // The spec allows a root and at most three directories under it.
    for (let depth = 0; depth < 4; depth++) {
      const entry = findEntry(await directory(offset, length), id);
      if (!entry) return undefined;
      if (entry.run > 0)
        return new Uint8Array(gunzipSync(await read(header.data + entry.offset, entry.length)));
      offset = header.leaves + entry.offset;
      length = entry.length;
    }
    throw new Error("the archive's directories are nested too deeply");
  };
  return { maxZoom: header.maxZoom, tile };
}
