// Prepares places away from the page, so nothing on it stops meanwhile.
import {
  BuildError,
  createDesk,
  type PlaceInfo,
  type PlaceOrder,
  type PlaceParts,
} from "./place-desk.ts";

export type Question = { id: number } & (
  | { load: string }
  | { build: PlaceOrder }
  | { forget: string }
);

export type Answer = { id: number } & (
  | { info: PlaceInfo }
  | { parts: PlaceParts }
  /** broken: the fault is this worker's, not the place's. */
  | { error: string; broken: boolean }
);

const desk = createDesk();

async function answer(question: Question): Promise<[Answer, Transferable[]] | undefined> {
  const { id } = question;
  try {
    if ("load" in question) return [{ id, info: await desk.load(question.load) }, []];
    if ("forget" in question) {
      desk.forget(question.forget);
      return undefined;
    }
    const parts = await desk.build(question.build);
    // Handed over, not copied.
    const arrays = [
      parts.ground.h,
      parts.colours.pixels,
      parts.marks.pixels,
      ...parts.blocks.flatMap((b) => [b.position, b.normal, b.face]),
    ];
    return [{ id, parts }, arrays.map((a) => a.buffer)];
  } catch (error) {
    return [
      {
        id,
        error: error instanceof Error ? error.message : String(error),
        broken: error instanceof BuildError,
      },
      [],
    ];
  }
}

addEventListener("message", async ({ data }: MessageEvent<Question>) => {
  const done = await answer(data);
  if (done) postMessage(done[0], { transfer: done[1] });
});
