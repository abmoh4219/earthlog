// The ground of a place: streets, water and parks painted on one picture, and a second picture
// that says where lamps shine and where water is.
import { clamp } from "./maths.ts";
import type { PlaceArea, PlaceModel, PlaceWay } from "./place-model.ts";

/** Pixels along one side. The marks need half of it. */
const COLOUR_SIZE = 2560;
const MARKS_SIZE = COLOUR_SIZE / 2;

const SAND = "#b9a98a";
const RAIL = "#6d675f";
/** Drawn widths in metres, not surveyed ones. */
const WIDTH: Record<string, number> = {
  motorway: 20,
  trunk: 17,
  primary: 15,
  secondary: 12,
  tertiary: 10,
  minor: 7,
  service: 4,
};
const widthOf = (kind: string) => WIDTH[kind] ?? 5;
const RUNWAY = { width: 48, colour: "#4a4b4d", line: "#e9e9e4", lineWidth: 1.2, dash: [30, 22] };
const TAXIWAY = { width: 23, colour: "#77787a", line: "#c9a227", lineWidth: 0.7, dash: [] };

/** Points at even steps along a line, with the direction there. */
export function* stepsAlong(line: readonly number[], step: number) {
  let left = 0;
  for (let i = 2; i + 1 < line.length; i += 2) {
    const [ax = 0, az = 0, bx = 0, bz = 0] = line.slice(i - 2, i + 2).map((v) => v / 2);
    const length = Math.hypot(bx - ax, bz - az);
    if (length === 0) continue;
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
    for (; left < length; left += step) yield { x: ax + dx * left, z: az + dz * left, dx, dz };
    left -= length;
  }
}

export interface GroundLook {
  land: string;
  green: string;
  wood: string;
  water: string;
  road: string;
  edge: string;
}

/** A finished square picture as plain pixels: the graphics card takes those without converting. */
export interface Picture {
  size: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

type Sheet = HTMLCanvasElement | OffscreenCanvas;
type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Painted by the processor: the graphics card is busy with the page. */
const BY_PROCESSOR: CanvasRenderingContext2DSettings = { willReadFrequently: true };

/** An empty square picture, on the page or in a worker. */
function blank(size: number): { canvas: Sheet; pen: Pen } {
  let canvas: Sheet;
  let pen: Pen | null;
  if (typeof document === "undefined") {
    canvas = new OffscreenCanvas(size, size);
    const made = canvas.getContext("2d", BY_PROCESSOR);
    pen = made instanceof OffscreenCanvasRenderingContext2D ? made : null;
  } else {
    canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    pen = canvas.getContext("2d", BY_PROCESSOR);
  }
  if (!pen) throw new Error("no 2D canvas");
  return { canvas, pen };
}

function sheet(size: number, side: number) {
  const { pen } = blank(size);
  // From here on everything is in metres from the middle.
  const scale = size / side;
  pen.setTransform(scale, 0, 0, scale, size / 2, size / 2);
  return pen;
}

const finish = (pen: Pen, size: number): Picture => ({
  size,
  pixels: pen.getImageData(0, 0, size, size).data,
});

function trace(pen: Pen, lines: readonly (readonly number[])[]) {
  pen.beginPath();
  for (const line of lines)
    for (let i = 0; i + 1 < line.length; i += 2) {
      const [x, z] = [(line[i] ?? 0) / 2, (line[i + 1] ?? 0) / 2];
      if (i === 0) pen.moveTo(x, z);
      else pen.lineTo(x, z);
    }
}

function fill(pen: Pen, areas: readonly PlaceArea[], colour: string) {
  pen.fillStyle = colour;
  for (const area of areas) {
    trace(pen, area);
    pen.fill("evenodd");
  }
}

function stroke(pen: Pen, line: readonly number[], colour: string, width: number) {
  trace(pen, [line]);
  pen.strokeStyle = colour;
  pen.lineWidth = width;
  pen.stroke();
}

export function paintColours(model: PlaceModel, look: GroundLook): Picture {
  const pen = sheet(COLOUR_SIZE, model.S);
  pen.fillStyle = look.land;
  pen.fillRect(-model.S / 2, -model.S / 2, model.S, model.S);
  fill(pen, model.sand, SAND);
  fill(pen, model.green, look.green);
  fill(pen, model.wood, look.wood);
  fill(pen, model.water, look.water);
  pen.lineCap = "round";
  pen.lineJoin = "round";
  for (const [, , line] of model.rails) stroke(pen, line, RAIL, 4);
  // All the kerbs first, so that no kerb crosses a street at a junction.
  for (const [kind, , line] of model.roads)
    if (widthOf(kind) > 6) stroke(pen, line, look.edge, widthOf(kind) + 5);
  for (const [kind, , line] of model.roads) stroke(pen, line, look.road, widthOf(kind));
  pen.lineCap = "butt";
  // Taxiways first: a runway's own markings run through where they cross.
  const order = (way: PlaceWay) => (way[0] === "runway" ? 1 : 0);
  for (const [kind, , line] of [...model.runways].sort((a, b) => order(a) - order(b))) {
    const style = kind === "runway" ? RUNWAY : TAXIWAY;
    stroke(pen, line, style.colour, style.width);
    pen.setLineDash(style.dash);
    stroke(pen, line, style.line, style.lineWidth);
    pen.setLineDash([]);
  }
  return finish(pen, COLOUR_SIZE);
}

/** A round spot of lamplight, drawn once and copied to every lamp. */
function lampSpot(strength: string): Sheet {
  const size = 32;
  const { canvas, pen } = blank(size);
  const light = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  light.addColorStop(0, strength);
  light.addColorStop(0.35, "#460000");
  light.addColorStop(1, "#000");
  pen.fillStyle = light;
  pen.fillRect(0, 0, size, size);
  return canvas;
}

/** Red: street lamps. Green: runway and taxiway lights. Blue: water. */
export function paintMarks(model: PlaceModel): Picture {
  const pen = sheet(MARKS_SIZE, model.S);
  pen.fillStyle = "#000";
  pen.fillRect(-model.S / 2, -model.S / 2, model.S, model.S);
  fill(pen, model.water, "#00f");
  pen.globalCompositeOperation = "lighter";
  const [big, small] = [lampSpot("#f00"), lampSpot("#a00")];
  for (const [kind, , line] of model.roads) {
    const width = widthOf(kind);
    if (width < 7) continue;
    const main = width > 9;
    const reach = main ? 13 : 8;
    for (const { x, z } of stepsAlong(line, main ? 34 : 42))
      pen.drawImage(main ? big : small, x - reach, z - reach, reach * 2, reach * 2);
  }
  // Drawn far apart and larger than life: real edge lights would be too small to see.
  const pixel = model.S / MARKS_SIZE;
  for (const [kind, , line] of model.runways) {
    const runway = kind === "runway";
    const off = runway ? 27 : 13;
    pen.fillStyle = runway ? "#ff0" : "#0f0";
    for (const { x, z, dx, dz } of stepsAlong(line, runway ? 32 : 26))
      for (const side of [-off, off]) {
        pen.beginPath();
        pen.arc(x - dz * side, z + dx * side, clamp(runway ? 1.5 : 1.1, 1, 2) * pixel, 0, 7);
        pen.fill();
      }
  }
  return finish(pen, MARKS_SIZE);
}
