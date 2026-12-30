// A row of lava fountains, each at its measured height, on the real ground at night. Like the
// city, `draw` shows one moment and remembers nothing about the film.
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Line,
  LineBasicMaterial,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import type { Fountains } from "../scene/schema.ts";
import { frameFor, type Pose, through } from "./direction.ts";
import {
  CRATER_FRAGMENT,
  CRATER_VERTEX,
  DROPS_FRAGMENT,
  dropsVertex,
  NIGHT_FRAGMENT,
  NIGHT_VERTEX,
  SMOKE_FRAGMENT,
  SMOKE_VERTEX,
  SPANS,
} from "./fountain-shaders.ts";
import {
  DYING,
  type FountainCue,
  type FountainModel,
  litSpans,
  momentAt,
  rowLevel,
  rowX,
  tallest,
} from "./fountains.ts";
import { clamp, groundAt, seeded } from "./model.ts";
import { createStage, type World, type WorldLabel } from "./stage.ts";

/** Drops of lava for each fountain, and for the newest one, which is seen close. */
const DROPS = 3400;
const DROPS_LAST = 26_000;
const NEVER = 1e6;

type Place = [x: number, up: number, z: number];

/**
 * The camera's line past the row: one shot for each cue. Pure maths, tested in
 * test/fountains.test.ts. x to the east, z to the south, `up` in metres over the row's level.
 */
export function volcanoPose(
  cues: readonly FountainCue[],
  length: number,
  row: Fountains["row"],
  gap: number,
  aspect: number,
  still = false,
): (seconds: number) => { eye: Place; look: Place } {
  const narrow = aspect < 1;
  const x = (i: number) => rowX(i, row.length, gap);
  const keys: { at: number; eye: Place; look: Place }[] = [];
  const add = (at: number, eye: Place, look: Place) => keys.push({ at, eye, look });
  const newest = row.length - 1;
  const half = -x(0);
  if (still) {
    // The whole row; a phone turned upright sees its later, taller half.
    const middle = narrow ? half * 0.45 : 0;
    const one = { eye: [middle, 420, 2450] as Place, look: [middle, 170, 0] as Place };
    return () => one;
  }
  // Down into the dark crater, toward the first one.
  add(0, [x(0) - 170, 260, 1250], [x(0), 90, 0]);
  cues.forEach((cue, i) => {
    const end = cues[i + 1]?.at ?? length;
    const long = end - cue.at;
    if (cue.show === "play") {
      const tall = Math.max(...row.slice(cue.first, cue.last + 1).map((f) => f.metres));
      if (cue.first === cue.last) {
        // One alone: low and close, moving round it.
        const back = Math.max(330, tall * (narrow ? 2.5 : 2.3));
        // Always on to the right, from one to the next: turning back would stop the camera dead.
        const [here, there] = cue.first === 0 ? [-230, 120] : [120, 300];
        add(cue.at + 0.6, [x(cue.first) + here, 46, back], [x(cue.first), tall * 0.5, 0]);
        add(
          cue.at + long * 0.97,
          [x(cue.first) + there, 90, back * 0.86],
          [x(cue.first), tall * 0.52, 0],
        );
      } else if (narrow) {
        // Upright screens travel along the row with the fountains as they start.
        const run = cue.until - cue.at;
        add(
          cue.at + run * 0.3,
          [x(cue.first) + half * 0.3, 300, 1250],
          [x(cue.first) + half * 0.45, 130, 0],
        );
        add(
          cue.at + run,
          [x(cue.last) - half * 0.55, 460, 2100],
          [x(cue.last) - half * 0.4, 190, 0],
        );
        // On to the right, past the look point: turning back here would stop the camera dead.
        add(end - 0.4, [half * 0.55, 360, 1750], [half * 0.22, 200, 0]);
      } else {
        add(cue.at + (cue.until - cue.at) * 0.55, [-half * 0.3, 330, 2050], [-half * 0.12, 140, 0]);
        add(cue.until, [-half * 0.02, 430, 2450], [0, 150, 0]);
        add(end - 0.6, [half * 0.2, 400, 2250], [half * 0.08, 170, 0]);
      }
    } else if (cue.show === "measure") {
      const { metres = 0 } = row[cue.index] ?? {};
      const back = metres * (narrow ? 2.6 : 2.15);
      add(
        cue.at + 2.6,
        [x(cue.index) + 330, metres * 0.36, back * 1.05],
        [x(cue.index) - (narrow ? 0 : 90), metres * 0.48, 0],
      );
      add(
        cue.until - 0.8,
        [x(cue.index) + 90, metres * 0.6, back],
        [x(cue.index) - (narrow ? 0 : 70), metres * 0.5, 0],
      );
    } else if (cue.show === "last") {
      const { metres = 0 } = row[cue.index] ?? {};
      const at = x(cue.index);
      const back = metres * (narrow ? 3.6 : 3);
      add(cue.at + 2.6, [at - 240, 70, back], [at - (narrow ? 0 : 120), metres * 0.52, 0]);
      add(
        cue.at + long * 0.55,
        [at - 90, 120, back * 0.92],
        [at - (narrow ? 0 : 90), metres * 0.46, 0],
      );
      add(cue.at + long * 0.95, [at + 20, 330, back * 1.12], [at - 40, metres * 0.12, 40]);
    } else if (cue.show === "stop" && end === length)
      // Up and away over the embers.
      add(length, [x(newest) - 60, 640, 1150], [x(newest) - 60, 10, 60]);
  });
  keys.sort((a, b) => a.at - b.at);
  const times = keys.map((k) => k.at);
  const line = (of: "eye" | "look", t: number): Place => {
    const one = (i: 0 | 1 | 2) =>
      through(
        times,
        keys.map((k) => k[of][i]),
        t,
      );
    return [one(0), one(1), one(2)];
  };
  return (seconds) => {
    const t = clamp(seconds, 0, length);
    return { eye: line("eye", t), look: line("look", t) };
  };
}

