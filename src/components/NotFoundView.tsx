"use client";

// The whole 404 page as one browser component. Next writes the not-found page into every page's
// data, four times over: as server markup that was 9 KB each (30 MB per deployment), as a
// component it is one line.
import { SiteFooter } from "@/components/landing/SiteFooter";
import { SiteNav } from "@/components/landing/SiteNav";
import { MissingPage } from "@/components/MissingPage";

export function NotFoundView() {
  return (
    <main className="flex h-dvh flex-col overflow-y-auto bg-void">
      <SiteNav />
      <div className="mx-auto w-full max-w-3xl flex-1 px-5 pt-16 pb-24 sm:px-8 sm:pt-24">
        <MissingPage />
      </div>
      <SiteFooter />
    </main>
  );
}
