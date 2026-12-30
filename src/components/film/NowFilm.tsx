"use client";

// /now/film?id=<story>: a film of the news, loaded in the browser (ADR-0020). It never ends in
// a dead end: when the film can't come, the story's own reports and other films are here.
import { ArrowUpRight, Play, RotateCw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { FilmStage } from "@/components/film/FilmStage";
import { dayTime } from "@/lib/dates";
import { allNow, filmsIndex, latestNow } from "@/lib/live-now";
import { type FilmIntro, knownIntro, loadNowFilm, useNowFilm } from "@/lib/now-films";
import { type FollowTarget, followKey } from "@/scene/follow";
import type { Cluster, FilmsIndex, NowFile } from "@/scene/headlines";
import { ago, storiesIn } from "@/scene/now";
import { outletById } from "@/scene/outlets";

export interface EditionFilm {
  href: string;
  title: string;
  detail: string;
}

const BACK = { href: "/now", label: "Now" };
const names = (outlets: string[]) => outlets.map((o) => outletById(o)?.name ?? o).join(", ");

export function NowFilm({
  known,
  edition,
}: {
  /** The filmed stories when the site was built, for links opened from outside. */
  known: FilmIntro[];
  /** Films of the latest edition: part of the site, so they are always there. */
  edition: EditionFilm[];
}) {
  const id = useSearchParams().get("id") ?? "";
  // Another film from this page is a new film: nothing of the last one may stay.
  return <OneFilm key={id} id={id} known={known} edition={edition} />;
}

function OneFilm({
  id,
  known,
  edition,
}: {
  id: string;
  known: FilmIntro[];
  edition: EditionFilm[];
}) {
  const film = useNowFilm(id);
  const [now, setNow] = useState<NowFile>();
  const [index, setIndex] = useState<FilmsIndex>();
  const [old, setOld] = useState<NowFile>();
  const intro = knownIntro(id) ?? known.find((k) => k.id === id);

  useEffect(() => {
    loadNowFilm(id);
    // Back online: no need to press the button.
    const again = () => loadNowFilm(id);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [id]);

  // The lists come after the film, so they don't take its share of a slow connection.
  const settled = film.bundle !== undefined || film.failed !== undefined;
  useEffect(() => {
    if (!settled) return;
    latestNow().then(setNow);
    filmsIndex().then(setIndex);
  }, [settled]);

  const entry = index?.films.find((f) => f.id === id);
  const find = (file: NowFile | undefined) =>
    file?.clusters.find((c) => c.id === (entry?.story ?? id));
  const cluster = find(now) ?? find(old);
  // Older than the last day: the full list may still have its reports.
  const failed = film.failed !== undefined;
  useEffect(() => {
    if (failed && now && !cluster) allNow().then(setOld);
  }, [failed, now, cluster]);

  // Followed by the story's subject (its article), so later films and editions of it are
  // updates; the film itself is replaced within the hour, the story on Now stays.
  const href = `/now?story=${cluster?.id ?? id}`;
  const follow: FollowTarget | undefined = cluster && {
    key: followKey(cluster.context?.title, href),
    title: cluster.title,
    href,
  };
  // The film to watch instead: this story's current one, under its own or another id.
  const newer = cluster?.nowFilm && cluster.id !== id ? cluster.id : undefined;

  const madeAt = entry?.madeAt ?? film.scene?.generatedBy.at;
  // Without the list of films, the news file alone shows whether the film was remade since.
  const current = entry ? entry.current : !now || cluster?.nowFilm === true;
  const notice =
    film.bundle && madeAt && !current ? (
      <Notice madeAt={madeAt} newer={newer} cluster={cluster} reports={entry?.newer ?? 0} />
    ) : undefined;

  return (
    <FilmStage
      cover={{
        title: intro?.title ?? cluster?.title ?? entry?.title ?? titleless(film.failed),
        ...(intro
          ? {
              line: [intro.place, dayTime(intro.t), names(intro.outlets)]
                .filter(Boolean)
                .join(" · "),
            }
          : {}),
      }}
      scene={film.scene}
      bundle={film.bundle}
      back={BACK}
      follow={follow}
      notice={notice}
      problem={
        film.failed && (
          <NoFilm
            network={film.failed === "network"}
            onRetry={() => loadNowFilm(id, true)}
            id={id}
            newer={newer}
            cluster={cluster}
            file={find(now) ? now : old}
            now={now}
            edition={edition}
          />
        )
      }
    />
  );
}

const titleless = (failed: string | undefined) =>
  failed ? "This film isn't here" : "Opening the film";

/** One line above an earlier film: how old it is, and where the story is now. */
function Notice({
  madeAt,
  newer,
  cluster,
  reports,
}: {
  madeAt: string;
  newer: string | undefined;
  cluster: Cluster | undefined;
  reports: number;
}) {
  const link = "py-1 font-medium text-moon underline decoration-moon/40 underline-offset-4";
  return (
    <p className="relative z-50 flex shrink-0 flex-wrap items-center gap-x-2 border-b border-moon/12 bg-night px-4 py-2 text-sm text-dust sm:px-6 md:px-8">
      Made {dayTime(madeAt)}.
      {newer ? (
        <Link href={`/now/film?id=${newer}`} className={link}>
          A newer version is here
        </Link>
      ) : cluster ? (
        <Link href={`/now?story=${cluster.id}`} className={link}>
          {reports > 0
            ? `${reports} newer report${reports > 1 ? "s" : ""} on this story`
            : "The story as it is now"}
        </Link>
      ) : (
        "The story has since left the last day's news."
      )}
    </p>
  );
}

const PRIMARY =
  "inline-flex h-12 items-center gap-2 rounded-full bg-moon px-6 font-medium text-void transition-colors hover:bg-white";

/** What a film page offers when its film can't come: the reports, and other films. */
function NoFilm({
  network,
  onRetry,
  id,
  newer,
  cluster,
  file,
  now,
  edition,
}: {
  network: boolean;
  onRetry: () => void;
  id: string;
  newer: string | undefined;
  cluster: Cluster | undefined;
  file: NowFile | undefined;
  now: NowFile | undefined;
  edition: EditionFilm[];
}) {
  const at = Date.now();
  const byId = new Map(file?.headlines.map((h) => [h.id, h]));
  const reports = (cluster?.headlines ?? []).flatMap((h) => byId.get(h) ?? []);
  const next: EditionFilm[] = now
    ? storiesIn(now, "24h", at)
        .filter((s) => s.cluster.nowFilm && s.cluster.id !== id && s.cluster.id !== newer)
        .slice(0, 4)
        .map((s) => ({
          href: `/now/film?id=${s.cluster.id}`,
          title: s.cluster.title,
          detail: [s.cluster.place?.name, ago(s.headlines[0]?.t ?? now.generatedAt, at)]
            .filter(Boolean)
            .join(" · "),
        }))
    : [];
  const watch = next.length ? next : edition;
  return (
    <div className="max-w-2xl pb-10">
      <p className="text-lg leading-snug text-moon" role="status">
        {network
          ? "The film didn't arrive. The connection is slow or was cut; the film itself is fine."
          : newer
            ? "This film was replaced by a newer one."
            : "This film is no longer here. Films of the news come and go as their stories change."}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        {network && (
          <button type="button" onClick={onRetry} className={PRIMARY}>
            <RotateCw size={16} aria-hidden /> Try again
          </button>
        )}
        {newer && (
          <Link href={`/now/film?id=${newer}`} className={PRIMARY}>
            <Play size={16} fill="currentColor" aria-hidden /> Watch the newer film
          </Link>
        )}
      </div>

      {cluster && reports.length > 0 && (
        <Part title="The story, as the outlets reported it">
          <ul className="mt-3 space-y-3">
            {reports.slice(0, 8).map((h) => (
              <li key={h.id}>
                <a href={h.url} target="_blank" rel="noreferrer" className="group block py-1">
                  <span className="block leading-snug text-moon group-hover:underline group-hover:decoration-moon/40 group-hover:underline-offset-4">
                    {h.title}
                    <ArrowUpRight size={14} className="ml-1 inline text-dust/60" aria-hidden />
                  </span>
                  <span className="text-sm text-dust/70">
                    {outletById(h.outlet)?.name ?? h.outlet} · {ago(h.t, at)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Part>
      )}

      <Part title="Watch next">
        <ul className="mt-2 divide-y divide-moon/10">
          {watch.map((f) => (
            <li key={f.href}>
              <Link href={f.href} className="group flex items-center gap-4 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full border border-moon/25 text-moon group-hover:bg-moon group-hover:text-void">
                  <Play size={14} fill="currentColor" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block leading-snug text-moon">{f.title}</span>
                  <span className="text-sm text-dust/70">{f.detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href="/now"
          className="mt-3 inline-block py-2 text-moon underline decoration-moon/40 underline-offset-4"
        >
          All stories of the last 24 hours
        </Link>
      </Part>
    </div>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-9">
    <h2 className="font-serif text-xl text-moon">{title}</h2>
    {children}
  </section>
);
