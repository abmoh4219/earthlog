// The spotlight: what a story film draws on the globe to point at its subject (the country's
// flag and border are flag.ts).
//   - radar rings pulsing out from the focus point, and a radar sweep turning around it;
//   - a faint latitude/longitude grid that fades out as the camera dives in.
// Everything is driven by the scene clock (one clock), so it pauses and scrubs with the film.
import type * as CesiumNS from "cesium";
import type { Scene } from "@/scene/schema";

type Cesium = typeof CesiumNS;

export interface Spotlight {
  /** `radar`: false where the flag's own point marks the place. */
  update: (t: number, radar: boolean) => void;
  destroy: () => void;
}

const ACCENT = "#5ef2ff";
const START_MS = 2500;
const RING_PERIOD_MS = 3400;
const RING_MAX_M = 520_000;

export function createSpotlight(
  C: Cesium,
  scene: CesiumNS.Scene,
  spotlight: NonNullable<Scene["spotlight"]>,
  start: number,
): Spotlight {
  const accent = C.Color.fromCssColorString(ACCENT);
  const lines = scene.primitives.add(new C.PolylineCollection());

  // 1. Radar rings around the focus point.
  const center = C.Cartographic.fromDegrees(spotlight.lon, spotlight.lat);
  const ellipsoid = C.Ellipsoid.WGS84;
  /** The point `radius` metres from the focus along `bearing` (radians), on a great circle. */
  const dest = (bearing: number, radius: number, height = 4_000) => {
    const d = radius / 6_371_000;
    const lat1 = center.latitude;
    const lon1 = center.longitude;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearing),
    );
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(d) * Math.cos(lat1),
        Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
      );
    return ellipsoid.cartographicToCartesian(new C.Cartographic(lon2, lat2, height));
  };
  const circle = (radius: number) =>
    Array.from({ length: 73 }, (_, k) => dest((k / 72) * Math.PI * 2, radius));

  // 1b. A radar sweep: a bright beam turning around the focus, trailed by fading echoes.
  const SWEEP_MS = 5200;
  const SWEEP_TRAIL = 10;
  const sweep = Array.from({ length: SWEEP_TRAIL }, (_, k) =>
    lines.add({
      positions: [dest(0, 0, 5_000), dest(0, RING_MAX_M, 5_000)],
      width: k === 0 ? 3 : 2,
      material: C.Material.fromType("Color", { color: accent.withAlpha(0) }),
      show: false,
    }),
  );
  const hub = dest(0, 0, 5_000);
  const rings = [0, 1, 2].map(() =>
    lines.add({
      positions: circle(1_000),
      width: 2,
      material: C.Material.fromType("Color", { color: accent.withAlpha(0) }),
      show: false,
    }),
  );

  // 2. A faint graticule every 15°.
  const grid = scene.primitives.add(
    new C.Primitive({
      geometryInstances: [
        ...Array.from({ length: 24 }, (_, i) => {
          const lon = -180 + i * 15;
          const pts: number[] = [];
          for (let lat = -80; lat <= 80; lat += 4) pts.push(lon, lat);
          return pts;
        }),
        ...Array.from({ length: 11 }, (_, i) => {
          const lat = -75 + i * 15;
          const pts: number[] = [];
          for (let lon = -180; lon <= 180; lon += 4) pts.push(lon, lat);
          return pts;
        }),
      ].map(
        (pts) =>
          new C.GeometryInstance({
            geometry: new C.SimplePolylineGeometry({
              positions: C.Cartesian3.fromDegreesArray(pts),
              arcType: C.ArcType.GEODESIC,
            }),
            attributes: {
              color: C.ColorGeometryInstanceAttribute.fromColor(accent.withAlpha(0.07)),
            },
          }),
      ),
      appearance: new C.PerInstanceColorAppearance({ flat: true, translucent: true }),
      asynchronous: false,
    }),
  );

  // Material uniforms keep a reference to the Color they are given, so every line needs its
  // own (one shared scratch colour would give all of them the last alpha written).
  const ringTints = rings.map(() => new C.Color());
  const sweepTints = sweep.map(() => new C.Color());
  return {
    update: (t, radar) => {
      const since = radar ? t - start - START_MS : -1;
      // Rings start as the camera lands and repeat; each grows and fades.
      rings.forEach((ring, i) => {
        const phase = since - (i * RING_PERIOD_MS) / 3;
        ring.show = since > 0;
        if (since <= 0) return;
        const u = (((phase % RING_PERIOD_MS) + RING_PERIOD_MS) % RING_PERIOD_MS) / RING_PERIOD_MS;
        ring.positions = circle(20_000 + u * RING_MAX_M);
        ring.material.uniforms.color = accent.withAlpha((1 - u) * 0.8, ringTints[i]);
      });

      // The sweep turns once every SWEEP_MS, echoes lagging 2.5° each.
      sweep.forEach((beam, k) => {
        beam.show = since > 0;
        if (since <= 0) return;
        const bearing = ((since / SWEEP_MS) % 1) * Math.PI * 2 - k * 0.044;
        beam.positions = [hub, dest(bearing, RING_MAX_M, 5_000)];
        const fadeIn = Math.min(1, since / 1200);
        beam.material.uniforms.color = accent.withAlpha(
          fadeIn * (k === 0 ? 0.85 : 0.32 * (1 - k / SWEEP_TRAIL)),
          sweepTints[k],
        );
      });

      // The grid is for the wide view: fade it away below ~3,000 km.
      const height = scene.camera.positionCartographic.height;
      grid.show = height > 2_500_000;
    },
    destroy: () => {
      for (const p of [lines, grid]) if (p && !p.isDestroyed()) scene.primitives.remove(p);
    },
  };
}
