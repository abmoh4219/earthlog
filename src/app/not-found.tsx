import type { Metadata } from "next";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { SiteNav } from "@/components/landing/SiteNav";
import { MissingPage } from "@/components/MissingPage";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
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
