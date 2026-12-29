# Earthlog identity

**Decided by Abdelah, 29 December 2026: A "Full measure", with the ranked headline sizes of C in the list of all stories.** The composition stays design B ("Horizon"). This page replaces the type, tokens and accent in `art-direction.md`; its rules on honesty, deaths and motion stay.

Look first: `.cache/design/identity/sheet-phone.png`, `sheet-desk.png`, then `sheet-awkward-phone.png` and `sheet-awkward-desk.png`. Live mockups: `a.html`, `b.html`, `c.html` in the same folder, with `?v=home`, `film`, `list`, `long`, `nowhere` or `names`.

## Audit

- **The diagnosis is right.** Light cream serif, Geist, grey mono captions and one amber pill is a default set, and design B still wore it. In `src/app` and `src/components`: 54 `rounded-full`, 52 `border-moon`, 28 `font-mono`, 124 text sizes of 13px or less.
- **One correction:** no single font is the problem. Everything is the same faint weight, so nothing leads: a thin headline, thin borders, thin grey text.
- **The glow was too thick.** Real air is about 100 km deep, roughly 30 pixels at this camera height. The mockups fade it to nothing by 45 pixels (5% of the picture height; 32 pixels on a phone).
- **Text over the picture** needs a dark gradient to be readable, and that gradient is itself a template look.

What serious publishers share (Reuters Graphics, The Guardian, National Geographic, The Pudding, Rest of World, FT and Apple opened; Bloomberg and The New York Times refused): one recognisable typeface used with conviction, square corners on almost everything, medium or bold headlines, and pictures that end at an edge.

## Direction

1. **Product:** what just happened, with proof, in a minute, on the real Earth.
2. **Character:** plainspoken, exact, a little bold.
3. **World:** atlases, front pages, satellite photographs.
4. **Moment:** the Earth. It is the only thing on the page in colour, apart from the flag.
5. **Signature:** the dateline. The place comes first, at every size, and is a real point on the globe.

## The three options

- **A. Full measure** (Archivo): the place name always fills the width of the picture. Short names stretch, long names narrow. No accent colour; the picture ends at a hard edge and the words sit on solid ground.
- **B. Gazetteer** (Besley, a Clarendon like the lettering on 19th century maps): the name stands along the curve of the horizon, the list is an atlas index, progress is a map's scale bar.
- **C. Front page** (STIX Two, from the Times family, with Libre Franklin): a photograph above, black on white below, and the size of a headline is its rank.

**My pick: A.** The type does something only Earthlog needs: hold any place on Earth at full size. It is the quickest to read on a phone and the calmest around the picture. Put another company's name on it and the letters would still work, but the name behind the horizon would mean nothing.

- **B** has the most charm, but short curved words look playful, which is wrong for a bad day, and Besley cannot write Hà Nội.
- **C** looks most like a newspaper and has the best list. It gives up the dark ground, and it is bright at night.

What A costs: it is less warm, and heavy wide type is also used by sports brands. Restraint everywhere else is what keeps it news.

## Spec for A

**Font:** Archivo, variable, weight 100 to 900 and width 62 to 125, OFL 1.1. 76 KB for Latin, 156 KB with extended Latin and Vietnamese. It replaces Newsreader, Geist and Geist Mono. It lacks the ʻokina (U+02BB): keep it in the data, show U+2018, which is drawn the same.

| Role | 390 | 768 | 1440 | Weight, width |
| --- | --- | --- | --- | --- |
| Place or big fact | fills the width, up to 190 | up to 400 | up to 400 | 750, width 62 to 125 |
| Headline | 29/1.13 | 29/1.13 | 38/1.12 | 600, 100 |
| Headline, deaths | 21/1.26 | 21/1.26 | 27/1.22 | 500, 100 |
| Film caption | 27/1.16 | 27/1.16 | 38/1.16 | 500; its place 800 at width 118 |
| Place in the list | 28/1.1 | 28/1.1 | 32/1.1 | 750; deaths 500 |
| Sentence in the list | 19/1.32 | 19/1.32 | 22/1.32 | 400 |
| Sources, times, menu | 16 to 17 | 16 to 17 | 16 to 17 | 400, menu 600 |
| Button | 20 | 20 | 20 | 750 |
| Logo | 19 | 19 | 21 | 800, 125 |

Tracking -0.012em on names and headlines, 0 on text. Nothing under 16px. Figures lining and tabular.

**Fitting the name.** Fix the height first, then find the width between 62 and 125 that fills the margins. If 62 is still too wide, shrink the size. A living-news name over 13 letters may take two lines on a phone. Deaths: weight 500, one line, at most 42% of the full size on a phone and 52% on desktop, filling at most 72% of the width on desktop. Never stretch letters with a transform.

**Colours in `globals.css`**

| Token | Value | Use | Contrast on `void` |
| --- | --- | --- | --- |
| `void` | `#08090b` | the ground | |
| `moon` | `#f4f5f2` | text, button, marker, progress | 18:1 |
| `quiet` | `#b9bcb8` | sources and times | 10:1 |
| `sodium` | remove from the interface | keep only where a chart needs it | |

Text on the button is `void`. The other film colours keep their meaning inside charts and layers.

**Shape.** Radius 2px for the button and the marker's label, 0 for everything else. No borders. One 3px rule, above "All stories". Side margins 20 up to 899, 40 from 900. Steps of 4.

