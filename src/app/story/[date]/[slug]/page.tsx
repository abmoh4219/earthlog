import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoadedFilm } from "@/components/film/LoadedFilm";
import {
  listEditions,
  listLocalFilms,
  listStoryFilms,
  loadArchive,
  loadEdition,
  loadStoryBundle,
} from "@/lib/bundles";
import { coverOf } from "@/player/cover";
import { archivedFilmUrl } from "@/scene/archive";
import { siteFilmUrl } from "@/scene/embed";
import { followKey } from "@/scene/follow";

// Every story film is pre-rendered at build time; unknown ones are a 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  const params: { date: string; slug: string }[] = [];
  for (const date of await listEditions()) {
    for (const slug of await listStoryFilms(date)) params.push({ date, slug });
  }
  return params;
}

type Props = { params: Promise<{ date: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { date, slug } = await params;
  const story = (await loadEdition(date)).stories.find((s) => s.slug === slug);
  if (!story) return {};
  const description = story.headline ?? story.summary;
  // Link previews: the story's own words, every claim of the film cited on the page.
  return {
    title: story.title,
    description,
    openGraph: { title: `${story.title} · Earthlog`, description, type: "video.other" },
    twitter: { card: "summary_large_image", title: story.title, description },
  };
}

export default async function StoryPage({ params }: Props) {
  const { date, slug } = await params;
  if (!(await listStoryFilms(date)).includes(slug)) notFound();
  const story = (await loadEdition(date)).stories.find((s) => s.slug === slug);
  const href = `/story/${date}/${slug}`;
  const back = { href: `/edition/${date}`, label: "Edition" };
  const follow = {
    key: followKey(story?.article?.title, href),
    title: story?.title ?? slug,
    href,
  };
  const cover = {
    title: follow.title,
    ...(story ? { line: story.headline ?? story.summary } : {}),
  };
  // Older than two weeks: the film plays from the archive (ADR-0027).
  if (!(await listLocalFilms(date)).includes(slug)) {
    const archive = await loadArchive(date);
    if (!archive) notFound();
    return (
      <LoadedFilm
        archived
        url={archivedFilmUrl(archive.base, date, slug)}
        cover={cover}
        back={back}
        follow={follow}
      />
    );
  }
  // Read here too, so a malformed film fails the build and not the visitor.
  const { scene } = await loadStoryBundle(date, slug);
  return (
    <LoadedFilm
      url={siteFilmUrl({ date, slug })}
      layers={scene.layers.map((l) => l.file)}
      cover={coverOf(scene)}
      back={back}
      follow={follow}
    />
  );
}
