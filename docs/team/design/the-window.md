# The window: Earthlog's front page

30 December 2026. Abdelah on the first bright draft (headline left, globe right, cards, list): "so average. Make it special, make it perfect: simple, beautiful, eye-catching and easy." He liked https://openstreet3d.org/ for being clean. What we take from it is a principle, not its look: the product itself is the picture, one plain sentence, one button. Prototype: `.cache/slice/window` (60 frames a second at 1440x900 on his laptop). **Waiting for his verdict.** It replaces the first screen of home-and-film.md if he says yes.

**The idea:** you look out of a window at the real place where it just happened. The news is written across the sky. Scroll, and you fly up through the clouds and down to the next place. Five stories, then plain text for everything else. Nothing to learn, no boxes, no cards.

- **The ground is real:** Sentinel-2 cloudless 2016 by EOX (CC BY 4.0, whole world; the 2017 edition is CC BY too but has no Cuba, 2018 and later are non-commercial). Three nested pictures per place, 0.9 to 1.8 MB before trimming, fetched in 12 seconds; mountains from the terrain tiles we already use; the Earth's real curve.
- **A real flag on a pole** where it happened, waving. No flag where people died or the ground is disputed.
- **War and death:** grey sky, colours drained, lighter type, no play sign. Same page, other voice.
- **Drawn, and said so in the credits:** sky, clouds, the water's shine, the flag's size.

**Rules for the whole site, from today:** daylight before darkness; real pictures and real materials before glow; one idea a visitor gets in one second; if it needs neon, a gradient or a card to look good, the idea isn't good enough.

**Football** was redone by the same rule: table-football players on wooden blocks, a thick block for a win, a thin one for a draw (`.cache/slice/table`). The dark, glowing version is thrown away ("AI slop", he was right).

**To solve before it is real:** places chosen and baked by the news job for the top five (a story without an exact place gets its country from high up); at most 500 KB for the first picture, shown as a still at once, 3D after; the pictures are from 2016 and must say so where the ground has changed; blocky coast in places; keyboard, reduced motion (still pictures, plain scrolling), no WebGL; search.
