import type { Metadata } from "next";
import { EmbedFilm } from "@/components/film/EmbedFilm";
import { EMBED_HEAD_START } from "@/scene/embed";

// /embed/<date>/<slug>: a story film for other sites' pages (ADR-0026), in an iframe. One static
// page serves every film (the rewrite in next.config.ts); the film's files are fetched in the
// browser. Not for search engines (the film's own page is).
export const metadata: Metadata = {
  title: "Story film",
  robots: { index: false, follow: true },
};

export default function EmbedPage() {
  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant of our own */}
      <script dangerouslySetInnerHTML={{ __html: EMBED_HEAD_START }} />
      <EmbedFilm />
    </>
  );
}
