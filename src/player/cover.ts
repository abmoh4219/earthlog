import type { Beat, Scene } from "@/scene/schema";

/** What a film page says before the film is here: enough that opening it shows no gap. */
export function coverOf(scene: Scene): {
  title: string;
  line: string;
  first?: Beat;
  made: Scene["generatedBy"];
} {
  const first = scene.beats[0];
  return {
    title: scene.title,
    line: scene.subtitle,
    made: scene.generatedBy,
    ...(first ? { first } : {}),
  };
}
