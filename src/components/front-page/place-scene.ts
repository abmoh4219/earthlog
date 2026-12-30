// Runs the 3D place behind the front page: loads one place and one ahead, flies between them
// through cloud, and draws only while the first screen is in sight. The page never waits for
// it: whatever goes wrong here, the still picture stays and every word and link works.
import type { FrontStory } from "@/scene/front";
import type { PlaceWorld } from "@/world/place";

const RISE_MS = 900;
const SINK_MS = 1300;
const MAX_PIXELS = 1.25;

export interface PlaceNews {
  id: string;
  /** Degrees above the horizon, there and now. */
  sunAltitude: number;
  /** The share of buildings whose height isn't in the map, 0 to 1. */
  estimated: number;
}

interface Options {
  box: HTMLElement;
  /** The white of the clouds, over the picture. */
  veil: HTMLElement;
  still: boolean;
  now: () => number;
  /** The place on the canvas, or undefined while the still picture has to stand in. */
  onShown: (place: PlaceNews | undefined) => void;
}

const smooth = (u: number) => u * u * (3 - 2 * u);
const urlOf = (story: FrontStory) => `/places/${story.model}`;
const frame = () => new Promise<number>((r) => requestAnimationFrame(r));

export class PlaceScene {
  readonly #o: Options;
  readonly #canvas: HTMLCanvasElement;
  readonly #world: PlaceWorld;
  /** Places the engine keeps: the one in the picture and the one ahead. */
  readonly #kept = new Set<string>();
  readonly #seen: IntersectionObserver;
  readonly #sized: ResizeObserver;
  #want: { story: FrontStory; ahead: FrontStory | undefined } | undefined;
  /** The place in the picture; "" while in the clouds between two; undefined before the first. */
  #shown: string | undefined;
  #flying = false;
  /** Ends the wait for a place somebody has already clicked away from. */
  #overtake: (() => void) | undefined;
  #inSight = true;
  #dead = false;
  #lift = 0;
  #turn = 0;
  #raf = 0;

  static async start(o: Options): Promise<PlaceScene> {
    const { createPlaceWorld } = await import("@/world/place");
    // Reading the engine and starting it are two pieces of work: a click fits in between.
    await new Promise((r) => setTimeout(r));
    // A canvas of its own each time: one that lost its graphics context can't be used again.
    const canvas = document.createElement("canvas");
    return new PlaceScene(o, canvas, createPlaceWorld(canvas));
  }

