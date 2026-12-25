# Earthlog art direction

**Decision: the night side stays, and "Ice" goes.** ADR-0016 holds. This page sharpens it and settles the conflict with `docs/CONCEPT.md`, which still says glacier blue and glass panels.

## Why

- Ice is what every globe project looks like: pale blue on navy, glass boxes. The night side is Earth's own look: dark ground, sunlight at the edge, one warm light where something happened.
- Blue already comes free with the planet, in the air at its edge. If the interface is blue too, neither stands out. Amber means one thing: here, or press this.
- Moonlight-coloured serif type reads as a documentary. Pale blue sans reads as a control room.

**What we lose with Ice:** the cool, high-tech first impression, and the one-word idea "cool as ice". Some people like that look. It isn't worth looking like everyone else.

## The rules

1. **The real planet.** Real imagery, real sun. If a shot uses a chosen hour instead of the present one, the page says so.
2. **One strong image and one sentence per moment.** The words are the story's own fact, never the coverage.
3. **Every story has its own frame.** Its place, its light, its name. If two films open on the same picture, one of them is wrong.
4. **One accent.** Amber marks the exact place and the one button to press. In a film it may also mark progress.
5. **An exact place gets a point of light. A country gets its outline.** A dot in the middle of a country claims a precision we don't have.
6. **Deaths are quiet.** Smaller type, no rising titles, lower sun, tolls with their source and time, no private names.
7. **Say how old the news is.** When the collection is late, say that it is our delay.

## Tokens in `globals.css`

| Token | Value | Use |
| --- | --- | --- |
| `void`, `night`, `moon`, `dust`, `sodium` | unchanged | background, raised surfaces, text, secondary text, accent |
| `quiet` (new) | `#a8a195` | small labels, 7.8:1 on `void` |
| `dust-dim` | remove as a text colour | `#6f6a61` is about 3.7:1 on `void`, too dim to read |
| `loss`, `energy`, `attention` | keep `loss`; review the others | only inside charts and layers; `attention` is neon cyan and needs a new value |

**Type:** Newsreader for headlines, captions and big facts. Geist for everything else. Body and captions at least 16px, labels at least 13px, sentence case, contrast at least 4.5:1 over the brightest part of the picture.

**Motion:** the camera moves only to go somewhere, in 1 to 3 seconds, eased at both ends. Text fades in 0.35 seconds. Nothing pulses, spins or floats. With reduced motion, cut.

## What goes

- The teal wireframe globe and its grid, in every film.
- The "What happened" card, and the chapter title repeated top right.
- Target brackets, the spinning reticle, rings, vertical beams.
- Geist Mono as a style: monospace credits, coordinates, clocks.
- Glass panels over the picture. A panel is solid `night`, and only there when asked for.
- The control bar's dozen icons. What stays: play, progress, the source, share, close.
- Captions about readers, coverage and sources. The source sits under each sentence, one tap away.
- The credits line across the film. Credits move into the sources panel, where every licence is still shown.
- The star field, the scrolling headline ticker, and "Yesterday's world, explained in 3D" as the front page's first words.

## To change elsewhere, once Abdelah agrees

- `docs/CONCEPT.md`: replace "Ice" in "Our taste", and the palette, type and heading in "Look and feel".
- ADR-0016: add a note for rules 4 and 5, and for city lights. Direction A leaves out the Black Marble city lights so that the only lights on Earth are stories.

Open question for Abdelah: direction A or B (`.cache/design/`). These rules hold for both. The build spec follows his choice.
