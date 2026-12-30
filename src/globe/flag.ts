// The flag painted on the country where the story happened, with its border and the point.
//
// Drawn as a thin sheet on the ground, after the globe and before every pin, label and route.
// A screen pass (PostProcessStage) would come after those and paint over them: Cesium runs
// post-processing last and its translucency composite resets alpha, so a pass can't tell a pin
// from the ground. The shading is the design lead's: the flag's own colour, with the hills of
// the NASA picture underneath showing as light and shade, and the air at the Earth's edge on top.
//
// What gets a flag, when, and how strong it is: src/scene/flag.ts (pure). Here: fetch and draw.
import type * as CesiumNS from "cesium";
import {
  arrivalTime,
  type BorderPath,
  borderPaths,
  dataSpans,
  drawnBorder,
  FlagShape,
  fitDistance,
  flagLook,
  isGrave,
  openingTime,
  POUR_EDGE,
  POUR_OVERRUN,
  partFor,
  placeInShape,
  pourReach,
  type TileGrid,
  tilesFor,
} from "@/scene/flag";
import { countryName } from "@/scene/geo";
import { type Country, type LayerData, ms, type Scene } from "@/scene/schema";
import { BLUE_MARBLE_RELIEF, gibsTemplate, STATIC_DATES } from "./gibs";

type Cesium = typeof CesiumNS;

export interface CountryFlag {
  /** True while this marks the place, so the radar rings and the reticle stay away. */
  marks: () => boolean;
  /** False while its files are on their way: a clip's frame then waits, as it does for tiles. */
  settled: () => boolean;
  update: (t: number) => void;
  destroy: () => void;
}

const VOID = "#08090b";
const MOON = "#f4f5f2";

const GROUND = /* glsl */ `
uniform sampler2D flag;
uniform sampler2D small;
uniform sampler2D relief;
uniform sampler2D mean;
uniform vec4 box;
uniform vec4 tiles;
uniform float strength;
uniform float pour;    // how far the flag has run, 0..1
uniform vec3 origin;   // the story's place: lon, lat, and the farthest land in degrees

// Average of four points in the pixel, weighted by coverage so the empty outside adds no black.
vec4 paint(sampler2D tex, vec2 st, vec2 du, vec2 dv) {
  vec4 a = texture(tex, st + du + dv), b = texture(tex, st + du - dv);
  vec4 c = texture(tex, st - du + dv), d = texture(tex, st - du - dv);
  float w = a.a + b.a + c.a + d.a;
  return vec4((a.rgb * a.a + b.rgb * b.a + c.rgb * c.a + d.rgb * d.a) / max(w, .001), w * .25);
}
float light(vec3 c) { return dot(pow(c, vec3(2.2)), vec3(.3, .6, .1)); }

czm_material czm_getMaterial(czm_materialInput m) {
  czm_material o = czm_getDefaultMaterial(m);
  vec2 st = m.st, du = dFdx(st) * .25, dv = dFdy(st) * .25;
  // Seen small, the full picture would sparkle: go over to the quarter-size one.
  float per = length(fwidth(st) * vec2(textureSize(flag, 0)));
  vec4 f = mix(paint(flag, st, du, dv), paint(small, st, du, dv), smoothstep(1.5, 4., per));
  vec3 c = pow(f.rgb, vec3(2.2));
  c = mix(vec3(dot(c, vec3(.3, .6, .1))), c, .9);  // paint on earth, not ink on paper

  // Hills and rivers show as light and shade, never as colour.
  float lon = mix(box.x, box.z, st.s), s = sin(radians(mix(box.y, box.w, st.t)));
  vec2 map = vec2(lon / 360. + .5, .5 - log((1. + s) / (1. - s)) / 12.5663706);
  vec2 g = (map - tiles.xy) / (tiles.zw - tiles.xy);
  g.y = 1. - g.y;
  vec2 gu = dFdx(g) * .25, gv = dFdy(g) * .25;
  float here = .25 * (light(texture(relief, g + gu + gv).rgb) + light(texture(relief, g + gu - gv).rgb)
    + light(texture(relief, g - gu + gv).rgb) + light(texture(relief, g - gu - gv).rgb));
  float hills = clamp(pow((here + .004) / (light(texture(mean, g).rgb) + .004), .95), .45, 1.4);

  vec3 n = normalize(m.normalEC), eye = normalize(m.positionToEyeEC);
  float up = dot(n, eye);
  float sun = smoothstep(-.1, .75, dot(n, czm_lightDirectionEC));
  c *= hills * (.42 + .58 * sun) * .66;
  // The air: thicker toward the Earth's edge, as on the ground around the flag.
  c = mix(c, vec3(.16, .34, .62) * (.35 + .65 * sun), .72 * pow(1. - max(up, 0.), 4.));

  // Poured out from the place (poured() in src/scene/flag.ts); hills and valleys fray its edge.
  vec2 way = vec2((lon - origin.x) * cos(radians(origin.y)), mix(box.y, box.w, st.t) - origin.y);
  float far = length(way) / origin.z + (hills - .95) * .1 * (1. - pour);
  float wet = 1. - smoothstep(-EDGE, 0., far - pour * OVERRUN);

  o.diffuse = c;
  o.alpha = f.a * strength * wet * smoothstep(0., .06, up);
  return o;
}`
  .replace("EDGE", POUR_EDGE.toFixed(3))
  .replace("OVERRUN", POUR_OVERRUN.toFixed(3));

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
};
/** A smaller copy, halved step by step so nothing is skipped. */
function shrink(source: HTMLCanvasElement, by: number): HTMLCanvasElement {
  let from = source;
  for (let k = 2; k <= by; k *= 2) {
    const { canvas, ctx } = canvasOf(from.width / 2, from.height / 2);
    ctx.drawImage(from, 0, 0, canvas.width, canvas.height);
    from = canvas;
  }
  return from;
}

