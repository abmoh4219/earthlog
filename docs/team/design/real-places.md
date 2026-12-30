# Real places: a film happens where the story happened

Abdelah's rule (30 Dec 2026): no toy models, no metaphors, no table as the main picture. Fly to the real place, in 3D, at real heights. First find out from the source **where it happened**; that is the place we show, not a place linked to a name in the headline.

First film: Everton 0-0 Manchester City, at Hill Dickinson Stadium on the Liverpool docks (prototype in `.cache/slice/everton/`, waiting for his verdict).

## England: every roof, wall and tree, 1 m apart

- **Data:** Environment Agency National LiDAR Programme, first-return surface and bare ground. Open Government Licence, redistribution allowed.
- **Read it from** the cloud copy by Rebalance Earth, https://source.coop/rebalance-earth/ea-dem (same licence, stated in its README). Read only the tiles that touch the square; one place is about 15 MB of reading and 3 to 5 MB kept before compression. The Agency's own server answers 429 to repeated requests: don't use it for this.
- **Grids:** 1 m around the subject (440 m), 2 m for 1.4 km, 5 m for 3.75 km. Heights as 16-bit centimetres.
- **Colours** come from OpenStreetMap shapes (ODbL, credit on screen): roads, docks, grass, building outlines. Street lamps are drawn along the mapped roads.
- **Check the date.** The scan can be older than the building. Here it still showed the dock full of water, so the stadium is our own model from its mapped outline and height (43 m), made while looking at photographs. Say so on screen.
- Water, wind turbines and masts scan badly: water is its own surface, thin towers are left out.

## What must be said on screen

That heights are a laser scan older than the stadium, that the stadium is a model, and that sky, light and crowd are drawn.

## What we can't use

Club crests, kits, and the league's own designs. Being free and open source does not change that, and our MIT licence would hand out rights we don't have. Club names, colours, the ground, results and points are fine.

## Before it goes in the site

- Loading took 7 s in the prototype: bake the painted ground and meshes beforehand, and show the cited cover meanwhile.
- 40 to 60 frames a second on Abdelah's laptop at 1280x720, at 68 to 88% resolution.
- Every caption cited in a scene file and checked by the validator, like any other film.
- Other countries need their own source; look for open city scans first and check the licence.
