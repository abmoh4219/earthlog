import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoadedFilm } from "@/components/film/LoadedFilm";
import { loadBundle, loadIndex } from "@/lib/bundles";
import { coverOf } from "@/player/cover";

// Every replay is pre-rendered at build time; unknown IDs are a 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  const index = await loadIndex();
  return index.map((entry) => ({ id: entry.id }));
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const entry = (await loadIndex()).find((e) => e.id === id);
  if (!entry) return {};
  return {
    title: entry.title,
    description: entry.subtitle,
    robots: entry.listed ? undefined : { index: false },
  };
}

export default async function ReplayPage({ params }: Props) {
  const { id } = await params;
  const index = await loadIndex();
  if (!index.some((e) => e.id === id)) notFound();
  // Read here too, so a malformed replay fails the build and not the visitor.
  const { scene } = await loadBundle(id);
  return (
    <LoadedFilm
      url={`/scenes/${id}/`}
      layers={scene.layers.map((l) => l.file)}
      cover={coverOf(scene)}
    />
  );
}
