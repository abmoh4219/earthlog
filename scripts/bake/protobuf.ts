/** A protobuf "varint", also used by PMTiles: seven bits a byte, the lowest first. */
export function varint(buf: Uint8Array, at: number): [value: number, next: number] {
  let value = 0;
  let scale = 1;
  for (let i = at; i < buf.length; i++) {
    const byte = buf[i] ?? 0;
    // Multiplied, not shifted: JavaScript's shifts stop at 32 bits.
    value += (byte & 0x7f) * scale;
    if (byte < 0x80) return [value, i + 1];
    scale *= 128;
  }
  throw new Error("cut off in the middle of a number");
}

/** A run of varints with nothing between them. */
export function varints(buf: Uint8Array): number[] {
  const out: number[] = [];
  for (let at = 0; at < buf.length; ) {
    const [value, next] = varint(buf, at);
    out.push(value);
    at = next;
  }
  return out;
}