**Layout**

- **390 and 768:** the words take the height they need at the bottom; the planet gets the rest and ends at a hard edge. The button spans the column, 60 high. One "Next" line, no list. Horizon at 36% of the height on phones, 45% on tablets.
- **1440:** the picture is the top 66% (73% in a film). Below it, the story on the left and a 470px list on the right, 80 apart. Button 300 by 60. Horizon at 45%.
- **List:** columns of 380, up to 680, and the rest, 40 apart, 30 below each story. One column under 900. The whole story is the link.
- **Film:** progress is a 5px line on the horizon itself. The source sits right after the sentence, with a 44px touch area.

**States**

| State | What shows |
| --- | --- |
| Playing | after 3 seconds without input the logo, icons and time fade; the name, caption and source stay |
| Paused | everything is back; the pause sign becomes play |
| Source open | the caption area is replaced by the exact quote, its time and a link; the picture stays |
| Long headline | no cutting, ever: the picture gives up height, down to 45% of the screen, then type drops to 24 |
| Long caption | at most 4 lines on a phone, 2 on desktop; the writer splits it otherwise |
| No exact place | the name of the country and its outline; for orbit or sea, the plain horizon with no marker |
| Loading | a still picture of the same view at once, with the name and words; the globe replaces it without moving |
| No globe | the still picture stays; everything else works |
| No fresh news | the time of our last check fills the width, as "03:05"; the sentence says it is our delay |

**Motion.** The camera flies 1.2 to 3 seconds and eases at both ends. The name rises from behind the horizon in 0.6 seconds, once; for deaths it only fades. Words fade in 0.35 seconds. The width never animates. With reduced motion, cut.

**Logo, share card, clip.** The logo is the word Earthlog, weight 800, width 125, with no globe icon; on desktop the time of our last check follows it. A share card is the home screen without button or list: name, horizon, flag, sentence, sources. A clip opens and closes on the same frame.

## Flags

**Changed by Abdelah, 29 December 2026:** on the globe, the flag fills the country's whole shape, up to its border, instead of standing small beside the marker. Disputed ground is never covered by any country's flag. How it fits odd shapes, night, deaths and towns is being worked out in `home-and-film.md`, which replaces the marker rules below.

**Where it helps:** next to the country's name at the marker, 18px high, and after the place in the list, 16 to 18px. **Where it doesn't:** in the film caption or a second time above the headline (seen in B), because the same flag twice on one screen is noise. In our real list 6 of 11 stories get one, which still reads calmly at this size; much bigger, or two per row, would be confetti.

- It means **where it happened**, never who did it. A Trump statement about Cuba gets no Cuban flag.
- No flag for several countries, at sea, in orbit, or an unclear place.
- True proportions and colours, a 1px light edge, no crop, gloss, pole or movement. Deaths: 14px.
- The country's name is beside it, or is its alt text.
- **Set:** [hampusborgos/country-flags](https://github.com/hampusborgos/country-flags): SVGs from Wikimedia Commons in true proportions. Its README and package file say public domain; there is no separate licence file. `flag-icons` is MIT but redraws every flag at 4:3 or 1:1, so it breaks our rule. A few files are very heavy (Bolivia 235 KB, Peru 117 KB): use the plain civil flag there, as the mockups do, or shrink them.

**Disputed places, decided by Abdelah on 29 December 2026:** *where the ground itself is disputed, show the place's name and no flag, for every side alike.*

- To start: Gaza, the West Bank and Jerusalem, Taiwan, Kosovo, Western Sahara, Crimea and other occupied parts of Ukraine, the Golan Heights, Kashmir, Northern Cyprus, Somaliland, Abkhazia, South Ossetia, Transnistria and the disputed islands of the South China Sea.
- Undisputed ground keeps its flag: Kyiv has Ukraine's, Tel Aviv has Israel's.
- Where a government and its opponents fly different flags (Afghanistan, for example), use the one flown at the United Nations.
- The list lives in one file, each entry with its reason and a source.
- The cost: some readers will take a missing flag for Palestine, Taiwan or Kosovo as a position. The alternative is a flag for every territory with its own code, which other readers will take as one. "How it works" should state the rule in a sentence.

## Remove, in this order

1. The amber pill buttons, and every other `rounded-full`.
2. Newsreader, Geist and Geist Mono, together.
3. The moving headline ticker.
4. The teal wire globe, stars and "What happened" title in films.
5. `border-moon` hairlines, the `.glass` class and story cards.
6. All text under 16px (labels never under 13), and the mono credits: they move to the sources panel.
7. The globe icon in the logo, and the reticle.

## Still open

- **Fonts tested on:** Türkiye, São Paulo, Kraków, Reykjavík, Nuʻukalofa, Hà Nội, Łódź. STIX Two and Libre Franklin have every letter. Archivo lacks only the ʻokina. Besley lacks the ʻokina and the ộ of Hà Nội. Archivo has no Cyrillic, Arabic or Chinese letters, so names stay in Latin spelling.
- Share cards may need fixed-width copies of Archivo, because the image generator may not read variable fonts. Not tested.
- The mockups use still pictures from the Horizon prototype. A country outline without the amber line is not drawn yet: use a 2px `moon` line with a dark edge.
