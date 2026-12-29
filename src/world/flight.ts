// The camera's flight: down onto the water, in front of the number, then between the towers and
// up. Pure maths on three's vectors, so it can be tested without a screen.
import { CatmullRomCurve3, type PerspectiveCamera, Vector3 } from "three";
import type { CityLayer } from "../scene/schema.ts";
import { clamp } from "./model.ts";
import type { Shot } from "./timeline.ts";

/** Metres above sea level in front of the number. */
const EYE_HEIGHT = 58;
/** How far the camera has moved toward the number when its lights leave, metres. */
const CLOSER = 182;

export interface Flight {
  /** Unit vector to the right of the opening view, level with the water. */
  right: Vector3;
  /** Point the camera for this moment; the camera's aspect must be set. */
  pose: (camera: PerspectiveCamera, shot: Shot) => void;
  /** Where the lights stand and how wide they may spread, so that they fit this screen. */
  number: (camera: PerspectiveCamera) => { at: Vector3; width: number };
}

export function createFlight(
  path: readonly (readonly [number, number, number])[],
  opening: CityLayer["opening"],
): Flight {
  const curve = new CatmullRomCurve3(
    path.map(([x, y, z]) => new Vector3(x, y, z)),
    false,
    "centripetal",
  );
  const h = (opening.heading * Math.PI) / 180;
  const ahead = new Vector3(Math.sin(h), 0, -Math.cos(h));
  const eye = new Vector3(opening.eye[0], EYE_HEIGHT, opening.eye[1]);
  const front = eye.clone().addScaledVector(ahead, opening.distance);
  const beyond = eye.clone().addScaledVector(ahead, opening.distance + 130);

  const on = new Vector3();
  const next = new Vector3();
  const soon = new Vector3();
  const look = new Vector3();
  const isWide = (c: PerspectiveCamera) => c.aspect > 1;

  return {
    right: new Vector3(Math.cos(h), 0, Math.sin(h)),
    pose(camera, s) {
      const wide = isWide(camera);
      camera.fov = wide ? 44 : 60;
      camera.updateProjectionMatrix();
      curve.getPointAt(s.along, on);
      curve.getPointAt(Math.min(1, s.along + 0.05), soon);
      curve.getPointAt(Math.min(1, s.along + 0.12), next);
      camera.position.copy(eye).addScaledVector(ahead, s.push - s.dive * 500);
      camera.position.y += s.dive * 520;
      camera.position.lerp(on, s.join);
      camera.position.y += s.climb * 360;
      look.copy(beyond).setY((wide ? 128 : 96) - s.dive * 60);
      // Lean into the bend, like a bird.
      const turn =
        Math.atan2(next.x - soon.x, next.z - soon.z) - Math.atan2(soon.x - on.x, soon.z - on.z);
      const lean = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.16, -0.12, 0.12);
      next.y = on.y - 30 + s.climb * 220 + (next.y - on.y) * 0.8 * (1 - s.climb);
      look.lerp(next, s.join);
      camera.lookAt(look);
      camera.rotateZ(s.join * (1 - s.climb) * lean);
      camera.updateMatrixWorld();
    },
    number(camera) {
      // Measured from where the slow push ends, so the last digit is never cut off.
      const near = opening.distance - CLOSER;
      const view = 2 * Math.tan((camera.fov * Math.PI) / 360) * near * camera.aspect;
      return {
        at: front.clone().setY(isWide(camera) ? 176 : 190),
        width: Math.min(600, view * 0.92),
      };
    },
  };
}
