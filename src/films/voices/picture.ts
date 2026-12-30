// Every country that spoke lights up in its own flag. A pure function of film time.
import {
  AdditiveBlending,
  DoubleSide,
  LineSegments,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";
import { loadData } from "../load";
import { clamp, mix, must, smooth } from "../math";
import { createStage } from "../stage";
import type { Hand, MakePicture, Tag } from "../types";
import { VOICES_URL, VoicesData } from "./data";
import { type Direction, direct } from "./direction";
import { type Bend, bend, RAD, unpackLand } from "./geometry";
import { bodyGeometry, countryTables, landGeometry, ringGeometry } from "./meshes";
import { BODY, LAND, RINGS } from "./shaders";

/** The camera glides along the great circle and pulls back a little on the way. */
function cameraPath(plan: Direction) {
  const keys = plan.path.map(({ t, view: [lon, lat, r] }) => ({
    t,
    r,
    dir: new Vector3(
      Math.cos(lat * RAD) * Math.sin(lon * RAD),
      Math.sin(lat * RAD),
      Math.cos(lat * RAD) * Math.cos(lon * RAD),
    ),
  }));
  const v = new Vector3();
  return (t: number) => {
    const i = clamp(
      keys.findLastIndex((k) => k.t <= t),
      0,
      keys.length - 2,
    );
    const a = must(keys[i]);
    const b = must(keys[i + 1]);
    const gap = b.t - a.t;
    const e = smooth(Math.max(0, 1 - 3.4 / gap), 1, clamp((t - a.t) / gap, 0, 1));
    const angle = a.dir.angleTo(b.dir);
    if (angle < 1e-4) v.copy(b.dir);
    else
      v.copy(a.dir)
        .multiplyScalar(Math.sin((1 - e) * angle))
        .addScaledVector(b.dir, Math.sin(e * angle))
        .normalize();
    return {
      lon: Math.atan2(v.x, v.z) / RAD,
      lat: Math.asin(clamp(v.y, -1, 1)) / RAD,
      r: mix(a.r, b.r, e) + 0.42 * Math.sin(e * Math.PI) * Math.min(1, angle),
    };
  };
}

export const makePicture: MakePicture = async (canvas, scenes) => {
  const data = await loadData(VOICES_URL, VoicesData);
  const plan = direct(scenes, data.said);
  const byId = (id: string) =>
    must(
      scenes.find((s) => s.id === id),
      id,
    );
  const map = byId("map");
  const mapEnd = map.t + map.d;
  const answers = byId("americas").t;
  const stage = createStage(canvas, {
    fov: 36,
    near: 0.01,
    far: 100,
    exposure: 1.15,
    bloom: { strength: 0.22, radius: 0.7, threshold: 0.42 },
  });
  const { camera, scene, size } = stage;

  const { tS, tG } = countryTables(data, plan, map.key?.map((k) => k.color) ?? []);
  const uniforms = {
    tS: { value: tS },
    tG: { value: tG },
    uT: { value: 0 },
    uK: { value: 1 },
    uM: { value: 0 },
    uL0: { value: 0 },
    uG: { value: 0 },
    uPx: { value: 1 },
    uWake: { value: 0 },
  };
  const land = unpackLand(data);
  const landMaterial = new ShaderMaterial({ ...LAND, uniforms, transparent: true });
  const bodyMaterial = new ShaderMaterial({ ...BODY, uniforms, side: DoubleSide });
  const ringMaterial = new ShaderMaterial({
    ...RINGS,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  for (const m of [
    new Points(landGeometry(land, data.codes, plan), landMaterial),
    new Mesh(bodyGeometry(), bodyMaterial),
    new LineSegments(ringGeometry(plan), ringMaterial),
  ]) {
    m.frustumCulled = false;
    scene.add(m);
  }

  const cameraAt = cameraPath(plan);
  const sheet: Bend = { k: 1, m: 0, l0: 0 };
  const listed = new Set(data.said.map((s) => s.code));
  const ground = (at: readonly [number, number], h: number) =>
    bend(at[0] * RAD, at[1] * RAD, h, sheet);
  const tags: Tag[] = plan.names.map(({ scene: id, code, from, to }) => {
    const p = must(plan.places.get(code), code);
    return {
      id: `${id}-${code}`,
      text: p.name,
      at: () => ground(p.at, 0.03),
      from,
      to,
      ...(listed.has(code) ? { pick: code } : {}),
    };
  });

  const draw = (t: number, hand: Hand) => {
    const wide = size.w > size.h;
    // How far the globe has been unrolled, and the colours changed from flags to groups.
    const flat = smooth(map.t, map.t + 4.6, t) * (1 - smooth(mapEnd - 0.8, mapEnd + 3, t));
    sheet.k = uniforms.uK.value = 1 - flat;
    sheet.m = uniforms.uM.value =
      smooth(map.t, map.t + 4, t) * (1 - smooth(mapEnd - 0.2, mapEnd + 3, t));
    uniforms.uG.value = smooth(map.t + 2.4, map.t + 5, t) * (1 - smooth(mapEnd - 1.4, mapEnd, t));
    uniforms.uT.value = t;
    uniforms.uWake.value = smooth(0, 1.6, t);

    const at = cameraAt(t);
    const lon = at.lon + Math.sin(t * 0.21) * 4.2 * (1 - flat) + (hand.x / RAD) * 0.6;
    sheet.l0 = uniforms.uL0.value = lon * RAD;
    const flatDistance = (wide ? 5.6 : 6.6) - Math.max(0, t - map.t - 5) * 0.02;
    const distance = mix(at.r * (wide ? 1 : 1.42), flatDistance, flat);
    // Closer than this and the camera would be under the ground.
    const reach = Math.max(1.25, distance * hand.zoom);
    const lat = clamp(at.lat * (1 - flat) + (hand.y / RAD) * 0.6, -80, 80) * RAD;
    // On a phone the flat map is wider than the screen: pass slowly from west to east.
    const pan = wide ? 0 : flat * mix(-1.75, 1.75, smooth(map.t + 4.2, mapEnd - 1.4, t));
    camera.position.set(pan, Math.sin(lat) * reach, Math.cos(lat) * reach);
    camera.lookAt(pan, 0, 0);
    stage.shift(wide ? 0.13 * (1 - flat) : 0, (wide ? 0.05 : 0.1) + flat * 0.02);
    stage.render();
  };

  /** On the globe's far side: the ground there faces away from the camera. */
  const hidden = (p: readonly [number, number, number]) => {
    const { x, y, z } = camera.position;
    return sheet.k > 0.5 && p[0] * x + p[1] * y + p[2] * z < 1;
  };

  return {
    tags,
    draw,
    resize(w, h, dpr) {
      stage.resize(w, h, dpr);
      uniforms.uPx.value = (dpr * (w > h ? h : h * 0.98)) / 900;
    },
    project: stage.project,
    /** The listed country under a tap, by its own points of land, on globe or map. */
    pick(x, y) {
      let best = 14 ** 2;
      let code: string | undefined;
      for (let i = 0; i < land.count; i++) {
        const p = bend(land.ll[i * 2] ?? 0, land.ll[i * 2 + 1] ?? 0, 0, sheet);
        if (hidden(p)) continue;
        const [px, py] = stage.project(p);
        const d = (px - x) ** 2 + (py - y) ** 2;
        if (d >= best) continue;
        best = d;
        code = data.codes[land.owner[i] ?? 0];
      }
      if (code && listed.has(code)) return code;
      // Small islands have few points of land, or none: their own place counts as well.
      return data.said.find((s) => {
        const p = ground(s.at, 0);
        const [px, py] = stage.project(p);
        return !hidden(p) && Math.hypot(px - x, py - y) < 14;
      })?.code;
    },
    count(t) {
      const n = plan.order.filter((x) => x <= t).length;
      return {
        value: n ? String(n) : "",
        text: n === 1 ? "country has spoken" : "countries have spoken",
        opacity: smooth(answers + 1, answers + 1.6, t) * (1 - smooth(map.t - 0.4, map.t + 0.4, t)),
      };
    },
    dispose: stage.dispose,
  };
};
