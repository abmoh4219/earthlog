// The slow half of showing a place: loading and checking its file, painting its ground, building
// its walls. Runs in a worker (place-worker.ts), or on the page when no worker can start.
import { buildBlocks } from "./place-buildings.ts";
import { type GroundLook, type Picture, paintColours, paintMarks } from "./place-ground.ts";
import { PlaceModel } from "./place-model.ts";

/** What a page may want to say about a place. */
export interface PlaceInfo {
  buildings: number;
  estimatedHeights: number;
}

export interface PlaceOrder {
  url: string;
  look: GroundLook;
  typicalHeight: number;
}

export interface BlockArrays {
  position: Float32Array<ArrayBuffer>;
  normal: Float32Array<ArrayBuffer>;
  face: Float32Array<ArrayBuffer>;
}

/** Everything the page needs of a place to draw it. */
export interface PlaceParts {
  lat: number;
  lon: number;
  ground: { S: number; G: number; h: Float32Array<ArrayBuffer> };
  colours: Picture;
  marks: Picture;
  blocks: BlockArrays[];
}

export interface PlaceDesk {
  load(url: string): Promise<PlaceInfo>;
  build(order: PlaceOrder): Promise<PlaceParts>;
  forget(url: string): void;
}

/** The place is loaded and good, but it can't be built here. */
export class BuildError extends Error {}

export function createDesk(get: typeof fetch = (...a) => fetch(...a)): PlaceDesk {
  const models = new Map<string, Promise<PlaceModel>>();

  const fetchModel = async (url: string) => {
    const answer = await get(url);
    if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
    return PlaceModel.parse(await answer.json());
  };
  const model = (url: string) => {
    let known = models.get(url);
    if (!known) {
      known = fetchModel(url);
      models.set(url, known);
      // A failure isn't remembered: the next call tries again.
      known.catch(() => models.delete(url));
    }
    return known;
  };

  return {
    async load(url) {
      const { buildings, estimatedHeights } = await model(url);
      return { buildings: buildings.length, estimatedHeights };
    },
    async build({ url, look, typicalHeight }) {
      const place = await model(url);
      const { lat, lon, S, G, h } = place;
      try {
        return {
          lat,
          lon,
          ground: { S, G, h: new Float32Array(h) },
          colours: paintColours(place, look),
          marks: paintMarks(place),
          blocks: buildBlocks(place, typicalHeight).map((b) => ({
            position: new Float32Array(b.position),
            normal: new Float32Array(b.normal),
            face: new Float32Array(b.face),
          })),
        };
      } catch (error) {
        throw new BuildError(String(error));
      }
    },
    forget: (url) => void models.delete(url),
  };
}