  private constructor(o: Options, canvas: HTMLCanvasElement, world: PlaceWorld) {
    this.#o = o;
    this.#canvas = canvas;
    this.#world = world;
    canvas.setAttribute("aria-hidden", "true");
    canvas.addEventListener("webglcontextlost", () => this.dispose());
    o.box.append(canvas);
    this.#seen = new IntersectionObserver(([e]) => {
      this.#inSight = e?.isIntersecting ?? true;
      this.#run();
    });
    this.#seen.observe(o.box);
    this.#sized = new ResizeObserver(() => {
      this.#resize();
      this.#drawOnce();
    });
    this.#sized.observe(o.box);
    this.#resize();
    document.addEventListener("visibilitychange", this.#run);
  }

  get busy() {
    return this.#flying;
  }

  /** The visitor's drag, in radians. */
  turnBy(angle: number) {
    this.#turn += angle;
    this.#drawOnce();
  }

  /** Goes to a story's place. Called again during a flight, it lands at the last one asked for. */
  show(story: FrontStory, ahead: FrontStory | undefined) {
    if (this.#want && this.#want.story.id !== story.id) this.#overtake?.();
    this.#want = { story, ahead };
    if (!this.#flying) void this.#fly();
  }

  dispose() {
    if (this.#dead) return;
    this.#dead = true;
    cancelAnimationFrame(this.#raf);
    document.removeEventListener("visibilitychange", this.#run);
    this.#seen.disconnect();
    this.#sized.disconnect();
    this.#o.veil.style.opacity = "0";
    this.#o.onShown(undefined);
    this.#canvas.remove();
    this.#world.dispose();
    // The engine leaves the graphics context to its canvas, and this canvas is never used again.
    this.#canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
  }

  #load(story: FrontStory) {
    this.#kept.add(urlOf(story));
    return this.#world.load(urlOf(story));
  }

  /** Loads and builds a place. Undefined when a newer click came first. */
  async #build(story: FrontStory): Promise<PlaceNews | undefined> {
    const overtaken = new Promise<undefined>((r) => {
      this.#overtake = () => r(undefined);
    });
    const built = (async () => {
      const { buildings, estimatedHeights } = await this.#load(story);
      if (this.#dead || this.#want?.story.id !== story.id) return;
      const shot = { ...story.shot, grave: story.grave };
      const { sunAltitude } = await this.#world.show(urlOf(story), shot, this.#o.now());
      return { id: story.id, sunAltitude, estimated: estimatedHeights / Math.max(1, buildings) };
    })();
    // When it is overtaken the engine rejects it later, with nobody listening any more.
    built.catch(() => {});
    return Promise.race([built, overtaken]);
  }

  async #fly() {
    this.#flying = true;
    try {
      while (!this.#dead && this.#want && this.#want.story.id !== this.#shown) {
        const { story, ahead } = this.#want;
        // Up into the cloud. The first place needs no flight: it fades in over its still.
        const first = this.#shown === undefined;
        if (!first) {
          // From here on no place is shown, so a click back to the last one lands there again.
          this.#shown = "";
          if (this.#lift < 1) await this.#move(RISE_MS, (u) => this.#climb(u, u * 1.6 - 0.6));
        }
        if (this.#dead) return;
        if (this.#want.story.id !== story.id) continue;
        let news: PlaceNews | undefined;
        try {
          news = await this.#build(story);
        } catch (error) {
          if (this.#dead) return;
          if (this.#want.story.id !== story.id) continue;
          if (error instanceof DOMException && error.name === "AbortError") return;
          console.warn("Earthlog: this place stays a still picture.", error);
          this.#shown = undefined;
          this.#o.onShown(undefined);
          this.#climb(0, 0);
          return;
        }
        if (this.#dead) return;
        if (!news) continue;
        this.#shown = story.id;
        this.#turn = 0;
        this.#climb(first ? 0 : 1, first ? 0 : 1);
        this.#world.draw(performance.now() / 1000, this.#lift, 0);
        await frame();
        if (this.#dead) return;
        this.#o.onShown(news);
        this.#run();
        if (!first) await this.#move(SINK_MS, (u) => this.#climb(1 - u, 1 - u * 1.8));
        if (this.#dead) return;
        // One in the picture and one ahead: the rest goes.
        for (const url of this.#kept)
          if (url !== urlOf(story) && !(ahead && url === urlOf(ahead))) {
            this.#world.forget(url);
            this.#kept.delete(url);
          }
        if (ahead) this.#load(ahead).catch(() => {});
      }
    } finally {
      this.#flying = false;
    }
  }

  #climb(lift: number, white: number) {
    this.#lift = lift;
    this.#o.veil.style.opacity = String(Math.min(1, Math.max(0, white)));
  }

  /** Runs a movement by the browser's clock. With reduced motion there is only its end. */
  async #move(length: number, step: (u: number) => void) {
    if (!this.#o.still) {
      const from = performance.now();
      for (;;) {
        const u = Math.min(1, ((await frame()) - from) / length);
        if (this.#dead) return;
        step(smooth(Math.max(0, u)));
        if (u >= 1) return;
      }
    }
    step(1);
    this.#drawOnce();
  }

  #resize() {
    const { clientWidth: w, clientHeight: h } = this.#o.box;
    if (w && h) this.#world.resize(w, h, Math.min(window.devicePixelRatio, MAX_PIXELS));
  }

  /** With reduced motion nothing draws by itself, so a change has to. */
  #drawOnce() {
    if (this.#o.still && this.#shown && !this.#dead) this.#world.draw(0, this.#lift, this.#turn);
  }

  /** Draws while there is somebody to see it, and stops completely when there isn't. */
  #run = () => {
    cancelAnimationFrame(this.#raf);
    if (this.#dead || this.#shown === undefined) return;
    if (this.#o.still) return this.#drawOnce();
    if (!this.#inSight || document.hidden) return;
    const loop = (t: number) => {
      if (this.#dead || this.#shown === undefined) return;
      this.#world.draw(t / 1000, this.#lift, this.#turn);
      this.#raf = requestAnimationFrame(loop);
    };
    this.#raf = requestAnimationFrame(loop);
  };
}
