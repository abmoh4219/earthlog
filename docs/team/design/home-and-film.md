# Home, list and film: build spec

29 December 2026. **Abdelah said yes on 29 December: build it, the flag in today's films first.** Look at `.cache/design/final/overview-phone.png` and `overview-desk.png` first. The mockup is `.cache/design/final/index.html?v=<view>&k=<story>` (views are listed at the end). Where this page and `identity.md` differ, this page wins.

Marked **[untested]**: a proposal nobody has rendered or run yet.

## 1. The flag fills the country

A flag means **where it happened**, never who did it. It is the one burst of colour, so nothing else on the screen has any: no accent, no second flag at the marker, in the caption or in the desktop story list.

| Case | What the globe shows |
| --- | --- |
| Story in a town | flag over the whole country, thin border, white point on the town, label with the country's name |
| Story about a whole country | flag and border; no point, no label (the big name already says it) |
| **People died** | **border only, no flag.** The place name is lighter and smaller |
| Disputed ground | the name and the plain ground: no flag, no border, for every side alike |
| Sea, orbit, worldwide, unclear place | the name and the plain horizon, no point |
| Two or more countries | border of each, no flags. My judgement: two filled flags side by side read as a match or a war map **[untested]** |

**How it is made.** A script bakes one picture per country: the flag cut to the country's shape on a plain longitude and latitude box, transparent outside. The globe's screen shader reads it (`air.mjs`, the block under `uFlag`). It is not a Cesium imagery layer: our colour grading would treat its blue as sea and its white as ice.

- **Outlines:** Natural Earth 1:10m (public domain). **Flags:** hampusborgos/country-flags, true proportions (see `identity.md` on its licence).
- **Fit:** the whole flag covers the shape, stretched at most 1.7 times, then cropped. An emblem can lose an edge; the name is always there too.
- **Far parts:** Alaska and Hawaii each carry their own whole flag. Other parts more than 2,000 km away are left out unless the story is there. For scattered islands, only the story's group.
- **Long and thin (Chile):** the flag hangs along the land and the camera looks east from the sea.
- **Strength:** 0.9 by day, over relief shading limited to 0.5 to 1.4, so hills show as light and shade. By night about half as bright, with city lights on top. Air and dusk fall on it as on the ground.
- **Border:** white, 1.3px at 92%, over a 3.5px `void` line at 50%. Deaths: 1.6px. It is traced from the baked picture, so it can never run round ground the flag doesn't cover.
- **Weight, measured on 15 countries:** picture 16 to 49 KB, outline 0.3 to 12.7 KB gzipped. A visitor loads only the country on screen. About 200 countries is an estimated 5 to 6 MB in the repo.

**Coming closer.** Full while the whole country fits; fades to nothing between that height and about 40% of it (Tripoli: full at 2,970 km, 35% at 2,300, gone at 1,250). Border and point stay, so the last picture is the real place.

**Disputed ground.** Natural Earth's normal file gives Crimea to Russia, Srinagar to India, Aksai Chin to China, Laayoune to Morocco, and the Golan and East Jerusalem to Israel. We cut every area on Abdelah's list out of **every** country's flag, using its separate disputed-areas file. The mockups show Morocco without Western Sahara, India without Kashmir and Russia without Crimea.

- **Ukraine:** that file only has Crimea and the old lines of Donetsk and Luhansk. Leave out the five whole regions (Crimea, Donetsk, Luhansk, Zaporizhzhia, Kherson) from both flags. This avoids drawing a front line, which our rules forbid **[untested]**.
- **Added by the pm, 29 December, under Abdelah's rule:** Arunachal Pradesh, Hala'ib, Essequibo and the Kuril Islands are disputed too, so no flag covers them. The mockups still fill them. Task 1 checks Natural Earth's whole disputed-areas file for others and lists each one with its reason.

## 2. The picture

