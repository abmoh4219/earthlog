// Pictures of the ground, drawn once from the map's shapes: colour, street light, water.
import { CanvasTexture, SRGBColorSpace } from "three";
import { type Area, type CityModel, clamp, ROAD_WIDTH } from "./model.ts";

/** A canvas that covers the model, so shapes can be drawn in the file's half metres. */
function sheet(S: number, size: number, background: string): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d", { willReadFrequently: size <= 2048 });
  if (!g) throw new Error("no 2D canvas");
  g.fillStyle = background;
  g.fillRect(0, 0, size, size);
  g.scale(size / S / 2, size / S / 2);
  g.translate(S, S);
  return g;
}

function trace(g: CanvasRenderingContext2D, line: readonly number[]) {
  for (let i = 0; i + 1 < line.length; i += 2) {
    const x = line[i] ?? 0;
    const y = line[i + 1] ?? 0;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
}

function fill(g: CanvasRenderingContext2D, areas: readonly Area[], style: string) {
  g.fillStyle = style;
  for (const rings of areas) {
    g.beginPath();
    for (const ring of rings) {
      trace(g, ring);
      g.closePath();
    }
    g.fill("evenodd");
  }
}

type Stroke = [style: string, halfWidth: number] | null;
function strokes(
  g: CanvasRenderingContext2D,
  roads: CityModel["roads"],
  style: (kind: string, width: number) => Stroke,
) {
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [kind, structure, line] of roads) {
    if (structure === "tunnel") continue;
    const s = style(kind, ROAD_WIDTH[kind] ?? 3);
    if (!s) continue;
    g.strokeStyle = s[0];
    g.lineWidth = s[1] * 2;
    g.beginPath();
    trace(g, line);
    g.stroke();
  }
}

/** One channel of a drawn sheet as a 0..255 lookup in metres. */
function lookup(g: CanvasRenderingContext2D, S: number) {
  const n = g.canvas.width;
  const { data } = g.getImageData(0, 0, n, n);
  const cell = (v: number) => clamp(Math.floor((v / S + 0.5) * n), 0, n - 1);
  return (x: number, z: number) => data[(cell(z) * n + cell(x)) * 4] ?? 0;
}

function texture(g: CanvasRenderingContext2D, colour = false) {
  const t = new CanvasTexture(g.canvas);
  if (colour) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function drawMaps(m: CityModel, size: number) {
  const { S } = m;
  const colour = sheet(S, size, "#6d6a66");
  fill(colour, m.green, "#4c5a38");
  fill(colour, m.wood, "#34452a");
  fill(colour, m.piers, "#77736c");
  strokes(colour, m.roads, (kind, w) => (kind === "path" ? null : ["#3c3c40", w]));

  const glow = sheet(S, size, "#000");
  glow.globalCompositeOperation = "lighter";
  strokes(glow, m.roads, (_, w) => (w >= 7 ? ["rgba(255,132,44,.09)", w * 3.2] : null));
  strokes(glow, m.roads, (kind, w) => {
    if (kind === "path") return ["rgba(255,190,120,.08)", 2];
    const [g, b] = w > 10 ? [164, 84] : [150, 72];
    return [`rgba(255,${g},${b},${w > 6 ? 0.42 : 0.18})`, w * 0.8];
  });

  const water = sheet(S, 2048, "#000");
  fill(water, m.water, "#fff");
  fill(water, m.piers, "#000");
  const wet = lookup(water, S);

  const trees = sheet(S, 1024, "#000");
  fill(trees, m.wood, "#fff");
  fill(trees, m.green, "#555");

  return {
    colour: texture(colour, true),
    glow: texture(glow, true),
    water: texture(water),
    isWater: (x: number, z: number) => wet(x, z) > 127,
    /** How thickly trees stand here, 0..255. Drawn from parks and woods, not single trees. */
    trees: lookup(trees, S),
  };
}