export interface VolcanoOptions {
  model: FountainModel;
  fountains: Fountains;
  cues: readonly FountainCue[];
  /** Seconds. */
  length: number;
  still: boolean;
}

export function createVolcano(canvas: HTMLCanvasElement, options: VolcanoOptions): World {
  const { model, cues, length, still } = options;
  const { row, steps } = options.fountains;
  const { S, G, h } = model;
  const count = row.length;
  const x = (i: number) => rowX(i, count, model.row.gap);
  const z = model.row.z;
  const level = rowLevel(model, count);
  const spans = litSpans(cues, count);
  const top = tallest(row);
  const newest = count - 1;

  let pose: ReturnType<typeof volcanoPose> | undefined;
  const stage = createStage({
    canvas,
    exposure: 1,
    samples: 2,
    bloom: { strength: 0.34, radius: 0.5, threshold: 0.7 },
    onSize(aspect, px) {
      shared.uPixel.value = px;
      camera.fov = frameFor(aspect).fov;
      camera.updateProjectionMatrix();
      pose = volcanoPose(cues, length, row, model.row.gap, aspect, still);
    },
  });
  const { scene, camera } = stage;
  const shared = {
    uTime: { value: 0 },
    uPixel: { value: 1 },
    uMeasure: { value: 0 },
    uMeasured: { value: top },
    uSpread: { value: 0 },
    uHot: { value: 0 },
    uGlow: { value: new Vector3() },
    uLevel: { value: level },
    uRow: { value: z },
    uLast: { value: x(newest) },
  };

  const land = new PlaneGeometry(S, S, G - 1, G - 1).rotateX(-Math.PI / 2);
  const landAt = land.getAttribute("position");
  h.forEach((y, i) => {
    landAt.setY(i, y);
  });
  land.computeVertexNormals();
  scene.add(
    new Mesh(
      land,
      new ShaderMaterial({
        uniforms: shared,
        vertexShader: CRATER_VERTEX,
        fragmentShader: CRATER_FRAGMENT,
      }),
    ),
  );
  const sky = new Mesh(
    new SphereGeometry(40_000, 32, 20),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: shared,
      vertexShader: NIGHT_VERTEX,
      fragmentShader: NIGHT_FRAGMENT,
    }),
  );
  sky.renderOrder = -2;
  scene.add(sky);

  // Drops of lava.
  {
    const n = DROPS * (count - 1) + DROPS_LAST;
    const position = new Float32Array(n * 3);
    const jet = new Float32Array(n * 4);
    const from = new Float32Array(n * 3).fill(NEVER);
    const until = new Float32Array(n * 3).fill(NEVER);
    const random = seeded(5);
    let k = 0;
    row.forEach((f, i) => {
      const big = i === newest;
      for (let j = big ? DROPS_LAST : DROPS; j > 0; j--, k++) {
        position.set([x(i), level, z], k * 3);
        jet.set([f.metres, i, random(), big ? 1 : 0], k * 4);
        spans[i]?.slice(0, SPANS).forEach((s, w) => {
          // Reduced motion shows the finished row: every one has always been playing.
          from[k * 3 + w] = still ? -NEVER : s.from;
          until[k * 3 + w] = still ? NEVER : Math.min(NEVER, s.until);
        });
      }
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    g.setAttribute("aJet", new BufferAttribute(jet, 4));
    g.setAttribute("aFrom", new BufferAttribute(from, 3));
    g.setAttribute("aUntil", new BufferAttribute(until, 3));
    const drops = new Points(
      g,
      new ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: dropsVertex(DYING),
        fragmentShader: DROPS_FRAGMENT,
      }),
    );
    drops.frustumCulled = false;
    scene.add(drops);
  }
  {
    const random = seeded(9);
    const g = new BufferGeometry();
    const at = Float32Array.from({ length: 480 * 3 }, random);
    g.setAttribute("position", new BufferAttribute(at, 3));
    const smoke = new Points(
      g,
      new ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        vertexShader: SMOKE_VERTEX,
        fragmentShader: SMOKE_FRAGMENT,
      }),
    );
    smoke.frustumCulled = false;
    scene.add(smoke);
  }

  const measured = steps.find((s) => s.show === "measure");
  const line = measured?.show === "measure" ? measured.line : undefined;
  const thin = new LineBasicMaterial({ color: "#cfd6e6", transparent: true, opacity: 0 });
  if (line) {
    const ends = [x(0) - 120, x(newest) + 160].map((e) => new Vector3(e, level + line.metres, z));
    scene.add(new Line(new BufferGeometry().setFromPoints(ends), thin));
  }
  stage.resize();

  const eye = new Vector3();
  const look = new Vector3();
  const at = new Vector3();
  const day = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });

  return {
    draw(seconds, cover, moving, hand) {
      const m = momentAt(seconds, cues, count, still);
      stage.govern(
        cues.findLastIndex((c) => c.at <= seconds),
        moving,
      );
      // A still picture needs drops in the air, not at the start of their flight.
      shared.uTime.value = still ? 100 : seconds;
      shared.uMeasure.value = m.measure;
      if (m.measured >= 0) shared.uMeasured.value = m.measured;
      shared.uSpread.value = m.spread;
      shared.uHot.value = m.hot;
      const { first, last, strength } = m.glow;
      // The newest one has a light of its own.
      const right = Math.min(last, newest - 1);
      const dim = 1 - 0.68 * Math.max(m.measure, m.spread);
      shared.uGlow.value.set(x(Math.max(0, first)), x(Math.max(0, right)), strength * dim);
      thin.opacity = 0.75 * m.measure;
      const p = pose?.(seconds);
      if (p) {
        eye.set(p.eye[0], level + p.eye[1], z + p.eye[2]);
        eye.y = Math.max(eye.y, groundAt(model, eye.x, eye.z) + 22);
        look.set(p.look[0], level + p.look[1], z + p.look[2]);
        const shot: Pose = { eye, look, lean: 0 };
        stage.aim(shot, hand);
      }
      stage.render(cover, 1);
    },
    words(seconds) {
      const { current, measure } = momentAt(seconds, cues, count, still);
      const step = cues.findLastIndex((c) => c.at <= seconds);
      const labels: WorldLabel[] = [];
      const f = row[current];
      const room = 340;
      if (f) {
        const place = stage.see(at.set(x(current), level + f.metres + 16, z));
        labels.push({
          text: `Number ${f.n}, ${day(f.day)}`,
          sub: `${f.metres} metres`,
          color: "#ffb84d",
          ...place,
          metres: 0,
          room,
        });
      }
      if (line && measure > 0.5) {
        const beside = camera.aspect < 1 ? -95 : -330;
        const place = stage.see(at.set(x(current) + beside, level + line.metres + 5, z));
        labels.push({
          text: line.label,
          sub: `${line.metres} metres`,
          color: "#cfd6e6",
          ...place,
          room,
        });
      }
      return { key: `${current}|${labels.length}|${camera.aspect < 1}`, step, labels, opacity: 1 };
    },
    resize: stage.resize,
    dpr: stage.dpr,
    lost: stage.lost,
    destroy: stage.destroy,
  };
}
