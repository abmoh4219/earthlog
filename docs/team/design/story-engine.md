# The story engine

Asked for by Abdelah on 29 December 2026, after the Hong Kong film: strong picture, one headline. "The whole thing about Earthlog should feel magic", for every story, not only the 3D.

**What it does:** news comes in; code finds the official open data behind it; works out the telling facts; finds the surprise; picks how to show each fact in 3D; writes the film. No AI, no keys, no cost. It runs in the news job; visitors only download files.

## The five steps

1. **Match.** Each data source has a small file saying which stories it can speak about (subject words, place, kind, how fresh the data is). Sharing a country is never a match: the number must be about the story's own subject (ADR-0030).
2. **Measure.** The source's code fetches the data and always works out the same comparisons: now, the same time last year, the record and when, the share of the whole, the longest run, the rank.
3. **Surprise.** Every fact gets a score by plain rules: a record beats a rank; a change of ten times beats ten per cent; "first since" beats "up"; a fact that turns the headline around ("more people left than came") beats one that repeats it. The best one becomes the film's turn.
4. **Show.** Each kind of fact has one visual move, driven by the data file and the player clock: a number made of its own count, columns to scale, a split by colour, years running up, a flow between places, a slice of land, a flag, a route.
5. **Tell.** Five to eight captions in order: what happened, where, who, how it came to this, the turn, what comes next. Every sentence cites its row of data or its report. The validator refuses the rest.

## Rules that never bend

- No data, no show: a story without a match keeps a short honest film.
- The calculation is kept with the evidence, so a visitor can open any number and see the rows it came from.
- Check the headline: when our number and the headline's differ, say why (Hong Kong: 15% against last year's weekend, 20% against the same dates).
- Deaths: no lights, no spectacle, figures attributed with their time.
- Old data says its date. A source that fails is skipped, never guessed.

## The shape in code (proposal, needs an ADR before building)

- `scripts/data/<source>.ts`: `match(story)`, `fetch()`, `facts(rows)`; pure `facts`, tested on recorded answers.
- `src/scene/facts.ts`: the fact format (value, unit, compared with, source, rows, calculation) and the surprise score.
- `scripts/lenses/tell.ts`: facts and reports to captions and visual moves.
- A contributor adds a source with one file and one fixture. That is how the world can help build Earthlog.

## Build order

1. Hong Kong border counts, by hand, to find the format (in progress).
2. The two or three best sources from the research of 29 December (`.cache/engine/`), one per family of news.
3. The matcher and the surprise score, run silently on a week of stories and read by hand: how often does it match, and how often is it wrong?
4. Only then in live films.
