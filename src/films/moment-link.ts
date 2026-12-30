// Links to a moment of a film: the page's own address with the moment set on top. Everything
// else in the address stays: a film of Now is only found by its ?id=.

/** Opens the page at `t` (milliseconds) and plays: ?t=…&play. */
export function momentLink(href: string, t: number): string {
  const url = new URL(href);
  url.searchParams.set("t", new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z"));
  url.searchParams.set("play", "");
  url.hash = "";
  return url.href;
}

/** Opens a hand-made film at a scene, by its name: numbers move when a scene is cut. */
export function sceneLink(href: string, id: string): string {
  const url = new URL(href);
  url.searchParams.set("scene", id);
  url.hash = "";
  return url.href;
}

/** The scene an address asks for, by name or by number from 0; the first one if it is gone. */
export function linkedScene(href: string, scenes: readonly { id: string }[]): number {
  const asked = new URL(href).searchParams.get("scene") ?? "";
  const named = scenes.findIndex((s) => s.id === asked);
  if (named >= 0) return named;
  return /^\d+$/.test(asked) ? Math.min(Number(asked), scenes.length - 1) : 0;
}
