# The drawn world: Earthlog's look

Approved by Abdelah on 30 December 2026 ("this is it, I like the design, the color, I want the app to be this way"). It replaces identity A, the Horizon hero and the dark front page. Picture: `drawn/approved.webp`. Prototype: `drawn/home.html.txt` and `drawn/ink.js.txt` (served from `.cache/slice/ink/`). The prototype is the reference: when words and prototype differ, the prototype wins.

## The idea

The real place where the news happened, drawn in ink and watercolour on white paper. The geometry is the baked place (`public/places/`), so buildings, streets and water are real. Colours and the exact spots of trees are ours, and the page says so.

- **Paper:** pure white. No cream, no dark sections, no gradients, glows, glass or shadows on the interface.
- **Ink:** `#141a26` text and buttons, `#5a6272` secondary text. **Red `#d8321f`** marks one thing only: the place of the news and its proof.
- **Type:** Archivo, weight 560 for headlines, tight, balanced lines. Nothing else.
- **One thing per screen.** One short headline, at most one sentence, one picture, lots of space.
- **It draws itself:** ink spreads from the place, colour follows, once, in about 3 seconds. Reduced motion: finished at once.
- **Care:** where people were killed or hurt the drawing has ink only, no colour, and never a flag.

## The landing page

It advertises Earthlog. In this order, with the prototype's words:

1. **See the news where it happened.** The live drawing of the day's top front story, its headline on the red marker, "Watch today's film".
2. **Short films instead of long articles.** Three real films.
3. **Every sentence shows its proof.** A real caption beside its source's exact words.
4. **Today, around the world.** Up to three more front stories, drawn, then "All stories".
5. **Send a film instead of a photo.** Saving a daily film as a wide or tall video.
6. **Open source.** Star, code, contribute, report a problem, how to run it, MIT. Real numbers only; the star count shows from 50 up.
7. **Free, for everyone.** The last call, then the footer with every credit.

## After the landing page, one at a time

1. All stories, Films, editions, brief, week and the small pages in this look.
2. The news job picks the front stories and bakes their places (front-page.md, "After that").
3. The films' own screens, then drawn places inside films.