async function image(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  signal.addEventListener("abort", () => {
    img.src = "";
  });
  await img.decode();
  return img;
}

/** The NASA relief under the country. The globe shows the same tiles, so most are cached. */
async function ground(grid: TileGrid, signal: AbortSignal): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = canvasOf(grid.xs.length * 256, grid.ys.length * 256);
  ctx.fillStyle = "#666";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const url = gibsTemplate(BLUE_MARBLE_RELIEF, STATIC_DATES.blueMarble).replace(
    "{z}",
    String(grid.z),
  );
  await Promise.all(
    grid.ys.flatMap((y, row) =>
      grid.xs.map(async (x, col) => {
        // A tile that doesn't come leaves its part of the flag smooth.
        const tile = await image(
          url.replace("{y}", String(y)).replace("{x}", String(x)),
          signal,
        ).catch(() => undefined);
        if (tile) ctx.drawImage(tile, col * 256, row * 256);
      }),
    ),
  );
  return canvas;
}

async function shapeOf(code: string, signal: AbortSignal): Promise<FlagShape> {
  const res = await fetch(`/geo/flags/${code}.json`, { signal });
  if (!res.ok) throw new Error(`${code}.json: ${res.status}`);
  return FlagShape.parse(await res.json());
}

/** Undefined when the film has no country to paint: at sea, in orbit, worldwide. */
export function createFlag(
  C: Cesium,
  scene: CesiumNS.Scene,
  film: Scene,
  layers: readonly LayerData[],
  countries: readonly Country[],
  still: boolean,
): CountryFlag | undefined {
  const spot = film.spotlight;
  const code = spot?.country;
  if (!spot || !code) return undefined;
  const known = countries.find((c) => c.code === code);
  const abort = new AbortController();
  const place = C.Cartesian3.fromDegrees(spot.lon, spot.lat, 6_000);
  const lines = scene.primitives.add(new C.PolylineCollection());
  const points = scene.primitives.add(new C.PointPrimitiveCollection());
  const labels = scene.primitives.add(new C.LabelCollection());
  const grave = isGrave(film);

  let border: {
    line: CesiumNS.Polyline;
    path: BorderPath;
    /** How much of it the line holds now, so its points change only while it is being drawn. */
    drawn: number;
    color: CesiumNS.Color;
    edge: CesiumNS.Color;
  }[] = [];
  let point: { dot: CesiumNS.PointPrimitive; name: CesiumNS.Label | undefined } | undefined;
  let state: "loading" | "drawn" | "none" = "loading";
  let sheet: { primitive: CesiumNS.Primitive; material: CesiumNS.Material } | undefined;
  let done = false;
  let names: string[] = [];
  let main: FlagShape["main"];

  const onGround = (flat: number[]) =>
    C.Cartesian3.fromDegreesArrayHeights(flat.flatMap((v, i) => (i % 2 ? [v, 2_000] : [v])));

  const load = async () => {
    let shape = await shapeOf(code, abort.signal);
    let file = code;
    if (!placeInShape(spot, shape)) {
      const part = partFor(spot, shape);
      if (!part) return; // Disputed ground, or not in that country at all: nothing is drawn.
      shape = await shapeOf(part, abort.signal);
      file = part;
      if (!placeInShape(spot, shape)) return;
    }
    const { box } = shape;
    if (shape.disputed || !box || !shape.main || lines.isDestroyed()) return;
    names = [shape.name, ...(known ? [known.name, countryName(known), ...known.aliases] : [])];
    main = shape.main;

    border = borderPaths(shape.rings, spot).map((path) => {
      const color = C.Color.fromCssColorString(MOON);
      const edge = C.Color.fromCssColorString(VOID);
      const line = lines.add({
        positions: onGround(path.points),
        width: grave ? 3.8 : 3.5,
        material: C.Material.fromType("PolylineOutline", {
          color,
          outlineColor: edge,
          outlineWidth: grave ? 2 : 2.1,
        }),
        show: false,
      });
      return { line, path, drawn: 1, color, edge };
    });
    // A story about the whole country has no point: its "place" is only where the name goes.
    const whole =
      (spot.label !== undefined && names.includes(spot.label)) ||
      (known !== undefined &&
        Math.hypot(known.label[0] - spot.lon, known.label[1] - spot.lat) < 0.05);
    if (!whole) {
      const dot = points.add({
        position: place,
        pixelSize: 9,
        color: C.Color.fromCssColorString(MOON),
        outlineColor: C.Color.fromCssColorString(VOID),
        outlineWidth: 3,
        show: false,
      });
      const name = spot.label
        ? labels.add({
            position: place,
            text: spot.label,
            font: `600 13px ${getComputedStyle(document.body).fontFamily || "sans-serif"}`,
            fillColor: C.Color.fromCssColorString(MOON),
            showBackground: true,
            backgroundColor: C.Color.fromCssColorString(VOID),
            backgroundPadding: new C.Cartesian2(8, 5),
            verticalOrigin: C.VerticalOrigin.CENTER,
            pixelOffset: new C.Cartesian2(14, 0),
            // On top of a nearer stretch of border; still hidden once it is behind the Earth.
            disableDepthTestDistance: 5_000_000,
            show: false,
          })
        : undefined;
      point = { dot, name };
    }
    state = "drawn";
    if (grave || shape.none) return;

    const [picture, hills] = await Promise.all([
      image(`/geo/flags/${file}.webp`, abort.signal),
      ground(tilesFor(box), abort.signal),
    ]);
    if (lines.isDestroyed()) return;
    const { canvas, ctx } = canvasOf(picture.width, picture.height);
    ctx.drawImage(picture, 0, 0);
    const material = new C.Material({
      translucent: false,
      fabric: {
        uniforms: {
          flag: canvas,
          small: shrink(canvas, 4),
          relief: hills,
          mean: shrink(hills, 32),
          box: new C.Cartesian4(...box),
          tiles: new C.Cartesian4(...tilesFor(box).rect),
          strength: 0,
          pour: 0,
          origin: new C.Cartesian3(
            spot.lon + Math.round(((box[0] + box[2]) / 2 - spot.lon) / 360) * 360,
            spot.lat,
            Math.max(0.01, pourReach(shape.rings, spot)),
          ),
        },
        source: GROUND,
      },
    });
    const turn = (lon: number) => C.Math.toRadians(((((lon + 180) % 360) + 360) % 360) - 180);
    const primitive = new C.Primitive({
      geometryInstances: new C.GeometryInstance({
        geometry: new C.RectangleGeometry({
          rectangle: new C.Rectangle(
            turn(box[0]),
            C.Math.toRadians(box[1]),
            turn(box[2]),
            C.Math.toRadians(box[3]),
          ),
          granularity: C.Math.toRadians(1),
          vertexFormat: C.EllipsoidSurfaceAppearance.VERTEX_FORMAT,
        }),
      }),
      appearance: new C.EllipsoidSurfaceAppearance({
        flat: true,
        translucent: false,
        material,
        // Drawn with the solid things, so right after the globe; blended onto it, never hidden
        // by it (hills would poke through), and invisible to everything drawn later.
        renderState: {
          depthTest: { enabled: false },
          depthMask: false,
          blending: C.BlendingState.ALPHA_BLEND,
        },
      }),
      asynchronous: false,
    });
    scene.primitives.add(primitive, 0);
    sheet = { primitive, material };
  };
  // Nothing waits for the flag: a film without its files plays on, with a border or without.
  const start = () => {
    load()
      .catch((error: unknown) => {
        if (!abort.signal.aborted) console.warn("Earthlog: no flag for this film.", error);
      })
      .finally(() => {
        done = true;
        if (state === "loading") state = "none";
      });
  };
  // A film's own pin on the same spot brings its own name: one name is enough.
  const pinned = layers.flatMap((l, i) => {
    const near = (p: { lon: number; lat: number }) =>
      Math.hypot(p.lon - spot.lon, p.lat - spot.lat) < 0.3;
    if (l.kind !== "places" || !l.places.some((p) => near(p) && !p.quiet)) return [];
    const { from, until } = film.layers[i] ?? {};
    return [
      {
        from: from ? ms(from) : Number.NEGATIVE_INFINITY,
        until: until ? ms(until) : Number.POSITIVE_INFINITY,
      },
    ];
  });
  // Only after the globe's first frame, so it never competes with it.
  const once = scene.postRender.addEventListener(() => {
    once();
    start();
  });

  let fit = 0;
  let aspect = 0;
  let arrival = 0;
  let opening = 0;
  let busy: ReturnType<typeof dataSpans> = [];
  return {
    marks: () => state !== "none",
    settled: () => done,
    update: (t) => {
      if (!main) return;
      const now = scene.canvas.clientWidth / Math.max(1, scene.canvas.clientHeight);
      if (now !== aspect) {
        aspect = now;
        fit = fitDistance(main, aspect);
        arrival = arrivalTime(film, fit);
        busy = dataSpans(layers, film.layers, names);
        opening = openingTime(film, arrival, fit, busy);
      }
      const distance = C.Cartesian3.distance(scene.camera.positionWC, place);
      const look = flagLook({ t, arrival, opening, distance, fit, busy, grave, still });
      // Seen from far away the country is a few dozen pixels: a thick line would eat it.
      const thin = Math.min(1, Math.max(0.55, (3.5 * fit) / distance));
      // While it is drawn the line is a little stronger: light, settling into a border.
      const light = 1 + 0.6 * (1 - look.pour) * (grave ? 0 : 1);
      for (const b of border) {
        if (look.draw !== b.drawn && look.border > 0) {
          const flat = drawnBorder(b.path, look.draw);
          if (flat.length >= 4) b.line.positions = onGround(flat);
          b.drawn = look.draw;
        }
        b.line.width = (grave ? 3.8 : 3.5) * thin * light;
        b.line.show = look.border > 0 && look.draw > (look.draw < 1 ? b.path.start : 0);
        b.color.alpha = 0.92 * look.border;
        b.edge.alpha = 0.5 * look.border;
        b.line.material.uniforms.color = b.color;
        b.line.material.uniforms.outlineColor = b.edge;
      }
      if (point) {
        const { dot, name } = point;
        dot.show = look.point > 0;
        dot.color = C.Color.fromAlpha(dot.color, look.point);
        dot.outlineColor = C.Color.fromAlpha(dot.outlineColor, 0.9 * look.point);
        if (name) {
          name.show = look.point > 0 && !pinned.some((p) => t >= p.from && t < p.until);
          name.fillColor = C.Color.fromAlpha(name.fillColor, look.point);
          name.backgroundColor = C.Color.fromAlpha(name.backgroundColor, look.point);
        }
      }
      if (sheet) {
        sheet.material.uniforms.strength = 0.9 * look.flag;
        sheet.material.uniforms.pour = look.pour;
        // One invisible frame first, so the shader is ready before the flag is needed.
        sheet.primitive.show = look.flag > 0 || !sheet.primitive.ready;
      }
    },
    destroy: () => {
      once();
      abort.abort();
      if (sheet) {
        scene.primitives.remove(sheet.primitive);
        sheet.material.destroy();
      }
      scene.primitives.remove(lines);
      scene.primitives.remove(points);
      scene.primitives.remove(labels);
    },
  };
}