- **Light:** the sun is where it was when the story was reported. City lights are a typical night and say so. **Never city lights for a blackout story:** keep the rule in `engine.ts` (that night's own pass, or none).
- **Cloudy places:** no cloud layer at all. The ground is a cloud-free mosaic, which the footer credits. This fixes Tahiti.
- **Dark and polar places:** the ground is lifted to moonlight, so land has a shape; the border does the rest. This fixes Tromsø.
- **Tiny places:** the camera comes down to 70 km at the lowest. Imagery is soft there; that is the limit.
- **Very large countries:** centre on the story, not the country. The camera stops at 9,000 km and the edges are cut (Russia).
- **Framing:** choose the height and turn (within 32 degrees of north) that give the country the largest area on screen without becoming a flat stripe. On wide screens, at least 0.8 times the country's width in height.
- **No place:** the horizon where the sun is rising at that moment.
- **Between two stories:** at most 1.2 seconds up to 3,000 km, 1.8 beyond. The empty middle lasts about half a second and says "somewhere else". The next name starts to rise at 60% of the way.

## 3. Tokens (`globals.css`, site-dev only)

| Token | Value | Use |
| --- | --- | --- |
| `--color-void` | `#08090b` | ground, text on the button |
| `--color-moon` | `#f4f5f2` | text, button, point, progress, 3px rule |
| `--color-quiet` | `#b9bcb8` | sources, times |
| `--color-line` | `#34373a` | 1px rule above a "more" row and the footer |
| `--radius` | `2px` | button and marker label; 0 elsewhere |
| `--font-sans` | Archivo variable | everything |

Old tokens stay as they are until the last old page is gone. `loss`, `energy` and `attention` stay inside charts.

**Type** (size/line height, weight). Nothing is under 16px.

| Role | 390 | 768 | 1440 | Weight |
| --- | --- | --- | --- | --- |
| Place, width 62 to 125 | fits, max 190 | fits, max 300 | fits, max 340 | 750 |
| Place, deaths | max 80 | max 156, 72% wide | max 177, 72% wide | 500 |
| Home headline | 27/1.14 | 27/1.14 | 35/1.14 | 600 |
| Home headline, deaths | 21/1.27 | 21/1.27 | 27/1.24 | 500 |
| List, first story | 38/1.04 | 52/1.04 | 62/1.0 | 700 |
| List, second size | 27/1.12 | 30/1.12 | 31/1.12 | 600 |
| List, third size | 20/1.24 | 20/1.24 | 21/1.24 | 550 |
| List headline, deaths | same size | same size | same size | 420 |
| Film caption | 27/1.17 | 27/1.17 | 38/1.16 | 500, place 800 at width 118 |
| Film caption, deaths | 23/1.26 | 23/1.26 | 30/1.26 | 450, place 650 |
| Opened story: title, text | 29, 19 | 29, 19 | 44, 21 | 600, 400 |
| Text, sources | 17, 16 to 17 | same | 18, 16 to 17 | 400 |
| Button | 20 | 20 | 20 | 750 |

**Staying news on a sad day:** weight drops from 750 to 500, size to about half, the flag goes, and the button says "Watch the film". Compare Petrapole and Leverkusen in the pictures.

**Spacing.** Side margins 20, from 900 wide 40. Content at most 1440 wide. Steps of 4. 44 between sections, 30 below a story.

## 4. Home, first screen

| | 390 | 768 | 1440 |
| --- | --- | --- | --- |
| Horizon, share of screen height | 36% | 42% | 36% |
| Picture ends | where the words need it | same | 70% of the height |
| Words | headline, sources, button, Next line | same | the same at left, 430px story list at right, 80 between |
| Button | full width, 60 high | full width, 60 high | 300 by 60 |
| Header | logo, Search | logo, Search | logo, time of last check, Editions, How it works, Search |

- It opens on the top story with a film. A one-outlet story never opens home. (The mockup's Strait of Hormuz screen is a layout test only.)
- **"Catch me up"** plays this story's film, then the next in rank, five at most, then goes to the list. **"Watch the film"** (deaths) plays that film alone, holds its last frame and stops.
- "Next", a swipe, or a row in the desktop list flies to that story. Home never advances by itself.
- The desktop list shows five places with their ages, the current one heavier, then "All stories, last 24 hours" and the count under a 3px rule. The link scrolls to the list.
- Outlet names are links. "4 more" opens the story.

**First visit:** one sentence under the logo. Pick one:

1. **"The world's news of the last 24 hours, shown where it happened. Every line links to its source."** (recommended, in the mockup)
2. "Earthlog shows you what just happened in the world, where it happened, and who reported it."
3. "Short films about today's news, made from satellite pictures and linked to their sources."

## 5. Below the first screen, in this order

1. **Since your last visit.** The date and age of that visit, then "New" and "Changed", one line per story with its place, outlet and age. At most five each. Nothing new: "Nothing new since your last visit, 40 minutes ago." First visit: two sentences that explain it. The time is kept in `localStorage` as `earthlog.lastVisit` and moves only after 30 minutes away, so a reload doesn't wipe the list.
2. **All stories.** "Last 24 hours" and "Last 3 hours". The line under it gives the count, "biggest first" and the time of the last check. **12 show first:** 1 large, 3 second size, 8 third. Then "27 smaller stories" opens the rest in the third size. No headline is ever cut.
3. **Reported by one outlet so far.** "Not confirmed by a second newsroom, so there is no film and no rank." Plain lines, newest first. **5 show first,** then "12 more from one outlet".
4. **Yesterday.** One link to the edition, one to all editions.
5. **"You're all caught up."** Then the footer.

Columns: one at 390; third-size stories, threads and single lines in two at 768; at 1440 the first story with its threads in a 400px column, then three, then four. No boxes.

**One big event.** In the news file of 29 December, 24 of the 66 story groups were about the strikes on Cuba. They become one entry. Under it, up to five threads, each starting with **its own** place: United Nations, Havana, China, Miami, Australia. Then "All 24 reports about this". The place name Cuba appears once. The mockup's grouping was done by hand: 66 groups became 39 stories.

**Small flags in this list only,** 14px high after the place. This is another screen, where they help the eye find a country. Not in the one-outlet lines, the threads or "Since your last visit".

**A story opened** (in place; URL `/?story=<id>`). Place, title, age, number of outlets. Then "What happened", "How it came to this" and "What is known to come next", each sentence followed by its outlet as a link. **A part the sources don't cover is left out, heading too.** Then the film button with its length, Follow, Share, and each outlet's own headline. At 1440 the outlets sit in a 400px column at the right. A one-outlet story has no film button.

## 6. Film screen

The picture ends at 76% of the height on desktop, 62% for a chapter with numbers. On phones and tablets the words take what they need. The bottom controls get 96px, 110 on tablets.

| State | What shows |
| --- | --- |
| Playing | after 3 seconds without input the logo, icons, play button and time fade out. Name, caption, source and progress stay |
| Paused | everything is back |
| Source open | the film pauses. The caption is replaced by the outlet's exact headline, its date and time, and "Read it at ...". Closing it returns to the caption; it does not start playing |
| Deaths | border only, light type, no sound cue |
| Numbers | the big fact replaces the place name. The chart is on solid ground above the caption, never on the picture, with every part named in words |
| Long caption | at most 4 lines on a phone, 2 on desktop; the writer splits it |
| End | the last frame holds. Next film, Share, Close |

**Progress** is a 5px white line growing along the horizon, with a `void` line under it so it shows against bright air. It is a slider for the keyboard, with a 44px touch area.

## 7. Other states

| State | What shows |
| --- | --- |
| Loading | a still of the same view without the flag, with name and words at once. The globe replaces it, then the flag fills in |
| Slow connection or data saver | the still stays. "Still picture: slow connection" and "Load 3D" |
| No WebGL, or the globe fails | the still stays, no message; the film shows captions over stills |
| A still or flag is missing | plain `void` with the name; or the border only. Words never wait |
| News older than 2 hours | the time of our last check fills the width: "08:01". The sentence says the delay is ours |
| No news file at all | "We can't load the news right now." and yesterday's edition |
| Long headline | the picture gives up height, down to 45% of the screen; then type drops to 24 |
| Long name | a living-news name over 13 letters takes two lines on a phone |
| No exact place | see section 1 |

## 8. Motion

| What | Time |
| --- | --- |
| Flag fills in after arriving | 0.6 s fade |
| Flag leaves before the camera does | 0.25 s |
| Border and point | 0.3 s fade, with the flag |
| Name rises from behind the horizon | 0.6 s, once; deaths: a 0.6 s fade |
| Words | 0.35 s fade |
| Controls | 0.2 s |
| Flight | 1.2 or 1.8 s, slow at both ends |

The flag never waves, pulses or slides. These times have not been felt on the running globe **[untested]**. The film's flag strength is a function of the player's clock, so pausing and clips stay exact. **Reduced motion:** no flight, rise or fade. Cut to the next view with the flag already full.

## 9. Keyboard, focus, contrast

- Order on home: logo, menu, headline's sources, button, Next or the desktop list, then the page. "Skip to all stories" is the first stop.
- Home: left and right change the story. Film: keep today's keys in `useKeyboard.ts`; add Enter on the source, and Escape to close the source, then the film.
- Focus ring: 3px `moon`, 3px away; `void` on the button's inside. Every target is at least 44px. Controls that have faded come back on focus.
- The globe is decoration for a screen reader: the place, country and headline are real text. The point's label is text too.

**Contrast, measured in the mockups at all three sizes:** the lowest small text is 10.4:1 (`quiet` on `void`), main text and the marker label 18:1. No small text sits on a picture. The place name is 18:1 at mid height. **Its feet fade into the bright air:** in the worst case (Petrapole on a phone) the last 13% of the letter height is under 4.5:1 and the last 9% under 3:1. That is the design; the name is also in the page's heading as text.

## 10. Remove

1. `HeroGlobe`, `HappeningNow`, `Ticker`, `LogoMark`, `EarthPanel` and `Filters`: replaced by the first screen and the list.
2. In films: the "What happened" opening card, reticle, `Letterbox`, `Vignette`, the teal globe and stars. `Hud`, `Legend`, `Credits` and `DataPanel` move into the caption area or the source view.
3. `.glass`, `rounded-full`, `border-moon`, the amber accent, Newsreader, Geist and Geist Mono.
4. The cloud layer on home and in new films. A film about a storm may keep dated clouds, because there they are the story.
5. The landing page's feature sections (lenses, questions): they move to "How it works".

## 11. Pages

Menu: **Editions, How it works, Search.** Phones show Search; the rest is in the footer.

| Today | Becomes | Old links |
| --- | --- | --- |
| `/` | the new home | `/#archive`, `/#how`, `/#faq`, `/#lenses`: keep these ids on the matching section or footer link. A server never sees the part after `#`, so a redirect can't do it |
| `/now` | merged into `/` | redirect to `/`; Next.js passes `?story=` on, so the story opens |
| `/now/film?id=` | stays, new film screen | unchanged |
| `/brief` | merged: "Catch me up" replaces it | redirect to `/` |
| `/today` | merged into the edition | redirect to the latest `/edition/<date>` |
| `/edition/<date>` | stays, with the ranked list | unchanged |
| (new) `/editions` | all editions, the last seven days first | |
| `/week` | merged into `/editions` | redirect to `/editions` |
| (new) `/how` | method, sources, flag rule, questions | |
| `/story/<date>/<slug>`, `/replay/<id>`, `/embed/...` | stay, new film screen | unchanged |
| `/yours` | stays, leaves the menu; "Stories you follow" in the footer | unchanged |
| `/play` | stays, leaves the menu; linked from each edition | unchanged |
| Search, `/search.json`, `/feed.xml` | stay | unchanged |

Use temporary redirects until Abdelah has lived with it for a week, then permanent ones. The brief's "Listen" button goes away unless Abdelah wants it on "Catch me up".

## 12. Data the screens need and don't have (news-dev)

Every field is optional; the screen leaves out what is missing.

1. **Headline sentence:** a plain sentence with the evidence it cites. Until then, the outlet's own headline.
2. **Where it happened:** place name, country code or none, exact point or none, and kind (town, country, sea, several, disputed, worldwide). It must be the event's place: the edition of 28 December puts Petrapole in Bangladesh, but it is in India.
3. **`grave`:** people died, from cited evidence.
4. **Event id,** with threads: sentence, own place, outlet, time.
5. **Three parts:** happened, before, next; each a list of cited sentences.
6. **What changed:** per story, first seen, last changed, and the newest cited line with its time.
7. **One-outlet flag** in the file the site reads. Cards went live on 29 December; the file I used predates them.
8. **Film length** in seconds, and **stills** of the top five stories without a flag, at three sizes.
9. **`disputed.json`:** each place with its reason and source, used by the flag script and by the list.

## 13. Build order

Each task can be seen or tested by itself. New work goes on `next`.

| # | Owner | Task | Files | Done when |
| --- | --- | --- | --- | --- |
| 1 | globe-dev | Bake flags and outlines, with `disputed.json` | `scripts/flags.ts`, `public/geo/flags/`, `src/scene/disputed.json` (the pm lends the paths outside `src/globe/`) | a contact sheet of all countries; a test proves that no picture covers a disputed point |
| **2** | globe-dev | **The flag fills the country in today's films** | `src/globe/flag.ts`, `engine.ts` | **Abdelah opens a film on the `next` preview and sees it. This is the earliest real thing** |
| 3 | site-dev | Tokens and Archivo, next to the old ones | `src/app/globals.css`, `layout.tsx` | a test page shows both; the old pages look the same |
| 4 | news-dev | Fields 2, 3, 6 and 7 | `scripts/news/`, `src/scene/now.ts` | tests; 12 stories checked by hand |
| 5 | site-dev | First screen with a still picture, name fitted behind it | `src/app/page.tsx`, `src/components/home/` | matches the pictures at three sizes, without 3D |
| 6 | globe-dev | Horizon camera, air, moonlight, framing | `src/globe/horizon.ts`, `air.ts`, `src/scene/camera.ts` | the pictures of ten places match; unit tests for framing |
| 7 | site-dev | The live globe replaces the still; Next and flights | `src/components/home/`, uses 6 | no jump when it swaps; 60 fps on a laptop |
| 8 | site-dev | Ranked list, one-outlet lines, yesterday, the end | `src/components/home/` | 39 stories, no cut headline at 390 |
| 9 | news-dev | Fields 1, 4 and 5 | `scripts/news/` | Cuba is one entry; every sentence is cited |
| 10 | site-dev | Opened story, threads, since your last visit | `src/components/home/`, `src/lib/last-visit.ts` | also right with missing parts and on a first visit |
| 11 | film-dev | New film screen: caption, source, progress, controls | `src/components/player/`, `src/player/` | five states match the pictures |
| 12 | film-dev | Numbers chapters and clips in the new look | `src/components/player/` | an exported clip matches the screen |
| 13 | news-dev | Stills and film length, made in the news job | `scripts/news/`, workflow | a still for each top story; the run stays under 10 minutes |
| 14 | site-dev | `/editions`, `/how`, redirects, menu, share cards | `src/app/`, `next.config.ts` | a test opens every old link |
| 15 | site-dev | Remove what section 10 lists | all of the above | no old class or font is left |

Tasks 1, 3 and 4 can start together. Show Abdelah after 2, 5, 7 and 11.

**For globe-dev**
- Port from `.cache/design/final/globe/` (`flags.mjs`, `air.mjs`, `horizon.mjs`, `main.mjs`), written by us and run on Cesium 1.147.
- Task 2 needs only the flag block of `air.mjs`, in a screen pass that leaves every other pixel alone. I ran it only inside the full air pass, so on today's globe it is **[untested]**.
- Changing the flag picture on a running screen pass crashed (`_target` undefined). Make a new `PostProcessStage` for each flag.
- Keep a pass switched off until its first camera position is set.

## 14. Mockup views

`home` (k=petra, cuba, lev), `first`, `since`, `firstlist`, `list`, `tail`, `open`, `openless`, `all`, `film` (k=play, pause, source, death, chart), `loading`, `slow`, `late`, `long`, `shape` (k=tripoli, tripm, tripn, us, alaska, hawaii, chile, singapore, morocco, nigeria, cameroon, cameroonq, russia, tahiti, tromso). The shape views are tests, not news. Film lengths and the "4 hours 39 minutes" delay are examples. The 17 one-outlet stories are the pm's count.
