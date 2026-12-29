// The news outlets Earthlog reads, through their official public RSS feeds (ADR-0017).
// Only the headline, link and time of each item are kept; every headline links to the
// outlet's own article. Feed URLs and terms were checked on 2026-11-08, the outlets added
// later on 2026-12-29 (ADR-0017 and docs/DATA-SOURCES.md).
// `region` is where the outlet is based: it shows whose eyes a story was seen through and
// which stories only one part of the world covered ("blind spots").

export const REGIONS = [
  "Europe",
  "North America",
  // Where the outlet is based, so it needs no match in regions.ts, which files stories.
  "Latin America and the Caribbean",
  "Middle East",
  "Africa",
  "Asia",
  "Oceania",
] as const;
export type Region = (typeof REGIONS)[number];

export interface Outlet {
  id: string;
  name: string;
  region: Region;
  homepage: string;
  feed: string;
  /** It republishes other outlets' articles: its copy of one is not a second report. */
  republishes?: true;
  /** Items left out, matched against "section | link | headline": sport, culture, opinion. */
  skip?: RegExp;
}

export const OUTLETS: Outlet[] = [
  {
    id: "bbc",
    name: "BBC News",
    region: "Europe",
    homepage: "https://www.bbc.com/news",
    feed: "https://feeds.bbci.co.uk/news/world/rss.xml",
  },
  {
    id: "guardian",
    name: "The Guardian",
    region: "Europe",
    homepage: "https://www.theguardian.com/world",
    feed: "https://www.theguardian.com/world/rss",
  },
  {
    id: "sky",
    name: "Sky News",
    region: "Europe",
    homepage: "https://news.sky.com/world",
    feed: "https://feeds.skynews.com/feeds/rss/world.xml",
  },
  {
    id: "dw",
    name: "DW",
    region: "Europe",
    homepage: "https://www.dw.com/en",
    feed: "https://rss.dw.com/rdf/rss-en-all",
  },
  {
    id: "france24",
    name: "France 24",
    region: "Europe",
    homepage: "https://www.france24.com/en/",
    feed: "https://www.france24.com/en/rss",
  },
  {
    id: "aljazeera",
    name: "Al Jazeera",
    region: "Middle East",
    homepage: "https://www.aljazeera.com",
    feed: "https://www.aljazeera.com/xml/rss/all.xml",
  },
  {
    id: "npr",
    name: "NPR",
    region: "North America",
    homepage: "https://www.npr.org/sections/world/",
    feed: "https://feeds.npr.org/1004/rss.xml",
  },
  {
    // Aggregates African outlets; its terms allow headlines on a website with attribution and
    // a link to its home page (https://allafrica.com/misc/tools/rss.html): the site's outlet
    // credits link every outlet's home page.
    id: "allafrica",
    name: "AllAfrica",
    region: "Africa",
    homepage: "https://allafrica.com/",
    feed: "https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf",
    republishes: true,
  },
  {
    // Its RSS terms allow non-commercial use (https://mainichi.jp/english/rss/).
    id: "mainichi",
    name: "The Mainichi",
    region: "Asia",
    homepage: "https://mainichi.jp/english/",
    feed: "https://mainichi.jp/rss/etc/english_latest.rss",
    // Its links carry the desk: sport, editorials, the Sunday culture page. Market reports
    // come with their category stuck to the headline ("… vs yen Category: Economy").
    skip: /\/0(sp|op|su)\/|\bCategory: /,
  },
  {
    // Its terms allow websites to show the feeds' headlines with a link, except stories from
    // news agencies (https://www.bangkokpost.com/terms, section 7). So the Thailand feed,
    // which its own newsroom writes, and not "world" or "top stories", which carry AFP.
    id: "bangkokpost",
    name: "Bangkok Post",
    region: "Asia",
    homepage: "https://www.bangkokpost.com/",
    feed: "https://www.bangkokpost.com/rss/data/thailand.xml",
  },
  {
    id: "hkfp",
    name: "Hong Kong Free Press",
    region: "Asia",
    homepage: "https://hongkongfp.com/",
    feed: "https://hongkongfp.com/feed/",
    skip: /^(Arts, Lifestyle & Events|Opinion)\b/,
  },
  {
    id: "mercopress",
    name: "MercoPress",
    region: "Latin America and the Caribbean",
    homepage: "https://en.mercopress.com/",
    feed: "https://en.mercopress.com/rss/",
  },
  {
    id: "batimes",
    name: "Buenos Aires Times",
    region: "Latin America and the Caribbean",
    homepage: "https://www.batimes.com.ar/",
    feed: "https://www.batimes.com.ar/feed",
    skip: /\/news\/(opinion-and-analysis|op-ed|culture|sports)\//,
  },
  {
    // Its RSS terms allow non-commercial use with credit, the headline unchanged and a link
    // straight to the article (https://www.jamaicaobserver.com/rssfeeds/). The world and
    // Caribbean desk: its "latest" feed mixes in show business and local sport.
    id: "jamaicaobserver",
    name: "Jamaica Observer",
    region: "Latin America and the Caribbean",
    homepage: "https://www.jamaicaobserver.com/",
    feed: "https://www.jamaicaobserver.com/app-feed-category/?category=international-news",
  },
  {
    // The headlines desk: the main feed also carries paid "Promoted Stories" and columns.
    id: "premiumtimes",
    name: "Premium Times",
    region: "Africa",
    homepage: "https://www.premiumtimesng.com/",
    feed: "https://www.premiumtimesng.com/category/news/headlines/feed",
    skip: /\| EDITORIAL\b/,
  },
  {
    id: "postcourier",
    name: "PNG Post-Courier",
    region: "Oceania",
    homepage: "https://www.postcourier.com.pg/",
    feed: "https://www.postcourier.com.pg/feed/",
  },
];

const BY_ID = new Map(OUTLETS.map((o) => [o.id, o]));

export function outletById(id: string): Outlet | undefined {
  return BY_ID.get(id);
}
