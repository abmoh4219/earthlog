# Film: Kīlauea, number 59

Approved in feeling by Abdelah on 29 December 2026 ("this is insane"), with one addition of his: **the country is the intro.** Prototype to port: `.cache/slice/kilauea` (60 frames a second at phone size on his laptop). Goal: live on the site. First job of the next session.

## The opening (his idea)

1. The globe turns. The United States fills with its flag, Hawaii included.
2. The camera leaves the mainland and crosses the Pacific without a cut, down to Hawaii.
3. It dives through thin cloud into the dark crater. Silence for a moment.

Every film with a known place should open this way: globe, country with its flag, dive to the place, story. Where people died: border only, no show.

## The narration

One idea a line, short enough to say aloud. The picture answers each line. Source for all: Hawaiian Volcano Observatory, U.S. Geological Survey (public domain); the daily update and status report of 28 December 2026, and the table "Eruptive episodes" (preliminary, approximate heights).

| Line | What is seen | Rests on |
| --- | --- | --- |
| In Hawaii, there is a volcano that keeps starting again. | dark crater, stars | episodic since 23 December 2024 |
| This is Kīlauea. Its crater lies in a closed part of a national park. | slow glide in | "within a closed area of Hawai'i Volcanoes National Park" |
| On 23 December 2024, lava burst out, up to 158 metres high. | fountain 1 | table, episode 1 |
| By the afternoon, it had stopped. | the last lava falls out of the air, darkness | episode 1 paused at 4 p.m. |
| The next morning, it was back. | fountain 2 | episode 2 began 24 December, 8 a.m. |
| And again. And again. | 3 to 58 light up in order, dates running | table |
| Every fountain stands here at its measured height. | the whole row | table |
| The tallest came in March 2026: 540 metres. The Eiffel Tower is 330. | number 43 and a line at 330 m | table, episode 43; the tower needs its own source |
| Then, on 28 December, number 59. Only 200 metres high, and over in two hours: the shortest of them all. | number 59 | "the shortest fountain duration of the ongoing eruptions" |
| Yet none had poured so fast. At its peak, an Olympic pool of lava in under two seconds. | lava spreads | 1,580 cubic metres a second, highest of this eruption; pool of 2,500 cubic metres needs its own source |
| When it ended, lava covered more than half of the crater floor. | camera rises | "about 60-70%" |
| Now it is quiet. Scientists say number 60 is likely in the coming weeks. | embers, dark | "likely in the coming weeks" |

## Traps

- Episode 59 of one eruption, never "the 59th eruption". The headline's "record" is not explained by our sources: don't repeat it.
- The fountains did not stand side by side: the screen says so. Lava on the ground and smoke are drawn.
- The terrain map may be older than parts of the crater: check its date, or say it.
- USGS table heights are approximate. The peak flow is 1,580 in the status report and 1,600 in the daily update: use the status report.

## To build

Same system as Hong Kong (`src/world/`): a data file, the player clock, normal captions, sources one tap away. New visual move: "fountains", a row of measured heights with one highlighted. Reduced motion: the finished row, still. Then the matcher for USGS volcano notices, so number 60 makes its own film.
