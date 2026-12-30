# Earthlog: data sources, licences and credits

Researched 2026-11-04. Endpoints marked ✅ were called successfully from the dev machine on that date, with no key. Licences marked **verify** need a check against the primary source before they're relied on.

**Rule:** a source's data is bundled into `public/scenes/` only if its licence allows redistribution. Every bundle's `sources.json` and the in-app credits panel carry the attribution.

## v0.1 sources (today)

| Layer | Source | Access | History | Resolution | Licence | Bundled? |
| --- | --- | --- | --- | --- | --- | --- |
| Satellite imagery (day) | **NASA GIBS** WMTS, e.g. `VIIRS_SNPP_CorrectedReflectance_TrueColor` ✅ | No key; tiles loaded by the browser | 2000 on (MODIS), 2012 on (VIIRS) | Daily, about 250 m | NASA data has no copyright; credit NASA GIBS / Worldview | No (streamed tiles) |
| Night lights | **NASA GIBS** `VIIRS_SNPP_DayNightBand_At_Sensor_Radiance` (`GoogleMapsCompatible_Level8`) ✅ | No key | 2012 on | Nightly, about 750 m | As above | No (streamed tiles) |
| Earthquakes | **USGS** FDSN event API ✅ | No key; at most 20,000 events per query | 100+ years | Per event, to the second | US public domain; credit USGS | **Yes** |
| Internet connectivity | **IODA** v2 API (Georgia Tech) ✅ (CORS allows browser fetch) | No key; at most 31 days per query (unverified) | Several years | 5–30 min signals: Google traffic (`gtr`, `gtr-norm`), telescope (`merit-nt`), BGP, active probing | **No explicit licence found**, copyright Georgia Tech Research Corp. → **verify**; see "Open question" | See below |
| Public attention | **Wikimedia** pageviews REST API ✅ | No key; requires a `User-Agent` | Jul 2015 on (REST), Dec 2007 on (dumps) | **Daily** via REST (hourly only via dumps) | CC0 | **Yes** |
| Country outlines | **Natural Earth** 1:110m admin-0 | Download once | n/a | 1:110m | Public domain | **Yes** |
| Country shapes for the flags | **Natural Earth** 1:10m admin-0, disputed areas and admin-1 (`nvkelso/natural-earth-vector`, pinned commit `ca96624`) ✅ | Download once, `scripts/flags.ts` | n/a | 1:10m, drawn at 1,400 pixels at most | Public domain (https://www.naturalearthdata.com/about/terms-of-use/, checked 29 December 2026) | **Yes** (`public/geo/flags/`) |
| Flags | **hampusborgos/country-flags** (SVGs from Wikimedia Commons, pinned commit `c09927e`) ✅ | Download once, `scripts/flags.ts` | n/a | Vector, true proportions | Public domain: its README says "flags are in public domain", `package.json` says `"license": "PD"` (checked 29 December 2026). There is no separate LICENSE file. Some states limit how their flag may be *used*; we use it only to say where something happened | **Yes**, cut to each country's shape |
| News (daily replay) | **Wikipedia, Portal:Current events/<date>** via the MediaWiki API (`action=parse&prop=wikitext`) ✅ | No key; `User-Agent` sent | Daily pages back to 1990s | Per story, **date only, no time of day** | **CC BY-SA 4.0**: story text bundled with attribution and a link to the exact revision; captions adapted from it are shared under the same licence | **Yes** |
| News places | **Wikipedia GeoData** (`prop=coordinates&colimit=max&coprop=type\|dim\|country`) ✅ | No key | n/a | Place coordinates of linked pages, with a place type (city, adm1st, landmark, country…) | Facts; credited with Wikipedia | **Yes** (coordinates only) |
| Storms | **NASA EONET v3** `events` ✅ | No key | 2015 on | 6-hourly fixes from the tracking agency (e.g. JTWC), with wind in knots | NASA, no copyright; credit EONET and the agency | **Yes** |
| Outage detection | **IODA** `/v2/outages/events` ✅ | No key | As IODA | Algorithmic outage events per country, with a score | As IODA | Only to pick countries; we show each country's own signal |
| Fires (if a key exists) | **NASA FIRMS** VIIRS 375 m | Free `MAP_KEY`, used at bake time only; 5,000 transactions per 10 min | 2012 on (VIIRS) | Per satellite pass | NASA, no copyright; credit NASA FIRMS | **Yes** |

## Story sources for editions and lenses (verified 2026-11-04)

| Use | Source | Access | Verified with | Licence | Bundled? |
| --- | --- | --- | --- | --- | --- |
| **What the world read** (story discovery, heat) | Wikimedia feed API `api.wikimedia.org/feed/v1/wikipedia/en/featured/YYYY/MM/DD` → `mostread` (the *previous* day's top articles with view counts) | No key; `User-Agent` | 4 Nov feed → 3 Nov list: Jesús de Miguel 585k, 2026 United States elections 455k, a Learjet crash, *Jailer 2*, Patrick Stewart… | Pageview counts CC0; article descriptions CC BY-SA | Yes (counts, titles) |
| **What the news reported** | Wikipedia *Current events* (above) | No key | 14 sourced stories for 3 Nov | CC BY-SA 4.0 | Yes |
| **Readers by language** (curiosity map, attention spikes) | `prop=langlinks` + Wikimedia REST `metrics/pageviews/per-article/<lang>.wikipedia/all-access/user/<title>/daily/…` | No key | Spanish Wikipedia, Jesús de Miguel: 33 → 1,006 views (2 → 3 Nov) | CC0 | Yes |
| **Facts about people, companies, works, places** | Wikidata SPARQL `query.wikidata.org/sparql` | No key; `User-Agent`; 60 s query limit | OpenAI: HQ San Francisco (with coordinates), founded 2015-12-08, 4,500 staff, revenue series with dates | **CC0** | Yes |
| **Story type** (lens choice) | Wikipedia `pageprops` → Wikidata item → `instance of` (P31) | No key | Patrick Stewart → Q16296; *Jailer 2* → Q133255153; the Learjet crash → Q141966885 | CC0 | n/a |
| **Accident and event sites** | Wikipedia GeoData on the event's own article | No key | 2026 Palm Beach County Learjet 60 crash: 26.633°N, 80.113°W | Facts | Yes |
| **Election results** | Wikipedia election articles, e.g. `2026_United_States_Senate_elections` (per-state rows: winner, party, "hold"/"gain") and the House article (per district) | No key | Senate article: per-state winners and "Republican hold" marks; races not yet called are marked as such | CC BY-SA 4.0 (results cite their outlets) | Yes |
| **State and province shapes** | Natural Earth 1:50m admin-1 | Download once (2.3 MB) | GeoJSON reachable | Public domain | Yes (simplified) |
| **US congressional districts** | US Census cartographic boundaries `cb_2024_us_cd119_5m.zip` | Download once (2.1 MB) | Reachable | Public domain | Yes (simplified) |
| **Country indicators** | World Bank API `api.worldbank.org/v2/country/<ISO>/indicator/<id>?format=json` | No key | Australia inflation series | **CC BY 4.0** | Yes |
| **Tech heat** | Hacker News API (`hacker-news.firebaseio.com/v0/…`) | No key | Top stories list | No licence stated: **links and counts only, no text** (unverified) | Counts only |
| **Space launches** | Launch Library 2 (`ll.thespacedevs.com/2.3.0/launches/…`) | No key; free tier rate-limited (about 15 requests/hour, unverified) | Previous launches list | **Unverified**: check terms before bundling | TBD |

**Deep-replay sources (verified 2026-11-04):**

- **USGS event detail** (`/fdsnws/event/1/query?eventid=<id>&format=geojson`) lists products per quake: `shakemap` (`cont_mmi.json` intensity contours, `rupture.json`, `stationlist.json`), `finite-fault` (`FFM.geojson`), `dyfi` (`dyfi_geo_10km.geojson`, `dyfi_plot_numresp.json` responses over time), `losspager` (`exposures.json`, `cities.json`, `alerts.json`). Public domain.
- **GIBS geostationary imagery** at exact times (5–10 minute steps): `GOES-East_ABI_GeoColor`, `GOES-West_ABI_GeoColor` (`GoogleMapsCompatible_Level7`, PNG), `Himawari_AHI_Band3_Red_Visible_1km` (Level7). A **rolling window**: 2026-08-01 works, March 2025 and October 2024 return 404. About one request in three returns a spurious 404, so clients must retry.

**Not used (verified 2026-11-04):** **GDELT DOC API** answered HTTP 429 ("one request every 5 seconds") to every request, even when paced, so a nightly job can't rely on it. News is ranked by category and source count instead. Revisit with GDELT's bulk files.

**Decision: IODA (2026-11-04, Abdelah).** We bundle the small, normalised series with clear attribution and a link to IODA, in a free, non-commercial, open-source project. We don't email first. **If IODA ever asks**, we switch to having the browser fetch their API at view time (CORS echoes the requesting origin, verified 2026-11-04), so nothing is redistributed.

## News outlets (verified 2026-11-08, ADR-0017)

Read on every news run (every 30 minutes) from each outlet's **official public RSS feed** (`pnpm news`, `.github/workflows/news.yml`). Only the **headline, the link and the time** are kept, for **72 hours** (`public/now/now.json`); never the article or its summary. Every headline is shown with the outlet's name and links to the outlet's own article; the edition credits each outlet with a link to its home page.

| Outlet | Feed | Terms found | Notes |
| --- | --- | --- | --- |
| BBC News | `feeds.bbci.co.uk/news/world/rss.xml` | "We encourage the use of BBC News feeds as part of a website"; attribute "BBC News"; no logos (https://www.bbc.co.uk/news/10628494) | Explicitly allowed |
| AllAfrica | `allafrica.com/tools/headlines/rdf/latest/headlines.rdf` | Headlines on a website with attribution and a link to the AllAfrica home page or section (https://allafrica.com/misc/tools/rss.html) | Explicitly allowed; headlines start with the country ("Kenya: …") |
| NPR | `feeds.npr.org/1004/rss.xml` | Display, excerpt and link on a personal or 501(c)(3) site; say "NPR"; do not redistribute the feed (https://www.npr.org/about-npr/179876898/terms-of-use) | Non-commercial, credited; the raw feed is never republished |
| The Guardian | `theguardian.com/world/rss` | Site terms: personal, non-commercial use (archived feeds help page; live page blocked by a bot check: **unverified live**) | |
| Al Jazeera | `aljazeera.com/xml/rss/all.xml` | No RSS terms; general terms: personal, non-commercial; no storing without permission (https://www.aljazeera.com/terms-and-conditions) | Kept 72 h only, headline and link |
| DW | `rss.dw.com/rdf/rss-en-all` | Feed list at https://www.dw.com/en/rss-feeds/a-68693346; no terms stated (**unverified**) | |
| France 24 | `france24.com/en/rss` | Terms page blocked (**unverified**) | |
| Sky News | `feeds.skynews.com/feeds/rss/world.xml` | Feed list at https://news.sky.com/info/rss; no terms stated; feed says "All Rights Reserved" (**unverified**) | |

### Added on 29 December 2026 (feeds and terms checked that day)

Freshness is what the feed held at 07:09 UTC: how many items, and how many of them from the last 24 hours.

| Outlet | Feed | Items (24 h) | Owner | Terms found |
| --- | --- | --- | --- | --- |
| The Mainichi (Japan) | `mainichi.jp/rss/etc/english_latest.rss` | 20 (20) | The Mainichi Newspapers Co., private | RSS terms: "Use of our RSS service for commercial purposes is prohibited" (https://mainichi.jp/english/rss/); copyright page: permission needed "for all purposes other than personal or non-commercial" (https://mainichi.jp/english/info/copyright_en.html). **Non-commercial allowed.** Carries agency stories (AP, Kyodo) |
| Bangkok Post (Thailand) | `bangkokpost.com/rss/data/thailand.xml` | 10 (10) | Bangkok Post PCL, listed company | **Explicitly allowed**: websites may republish the feeds' headlines and summaries with a link, but not news from AP, AFP and Reuters (https://www.bangkokpost.com/terms, section 7). So only the Thailand feed is read, never "world" or "top stories" |
| Hong Kong Free Press | `hongkongfp.com/feed/` | 30 (9) | Non-profit, funded by readers | Feed linked from the site's menu; the terms page (https://hongkongfp.com/privacy-policy/) says nothing about headlines or RSS (**unverified**). Carries AFP stories, labelled |
| MercoPress (Uruguay) | `en.mercopress.com/rss/` | 10 (6) | Not stated on its site (**unverified**) | Feeds page offers them to subscribers, with "a link back to the main article" (https://en.mercopress.com/feeds); no other terms found |
| Buenos Aires Times (Argentina) | `batimes.com.ar/feed` | 100 (9) | Perfil, private | No terms page found; robots.txt lists the feed as a sitemap (**unverified**). Carries AFP and Bloomberg stories |
| Jamaica Observer | `jamaicaobserver.com/app-feed-category/?category=international-news` (its world and Caribbean desk) | 25 (10) | ATL Group (Adam Stewart), private | **Explicitly allowed** for non-commercial use: credit the site, link straight to the article with no page in between, don't change the text, no advertising with it (https://www.jamaicaobserver.com/rssfeeds/) |
| Premium Times (Nigeria) | `premiumtimesng.com/category/news/headlines/feed` (the main feed also carries paid "Promoted Stories") | 15 (12) | Published by Dapo Olorunyomi; no public funder or owner stated on its site (**unverified**) | No terms page found, only a copyright line (**unverified**) |
| PNG Post-Courier (Papua New Guinea) | `postcourier.com.pg/feed/` | 10 (10) | News Corp Australia (majority) | No terms page found, only a copyright line (**unverified**) |

Sport, culture and opinion items are left out where a feed marks them (`skip` in `src/scene/outlets.ts`).

**AllAfrica republishes other newsrooms' articles** (Premium Times and DW were both seen on 29 December 2026). Its copy of an article we also have from its source is dropped (`scripts/news/reprints.ts`): one report is not two outlets agreeing.

**Checked on 29 December 2026 and left out because of their terms:** RNZ ("for personal use only. No audio or text from these may be posted to a web site", https://www.rnz.co.nz/rss), The Straits Times (no display or linking on another website without permission, https://www.sph.com.sg/tnc/website), South China Morning Post (no automated access, metadata included, https://www.scmp.com/terms-conditions), The Times of India (no displaying or aggregating, https://timesofindia.indiatimes.com/rss.cms), The Indian Express (https://indianexpress.com/rss/), Deccan Herald (https://www.deccanherald.com/terms), Hindustan Times (https://www.hindustantimes.com/termsofuse), Dawn (https://dawn.com/news/1342354/reproduction-copyrights), The Japan Times (permission and a fee, https://japantimes.co.jp/republishing), Yonhap (https://en.yna.co.kr/aboutus/copyright), The Korea Herald, Taipei Times (https://www.taipeitimes.com/Service), Free Malaysia Today (https://www.freemalaysiatoday.com/disclaimers-copyright), Philippine Star (https://www.philstar.com/copyright-notice), Daily Maverick (https://www.dailymaverick.co.za/terms-and-conditions/), Africanews (https://www.euronews.com/terms-and-conditions), Buenos Aires Herald, Islands Business, The West Australian (https://thewest.com.au/terms), ABC News Australia (personal, non-commercial, no republishing without permission; read from an archived copy of https://help.abc.net.au/hc/en-us/articles/360001548096-ABC-Terms-of-Use). The Hindu's terms contradict themselves (credited non-commercial use allowed, automated collection and storing not: https://www.thehindu.com/termsofuse/), so it is out until it says yes. **State-owned, not added:** CNA (Mediacorp, Singapore) and Agência Brasil (EBC, Brazil).

Not usable: Reuters (feeds closed in 2020), AP (no public feed, 403), CNN (feed frozen since 2023), NHK English (404). If any outlet objects, it is removed from `src/scene/outlets.ts`.

| Gazetteer | Source | Licence |
| --- | --- | --- |
| Cities (3,088 with 100k+ people or a capital) | Natural Earth 10m populated places v5.1.2 | Public domain |
| Regions (131: Gaza Strip, Darfur, US states…) | Wikipedia article coordinates (`prop=coordinates`) | Facts |
| States and provinces (2,821) | Natural Earth 10m admin-1 v5.1.2 | Public domain |
| Towns of 100k+ people that Natural Earth lacks (1,603, e.g. Leverkusen) | Wikidata (`query.wikidata.org/sparql`: name, coordinates, country, population) | CC0 (https://www.wikidata.org/wiki/Wikidata:Licensing) |

## The living Earth on Now (verified 2026-11-09, ADR-0022)

Collected every hour with the headlines (`scripts/live.ts` → `live.json` on the `now-data` branch):

- **USGS summary feeds** `earthquakes/feed/v1.0/summary/4.5_day.geojson` and `significant_week.geojson`: GeoJSON features with `properties {mag, place, time (ms), url}` and `coordinates [lon, lat, depthKm]`. Public domain (U.S. Government work); credit USGS. Shown as measured: magnitude, depth, time, USGS's own place name.
- **NASA EONET v3** `api/v3/events?status=open&days=10`: open events with `categories[{id}]`, `sources[{id}]` (the reporting agency: JTWC for storms, IRWIN for US wildfires) and point fixes with `magnitudeValue`/`magnitudeUnit` ("kts", "acres"). Only severe storms, wildfires and volcanoes are kept, each at its latest fix, dated: an open event's last fix can be days old, and the card says when it was. NASA data, no copyright; credited with the agency.

## Gotchas found

- **Times:** IODA uses Unix seconds, and USGS uses epoch milliseconds or ISO. Everything is normalised to ISO UTC at bake time.
- **The Wikipedia article title changes.** The REST API wants the *current* title (redirects resolved), and views on the event day may sit under an older title. Bakers resolve redirects and sum across them.
- **Story-film base globe:** GIBS `BlueMarble_ShadedRelief_Bathymetry` (static, `GoogleMapsCompatible_Level8`, JPEG; NASA, no copyright). Graded in the client (brightness, contrast, saturation). Don't add Cesium's bloom on top: it turns the deep-blue ocean into yellow-red noise (seen 2026-11-04).
- **Sports infoboxes vary by sport** (`Infobox horse race`, `Infobox football tournament`…). The sports lens reads any infobox and maps several key spellings to one label (`winning horse`, `winner`, `champion` → Winner).
- **Films and series on Wikidata are thin when new** (verified 2026-11-05: *Jailer 2*, *Ramayana: Part 1* have no filming locations, P915; the *Dancing with the Stars* season item has only P31). The culture lens reads the article instead: the infobox for credits, the Filming section's links for places. Studios and networks often lack Wikipedia coordinates (Sun Pictures, ABC); their Wikidata headquarters (P159) gives the point.
- **TV season infoboxes nest a second infobox** (`module1 = {{Infobox reality competition season | host = … | judges = …}}`), and infobox lists come as `{{Plainlist}}`, `{{ubl}}` or `<br />`; dates as `{{Film date|2026|10|27|Academy Museum|2026|11|05|worldwide}}`.
- **Birthplace → country:** a coastal city can fall just outside the simplified Natural Earth outline (Thiruvananthapuram). Use the outline the point is closest to, never the nearest label point (that one is Sri Lanka's).
- **GIBS tile matrix sets differ per layer:** for example, the night-lights layer exists at `Level8`, not `Level7`. Layer metadata comes from GIBS `GetCapabilities`, not guesses.
- **IODA signals measure connectivity, not people.** Narration says "internet traffic fell to 54% of normal", never "54% of people lost internet".
- **IODA's copyright line**, verbatim in each response: "Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved." Bakers copy it into `sources.json`, next to our attribution (see the decision above).
- **IODA country names** are formal ("Iran (Islamic Republic Of)"); bakers use Natural Earth's names instead.
- **Natural Earth gives disputed ground to whoever holds it** (Crimea to Russia, Srinagar to India, Laayoune to Morocco, the Golan to Israel). `scripts/flags.ts` cuts every area in `src/scene/disputed.json` out of every flag. Its disputed-areas file has no Tunb islands and only old front lines for Donetsk and Luhansk, and two names in it start with an invisible byte-order mark.
- **Natural Earth `ISO_A2` is "-99" for France and Norway.** Use `ISO_A2_EH`. Two disputed areas have no code at all and are skipped.
- **Night passes don't always exist.** For the Iberian blackout night, Suomi NPP's day-night band returns no data over Spain on 2025-04-29, and NOAA-20's pass (around 01:30 local) shows Madrid already lit. A replay with no usable pass shows the Black Marble composite, **labelled on screen** as "a typical night, not this one".
- **The best minute-by-minute outage signal is `ping-slash24`** (responsive /24 address blocks, every 10 min). `gtr-norm` (Google traffic, every 30 min) is better for attention events like a final, because people stop searching to watch.
- **Wikipedia's coordinates lookup returns at most 10 results per request** unless `colimit=max` is set; without it, most stories fell back to country level.
- **Country pages don't always carry coordinates** ("United States" has none). Bakers fall back to Natural Earth's label point, matching names through aliases ("United States" = "United States of America").
- **News digests give dates, not times.** Report evidence carries `precision: "day"`; captions for news state no clock time, and the story card says "time of day not recorded".
- **The Wikimedia feed sometimes omits `mostread`.** The downloader refuses to cache an incomplete answer and retries (seen 2026-11-04).
- **An article's "normal" readership** comes from the per-article pageviews API, 60 to 8 days before the day. A 404 means the article had no views then: it's new.
- **Most-read lists include noise:** the Main Page, `Special:` pages and lists like "Deaths in 2026". The builder drops them by title and by Wikidata type ("Wikimedia list article").
- **Election infoboxes** (`{{Infobox election}}`, `{{Infobox legislative election}}`) share `partyN`, `leaderN`, `percentageN`, `seatsN`, `seats_beforeN`, `last_electionN`, `majority_seats`, `turnout`, `last_update`. `last_electionN` can be "New": not a number.
- **US race tables** mark a called race's winner with `{{aye}}`; no `{{aye}}` means not called. The same race appears in prediction and retirement tables too, so the row with a winner wins. Minnesota's Democrats appear as "(DFL)". Governor rows write "[[2026 Alabama gubernatorial election|Alabama]]" (state before office).
- **Infobox totals run ahead of race tables:** at 9:15 AM ET on 4 Nov the House infobox showed 231–139 while the race tables still had 97 districts uncalled. Films show both, each labelled with its own timestamp.
- **US Census TIGERweb** (`tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb`): `Legislative/MapServer/0` is the 120th Congress (2026) districts, `State_County/MapServer/0` the states; `f=geojson` with `maxAllowableOffset` returns simplified lon/lat polygons (districts 269 KB, states 64 KB). Public domain.
- **Party colours:** Wikidata P465 ("sRGB colour hex triplet") on the party's item, e.g. Democratic `003CBA`, Republican `E9151E`. Dark colours are lightened for the dark globe.
- **Wikidata claim qualifiers carry a life's dates:** P580 (start time), P582 (end time), P585 (point in time), e.g. each club on P54 "member of sports team". Organisations rarely have coordinates themselves: use P115 (home venue), P159 (headquarters), P276 (location) or P131 (located in), then the country.
- **Page-view spikes on brand-new or obscure articles are meaningless as ratios** (585,060 vs a usual 3 a day). Captions say "almost nobody read it in the weeks before" when the normal level is under 50 a day.
- **Why a story trends, without AI:** editors write the news into the article within hours. `prop=revisions&rvstart=<3 days before>&rvdir=older` gives the earlier revision to compare with; the sentences added since, or dated near the day, say what happened (de Miguel's collision, Simmons' trade, AO3's outage). Year-less dates ("on October 29") are trusted only in newly added sentences; plots, casts and lists are skipped.
- **Company numbers on Wikidata** (P2139 revenue, P2295 net income, P1128 employees) are quantities with a unit (a currency item whose P498 is the ISO code) and a P585 date. Quality varies: OpenAI's revenue mixes millions and bare thousands. Films drop values more than 50× off the series median and say how many.
- **Hacker News search** (`hn.algolia.com/api/v1/search_by_date`, `restrictSearchableAttributes=title`, `typoTolerance=false`) is still forgiving, so titles are re-checked for the name as a whole word. Search the opening's short name too ("Archive of Our Own (AO3)"): titles use it. No licence stated: counts, and the top story's title as a link.
- **AWS Terrain Tiles** (`elevation-tiles-prod`, terrarium PNG: height = R·256 + G + B/256 − 32768 m) send **no CORS header**, so they are baked into story bundles (`scripts/bake/terrain.ts`, decoded with Node's zlib). Licence: per source, all redistributable with attribution (verified 2026-11-05, tilezen/joerd `docs/attribution.md`); SRTM, GMTED2010 and 3DEP are USGS public domain with credit requested.
- **USGS event detail** (`fdsnws/event/1/query?eventid=…&format=geojson`, verified 2026-11-05): `products.shakemap[0].contents["download/cont_mmi.json"]` (intensity contours, MultiLineString with `value` and `color`), `download/rupture.json` (fault model, MultiPolygon), `products.losspager[0].contents["json/exposures.json"]` (people exposed per MMI) and `json/cities.json` (estimated MMI per city); `properties.felt` = DYFI responses, `alert` = PAGER level. Details are revised for days (cache: 6 hours); product file URLs are versioned (kept forever).
- **World Bank** (`api.worldbank.org/v2`): `country/all/indicator/<id>?date=2010:2026&per_page=20000` returns every country at once; `country?per_page=400` gives regions (drop "Aggregates"; some names end with a space). Indicators used: `FP.CPI.TOTL.ZG` inflation, `NY.GDP.MKTP.KD.ZG` growth, `SL.UEM.TOTL.ZS` unemployment. Annual, so captions name the year. CC BY 4.0.
- **The MODIS sensors are ending** (Terra around February 2027, Aqua around September 2027). Prefer VIIRS layers.

## Later sources (backlog)

| Layer | Source | Licence | Notes |
| --- | --- | --- | --- |
| Flights | adsb.lol `globe_history_*` (GitHub releases) | ODbL 1.0 (attribution and share-alike) | 2023 on; hundreds of GB per year → needs a regional pre-filter. OpenSky's terms rule it out for a public app |
| Ships | NOAA MarineCadastre; Danish and Norwegian AIS | CC0 / PSI / NLOD (verify) | No free *global* history |
| News | GDELT 2.0 bulk files (15 min, since 2015) | Open use with citation | Use bulk files, not the rate-limited APIs. Show links, not article text |
| Storms | IBTrACS, NHC HURDAT2 | Public domain | 3–6 h tracks, interpolated (labelled) |
| Weather | ERA5 (CC BY 4.0 since July 2025) | CC BY | Slow CDS queue; pre-bake |
| Outages (alt) | Cloudflare Radar | API data CC BY-NC 4.0 | Free token; non-commercial (fine for us), attribution |
| Grid (EU) | ENTSO-E Transparency | Only the "free re-use" list | Token; the Iberian blackout timeline is in their factual report |
| Conflict | UCDP GED | CC BY 4.0 (verify) | ACLED's terms forbid redistribution: don't use it |

## City films (ADR-0032)

- **Hong Kong Immigration Department, Statistics on Daily Passenger Traffic.** CSV https://www.immd.gov.hk/opendata/eng/transport/immigration_clearance/statistics_on_daily_passenger_traffic.csv, dataset https://data.gov.hk/en-data/dataset/hk-immd-set5-statistics-daily-passenger-traffic. Passenger trips (not people) per day, control point and direction since 2021. Terms https://data.gov.hk/en/terms-and-conditions (read 29 December 2026): free reuse, also commercial, with attribution. Credit: "Immigration Department, the Government of the Hong Kong SAR, DATA.GOV.HK".
- **OpenStreetMap through OpenFreeMap (city models).** Vector tiles, zoom 14; the current address is read from https://tiles.openfreemap.org/planet. Data ODbL 1.0, so a baked model that is a derived database is shared under ODbL too. Tile schema OpenMapTiles (code BSD 3-Clause, design CC BY 4.0). Credit asked for at https://openfreemap.org/: "OpenFreeMap © OpenMapTiles Data from OpenStreetMap". Free, no key. Only the baker downloads; visitors never contact it.
- **OpenStreetMap through Protomaps (places, `public/places/`).** Protomaps' daily build of the whole planet, one PMTiles archive; the newest build is read from `https://build-metadata.protomaps.dev/builds.json` (the list behind https://maps.protomaps.com/builds). `scripts/bake/place.ts` cuts out only the zoom 15 tiles of one square with range requests, at most four at once, and keeps them in `.cache/places/`. Its docs describe extracting an area as the way to use the builds and ask sites not to link to them (https://docs.protomaps.com/basemaps/downloads, read 2026-12-30), so visitors never contact it. They state no usage limit; builds are kept for about a week. Licence: ODbL 1.0, "OpenStreetMap attribution required"; the baked files are shared under ODbL too. Credit on screen: "© OpenStreetMap contributors", with Protomaps named beside it. Building heights: mapped heights, or worked out from the number of floors (Protomaps, as its values show: 3 metres a floor plus 2). Buildings with neither are counted in the file (`estimatedHeights`) and drawn at a usual height, and the page must say so.
- **Ground of the places: AWS Terrain Tiles**, the same source as above, zoom 13. The credit must name Terrarium's own sources (tilezen/joerd `docs/attribution.md`, read 2026-12-30). For the United States: 3DEP; elsewhere on land: SRTM and GMTED2010, courtesy of the U.S. Geological Survey; sea: ETOPO1, U.S. National Oceanic and Atmospheric Administration. A place in Europe, Canada, Mexico, Australia, New Zealand, Norway, Austria, the United Kingdom or the Arctic also needs that region's line from the same page (for Europe: "Produced using Copernicus data and information funded by the European Union - EU-DEM layers"). Holes in the source are filled from their neighbours and counted in the file (`filledGround`).
- **OpenFreeMap: no new downloads.** Its terms of 19 December 2026 (https://openfreemap.org/tos/) forbid collecting data "in automated ways", except downloads of an area that an app's user starts. The city models baked from it before are listed above.
- **Terrain Tiles (Tilezen joerd, AWS), also for city models.** 247 of 46,225 Hong Kong ground heights were holes in the source, filled from neighbours. The heights are lowered to approximate bare ground.

## Open models in the news job (ADR-0034)

- **Judge:** `cross-encoder/nli-deberta-v3-xsmall`, revision `a150876415327c80daeff35ca6f68f5ed8cf5c24`, Apache-2.0 (stated on its own card, read 30 December 2026). The authors' own quantized ONNX file, checked by hash in `scripts/brain/models.ts`. It reads our captions against the words they cite and reports. Its files are never served to visitors.
