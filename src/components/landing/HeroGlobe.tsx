"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { startGoing } from "@/components/Going";
import { EarthStill } from "@/components/globe/EarthStill";
import type { FrontGlobe, FrontStory } from "@/globe/front";
import { slowConnection } from "@/lib/quiet";
import { startGlobe, useGlobeLive } from "@/lib/start-globe";

/**
 * The live globe in the landing hero: the planet as it is lit right now (real sun, city lights
 * on the night side), today's stories as amber points; click one to watch its film. A still of
 * the same view stands there first, and stays on a slow connection until the visitor asks.
 */
export function HeroGlobe({ date, stories }: { date: string; stories: FrontStory[] }) {
  const globeRef = useRef<HTMLDivElement>(null);
  const creditsRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const [state, setState] = useState<"still" | "slow" | "starting" | "live">("still");
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    const el = globeRef.current;
    const credits = creditsRef.current;
    if (!el || !credits) return;
    if (!asked && slowConnection()) {
      setState("slow");
      return;
    }
    if (asked) setState("starting");
    return startGlobe<FrontGlobe>(
      el,
      async () => {
        const { createFrontGlobe } = await import("@/globe/front");
        return createFrontGlobe(
          el,
          credits,
          stories,
          (slug) => {
            startGoing();
            routerRef.current.push(`/story/${date}/${slug}`);
          },
          { zoom: false, hero: true, night: true },
        );
      },
      { ready: () => setState("live"), failed: () => setState("still") },
      asked ? 150 : 700,
    );
  }, [date, stories, asked]);

  return (
    <div className="relative size-full">
      <EarthStill
        className={`absolute inset-0 size-full transition-opacity duration-1000 ${state === "live" ? "opacity-0" : ""}`}
      />
      <div className="globe-in absolute inset-0" data-ready={state === "live" || undefined}>
        <div ref={globeRef} className="earthlog-globe absolute inset-0" />
      </div>
      <div ref={creditsRef} className="hidden" aria-hidden />
      {(state === "slow" || state === "starting") && (
        <p className="absolute inset-x-0 bottom-[8%] text-center text-sm text-dust/75">
          {state === "starting" ? (
            "The 3D globe is loading…"
          ) : (
            <>
              Still picture: slow connection.{" "}
              <button
                type="button"
                onClick={() => {
                  setState("starting");
                  setAsked(true);
                }}
                className="py-2 text-moon underline decoration-moon/40 underline-offset-4"
              >
                Load the 3D globe
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * What the hero globe shows, said plainly: lit for the visitor's moment, and city lights from a
 * multi-year composite, not last night's. Rendered after mount: the server can't know the moment.
 */
export function LitCaption({ className = "" }: { className?: string }) {
  const live = useGlobeLive();
  const [at, setAt] = useState<string>();
  useEffect(() => {
    if (live) setAt(new Date().toISOString().slice(11, 16));
  }, [live]);
  return (
    <p className={`font-mono text-[11px] leading-5 text-dust/45 ${className}`}>
      {live && at ? `Lit as of ${at} UTC` : "Still picture of the globe"} · city lights: NASA Black
      Marble, 2016 composite
    </p>
  );
}
