# What official data knows about the news: a test on 29 December 2026

Five researchers looked for free, keyless data behind real stories of the day. Numbers were computed from the raw answers; the reports with URLs, licence quotes and calculations are on Abdelah's PC in `.cache/engine/`. Nothing here is on the site yet.

## The surprises

| Story | What the data says that the headline doesn't | Source | Ready? |
| --- | --- | --- | --- |
| Hong Kong's Christmas visitors | 565 visitor arrivals in 2021, 541,312 now, and residents made 1,357,939 trips out in the same three days | Immigration Department, open data | film built, local |
| Kīlauea, episode 59 | the shortest episode of the eruption, only 200 m high, had the strongest flow of all (1,580 m³/s) | USGS, public domain | prototype, `.cache/slice/kilauea` |
| London's exodus | more births than deaths and a net gain from abroad, and still 26,737 fewer people; one departure every 75 seconds | ONS, Open Government Licence | facts ready |
| Serbia's election | he won 87% of the votes, but turnout fell by 2.30 million since October, more than the 1.82 million who voted for him | RIK: licence forbids derivatives. Wikipedia's national totals can be used | facts ready, provisional count |
| South Africa's roads | deaths fell 5%, and the whole fall is people on foot (440 to 368); for everyone else they rose (585 to 602) | SAnews | facts ready; calm film, no lights |
| Hong Kong's flu season | flu tests have stayed above the baseline for 26 straight weeks, the longest run since 2017, and the virus swapped from H3 to H1 within a year | Centre for Health Protection, open data | facts ready; no lights |
| South Africa beat England | the player of the match, with 182 runs, was not in the team one Test earlier | Wikipedia; Cricsheet (open licence, about a day late) | facts ready |
| Uruguay river at Paysandú | the river peaked nine days after it peaked 300 km upstream (model values) | GloFAS through Open-Meteo: free API is for non-commercial use | facts ready |
| Sudan, Gallabat | people flee a region where 153,235 displaced people already lived | IOM: licence unclear. UNHCR can be used | licence first |

## Rules learned

1. **Two fair baselines, or no surprise.** Hong Kong residents' trips out fell 6% against the same dates and rose 27% against the same weekdays. A finding must hold in both, or the film says both.
2. **Read the headline's own number carefully.** It is episode 59 of one eruption, not the 59th eruption. The "15%" and the "20%" for Hong Kong are both right.
3. **A start at a low point is a reopening, not growth.** 565 in 2021 needs its reason beside it.
4. **Parts must add up to the total,** or the fact is dropped.
5. **Each trigger has its own short list of numbers.** No general country statistics.
6. **Licence before code.** Not usable: ACLED, UN Comtrade. Unclear: IOM, UN voting records, RIK, Launch Library.
7. **Most headlines have no dataset:** about ten of sixty in a quick read. The engine also needs a move without numbers: "what happened when, who says what", for politics and war.

## Ideas from the "magic" research, in order

1. **A surprise finder with a brake:** the code tries the comparisons and shows how many held.
2. **Touch the number:** tap 541,312, the film pauses, the official rows appear, and you can switch the comparison yourself.
3. **One bulletin without a cut,** joined by real links between stories, or an honest "not connected".
4. **The film that remembers:** "you saw 58, now it is 59", stored only on the visitor's device.
5. **Where you were:** the time and light in your own city at that moment.

To drop: webcam hands, local radio, drawn rock layers, a city flight as every film's ending. To discuss: lights that land on random streets say people are there, and the data doesn't know that; better to end them at the crossings where they were counted.
