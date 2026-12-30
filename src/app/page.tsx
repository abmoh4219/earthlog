import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FilmLink } from "@/components/FilmLink";
import { FrontTop } from "@/components/front-page/FrontTop";
import styles from "@/components/front-page/front.module.css";
import { Header } from "@/components/front-page/Header";
import { REPO_URL } from "@/config";
import { archivo } from "@/films/font";
import { listEditions, loadNow, topOfNow } from "@/lib/bundles";
import { dayMonth, dayTime } from "@/lib/dates";
import disputed from "@/scene/disputed.json";
import { FrontFile, freshFront } from "@/scene/front";

const TITLE = "Earthlog: the news, where it happened";
const ABOUT =
  "Today's top stories, each in the real place where it happened, in 3D. Every sentence links to its source. Free, open source, no tracking.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: ABOUT,
  openGraph: { title: TITLE, description: ABOUT, url: "/", type: "website" },
};

const FRONT = join(process.cwd(), "public", "front");
const doc = (path: string) => `${REPO_URL}/blob/main/${path}`;

const FILMS = [
  {
    href: "/replay/kilauea-59",
    picture: "/front/film-kilauea.webp",
    alt: "Lava fountains in Kīlauea's crater, drawn in 3D",
    title: "Kīlauea, number 59",
    text: "Hawaii. Volcano, a minute and a half",
  },
  {
    href: "/replay/hong-kong-visitors",
    picture: "/front/film-hong-kong.webp",
    alt: "Hong Kong's towers and harbour at night, drawn in 3D",
    title: "Hong Kong at Christmas",
    text: "Hong Kong. Travel, one minute",
  },
];

const CHECKS = [
  {
    title: "Real places",
    text: "We go to where it happened, with real streets and buildings, in the light the place has right now.",
  },
  {
    title: "Every sentence has a source",
    text: "Open it and read the report yourself. What we draw or estimate, we say so.",
  },
  {
    title: "Free and open",
    text: "No account, no ads, no tracking. The code is open source.",
  },
];

const PAGES = [
  { href: "/now", label: "All stories" },
  { href: "/films", label: "Films" },
  { href: "/today", label: "Yesterday's edition" },
  { href: "/brief", label: "Morning brief" },
  { href: "/week", label: "The week" },
  { href: "/play", label: "Where was it?" },
  { href: "/yours", label: "Yours" },
];

const OUTSIDE = [
  { href: "/feed.xml", label: "RSS feed" },
  { href: REPO_URL, label: "GitHub" },
  { href: doc("docs/DATA-SOURCES.md"), label: "Data and licences" },
  { href: doc("docs/RESPONSIBLE-USE.md"), label: "Responsible use" },
];

export default async function FrontPage() {
  const builtAt = Date.now();
  const front = FrontFile.parse(JSON.parse(await readFile(join(FRONT, "front.json"), "utf8")));
  const flags = {
    codes: (await readdir(join(FRONT, "flags"))).map((f) => f.slice(0, 2).toUpperCase()),
    disputed: disputed.areas.flatMap((a) =>
      a.points.map(([lon = 0, lat = 0]): [number, number] => [lon, lat]),
    ),
  };
  const collected = await loadNow();
  const editions = (await listEditions()).slice(0, 10);
  const written = freshFront(front.stories, builtAt);

  return (
    <div data-page className={`${archivo.className} ${styles.page}`}>
      <FrontTop
        stories={front.stories}
        initial={collected && topOfNow(collected, 32)}
        builtAt={builtAt}
        flags={flags}
        header={<Header />}
      />

      {/* Without scripts the strip can't change the story, so all of them are written out. */}
      <noscript>
        <div className={styles.written}>
          {written.map((s) => (
            <article key={s.id}>
              <h2>{s.headline}</h2>
              <p>
                {s.place}, {s.spot}. {s.sentence}
              </p>
              <p>
                <a href={s.action.href}>{s.action.label}</a>.{" "}
                <a href={s.source.url}>Source: {s.source.name}</a>, {dayTime(s.at)}
              </p>
            </article>
          ))}
        </div>
      </noscript>

      <section id="films" className={`${styles.section} ${styles.films}`}>
        <h2>Films, at the place itself</h2>
        <p className={styles.lead}>
          Short documentaries you can share instead of a photo. Every sentence links to its source.
        </p>
        <div className={styles.reel}>
          {FILMS.map((f) => (
            <FilmLink key={f.href} href={f.href}>
              <figure>
                <Image src={f.picture} alt={f.alt} fill sizes="(max-width: 820px) 100vw, 50vw" />
              </figure>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </FilmLink>
          ))}
        </div>
        <Link href="/films" className={styles.more}>
          More films
        </Link>
      </section>

      <section id="how" className={styles.section}>
        {/* The questions and kinds of stories used to be here: old links still arrive. */}
        <span id="faq" />
        <span id="lenses" />
        <h2>You can check everything here</h2>
        <div className={styles.how}>
          {CHECKS.map((c) => (
            <div key={c.title}>
              <h3>{c.title}</h3>
              <p>{c.text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <ul>
          {PAGES.map((l) => (
            <li key={l.href}>
              <Link href={l.href} prefetch={false}>
                {l.label}
              </Link>
            </li>
          ))}
          {OUTSIDE.map((l) => (
            <li key={l.href}>
              <a href={l.href}>{l.label}</a>
            </li>
          ))}
        </ul>
        <div id="archive">
          <h2>Past editions</h2>
          <ul>
            {editions.map((d) => (
              <li key={d}>
                <Link href={`/edition/${d}`} prefetch={false}>
                  {dayMonth(d)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <p>
          Buildings, streets and water:{" "}
          <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> (ODbL),
          through <a href="https://protomaps.com">Protomaps</a>. Ground: SRTM, GMTED2010 and 3DEP
          courtesy of the U.S. Geological Survey, ETOPO1 from NOAA. Flags: public domain, from
          Wikimedia Commons. Letters: Archivo (OFL). Code: MIT.
        </p>
      </footer>
    </div>
  );
}
