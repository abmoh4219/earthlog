# Film kind: the world answers (war, politics, diplomacy)

Prototype of 30 December 2026: `.cache/slice/voices` (60 frames a second at phone size on Abdelah's laptop, 0.2 to 0.3 MB of data for the whole world). First story: the US strikes on Cuba, 102 countries' statements.

**The idea:** in a war nobody sees the bombs here. You hear who says what. The Earth is made of points of light. A country that speaks lights up in its own flag, rings leave it like a voice, and its own words are the big caption. When all have spoken, the globe unrolls into a flat map of true sizes and the flags change into where each country stood.

**Data:** Wikipedia's "International reactions to …" article: one entry per country, each with its press source. Such articles exist for the big conflicts only; smaller ones often have a reactions section. Current events, headlines and UN records can add to it.

**Rules**
- Both parties to the conflict speak first, one after the other, at the same size and for the same time.
- Every group gets quoted, also the smallest. The order is a journey around the Earth, not a ranking.
- **A country is sorted only by the words its source uses.** A first try with simple word search was wrong for Australia ("does not support") and Ecuador (condemned Cuba, not the strikes): the 102 were then read by hand. Code may sort only what is explicit; everything unclear is "said something else". Until that is reliable, no film of this kind goes live without a person reading the list.
- Group colours are equal in brightness and never red or green: no side looks good or bad.
- A flag shows who speaks. It covers no disputed ground, as in ADR-0031.
- People died: no flags popping up, no rings; the quiet map only.

**To do before it is a film:** port to `src/world/` as a layer with cited statements; every quote checked against its press source, not only Wikipedia; "Sorted by Earthlog" on screen; links to each country's source by tapping it; the count of the countries dated.

## Version 2: Abdelah's verdict and what changed (30 December)

"Truly good work, but more on the storytelling, more detail, and some of it is too fast for slow readers. This should apply to all categories."

- **One line, one detail, one source** in every scene. The big line alone tells the story when read in order: jets strike the harbour; Washington's version; Havana's version; the proof is disputed; the blockade behind it; neighbours split; allies split; 102 countries; where they stood; America itself split; what comes next.
- **Time comes from the words,** never from taste: about 2 words a second, more for figures and long words, never under 4.6 seconds. The detail appears after the big line could be read.
- **Slow, Normal, Fast** as words, not icons; tap to pause; Back and Next jump by scene.
- The film is 168 seconds at Normal.

These are now rules for every kind of film. Measured in December's films: 17 to 35% of captions in each category ran faster than 2.3 words a second. film-dev is building the reading pace into the player, so old films get it too.
