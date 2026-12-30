"use client";

// Every link says at once that it was pressed: the link dims and a line runs along the top of
// the screen until the new page is there. Done once here for all pages, on the document, so no
// link can forget it. The line moves with a transform, which keeps running while the page's
// script is busy.
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { setLeaving } from "@/lib/quiet";

let pressed: HTMLElement | undefined;
let clicked = false;
let timer: ReturnType<typeof setTimeout> | undefined;

function arrive() {
  clearTimeout(timer);
  pressed?.removeAttribute("data-going");
  pressed = undefined;
  document.documentElement.removeAttribute("data-leaving");
  setLeaving(false);
}

/** Whether this page was opened by a press on this site, rather than by its address. */
export const cameByClick = () => clicked;

/** Shows that a page is opening. For buttons that navigate; links do it by themselves. */
export function startGoing(link?: HTMLElement) {
  arrive();
  clicked = true;
  pressed = link;
  link?.setAttribute("data-going", "");
  document.documentElement.setAttribute("data-leaving", "");
  setLeaving(true);
  // The page never came (offline): stop claiming it is on its way.
  timer = setTimeout(arrive, 20_000);
}

function Listener() {
  const path = usePathname();
  const query = useSearchParams();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a changed address means we arrived
  useEffect(() => arrive(), [path, query]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (!link?.href || (link.target && link.target !== "_self")) return;
      const to = new URL(link.href);
      if (to.origin !== window.location.origin) return;
      if (to.pathname === window.location.pathname && to.search === window.location.search) {
        // The page we are on: a click on its name goes back to its top.
        if (!to.hash)
          for (const el of document.querySelectorAll("[data-page]"))
            el.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      startGoing(link);
    };
    document.addEventListener("click", onClick, true);
    // Back and forward can bring a page back exactly as it was left.
    window.addEventListener("pageshow", arrive);
    const onBack = () => {
      clicked = false;
    };
    window.addEventListener("popstate", onBack);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pageshow", arrive);
      window.removeEventListener("popstate", onBack);
    };
  }, []);
  return null;
}

export function Going() {
  return (
    <>
      <div className="going-line" aria-hidden />
      <Suspense>
        <Listener />
      </Suspense>
    </>
  );
}
