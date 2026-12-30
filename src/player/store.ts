// Player state shared by the globe engine and the React UI.
// The engine calls tick() every frame; components select narrowly so they
// re-render only when what they show actually changes.
import { create } from "zustand";
import {
  advance,
  type ClockState,
  initialClock,
  pause,
  play,
  seek,
  setAuto,
  setSpeed,
  type TimeWindow,
} from "@/scene/clock";
import { type PacePlan, planPace, type ReadingPace } from "@/scene/pace";
import type { Evidence, LayerData, Scene, Source } from "@/scene/schema";
import { ms } from "@/scene/schema";
import { readReadingPace, writeReadingPace } from "./reading-pace";

export interface SceneBundle {
  scene: Scene;
  evidence: Evidence[];
  sources: Source[];
  layers: LayerData[];
}

export interface LayerToggles {
  nightLights: boolean;
  eventDay: boolean;
  labels: boolean;
}

interface PlayerState {
  bundle: SceneBundle | null;
  window: TimeWindow;
  clock: ClockState;
  /** The visitor's reading pace, and what it makes of this film's timing. */
  reading: ReadingPace;
  plan: PacePlan;
  /** True while the scene's director drives the camera; false once the user takes over. */
  director: boolean;
  cinema: boolean;
  /** The live data readout on the right. */
  panel: boolean;
  /** The keyboard-shortcut sheet. */
  help: boolean;
  layers: LayerToggles;
  globeReady: boolean;

  load: (bundle: SceneBundle) => void;
  tick: (dtWallMs: number) => void;
  togglePlay: () => void;
  seekTo: (t: number) => void;
  seekBy: (dt: number) => void;
  setSpeed: (speed: number) => void;
  setAuto: () => void;
  setReading: (pace: ReadingPace) => void;
  setDirector: (on: boolean) => void;
  toggleCinema: () => void;
  togglePanel: () => void;
  setHelp: (open: boolean) => void;
  toggleLayer: (key: keyof LayerToggles) => void;
  setGlobeReady: (ready: boolean) => void;
}

const EMPTY_WINDOW: TimeWindow = { start: 0, end: 1 };
const EMPTY_PLAN: PacePlan = { scene: [0, 1], wall: [0, 1] };

export const usePlayer = create<PlayerState>((set, get) => ({
  bundle: null,
  window: EMPTY_WINDOW,
  clock: initialClock(EMPTY_WINDOW),
  reading: "normal",
  plan: EMPTY_PLAN,
  director: true,
  cinema: true,
  panel: true,
  help: false,
  layers: { nightLights: true, eventDay: true, labels: true },
  globeReady: false,

  load: (bundle) => {
    const window = { start: ms(bundle.scene.window.start), end: ms(bundle.scene.window.end) };
    // Read here and not at start-up: the server has no browser storage to read.
    const reading = readReadingPace() ?? get().reading;
    set({
      bundle,
      window,
      reading,
      plan: planPace(bundle.scene, reading),
      clock: initialClock(window),
      director: true,
      globeReady: false,
      // Story films open on the clean relief globe; the day's satellite image is a toggle.
      layers: { ...get().layers, eventDay: bundle.scene.time !== "story" },
    });
  },
  tick: (dt) => {
    const { clock, window, bundle, plan } = get();
    if (!clock.playing || !bundle) return;
    set({ clock: advance(clock, dt, window, plan) });
  },
  togglePlay: () => {
    const { clock, window } = get();
    set({ clock: clock.playing ? pause(clock) : play(clock, window) });
  },
  seekTo: (t) => set((s) => ({ clock: seek(s.clock, t, s.window) })),
  seekBy: (dt) => set((s) => ({ clock: seek(s.clock, s.clock.t + dt, s.window) })),
  setSpeed: (speed) => set((s) => ({ clock: setSpeed(s.clock, speed) })),
  setAuto: () => set((s) => ({ clock: setAuto(s.clock) })),
  // The moment on screen stays; only what follows runs slower or faster. A reading pace is a
  // pace plan, so choosing one also leaves the replays' manual speeds.
  setReading: (reading) => {
    writeReadingPace(reading);
    set((s) => ({
      reading,
      clock: setAuto(s.clock),
      ...(s.bundle ? { plan: planPace(s.bundle.scene, reading) } : {}),
    }));
  },
  setDirector: (on) => set({ director: on }),
  toggleCinema: () => set((s) => ({ cinema: !s.cinema })),
  togglePanel: () => set((s) => ({ panel: !s.panel })),
  setHelp: (open) => set({ help: open }),
  toggleLayer: (key) => set((s) => ({ layers: { ...s.layers, [key]: !s.layers[key] } })),
  setGlobeReady: (ready) => set({ globeReady: ready }),
}));
