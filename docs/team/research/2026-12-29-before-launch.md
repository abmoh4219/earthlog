# What Earthlog must fix and learn before going public

29 December 2026. For the team. Abdelah's decision: nothing is posted on X until the app is much better, and the one-minute home page comes before Story Worlds.

## Our flaws, seen on the live site today

Checked on the edition of 28 December (11 films), at 390x844 and 1440x900. The browser here renders in software on a busy laptop, so loading times are worse than on a normal phone.

1. **Films say almost nothing.** The top film (Sheikh Hasina arrives at the border) has 8 captions and one fact. The rest: a place, other place names, who reported it, three headlines, the sources. It never says who Hasina is, why she left or what happens next. Across the 11 films, about 47 of 90 captions are like this (a quick text match, not a hand count).
2. **Titles are wrong or useless.** Two different films are both called "Donald Trump". The film about 21 people killed in a crowd crush is called "Tiakola", the singer's name, and gives the singer's birthplace. Four titles are cut off with "…". The fix for names is on `next` (479caa4), not live; cut titles are not covered by it as far as we know.
3. **A fact contradicts itself.** The Hasina film says Petrapole is in West Bengal, India, then "Petrapole, Bangladesh". It is filed under Conflict.
4. **No Earth on the first screen.** Eight seconds after opening, home and /today show dots in the dark and "Loading the globe…". The film opens on a wire globe with "What happened" across it, paused.
5. **The front page sells yesterday.** It explains the product instead of telling the news. Fresh news is one moving line.
6. **Too many doors.** Now, Brief, Play, Week, Archive, Today, Yours, How it works.
7. **Nothing to come back for.** No "since your last visit" and no end.
8. Still open from the first audit (docs/team/reviews/2026-12-25.md): old death tolls, tiny credits, icon-only buttons, the /brief page error.

## What readers say

Reuters Institute, [Digital News Report 2026](https://reutersinstitute.politics.ox.ac.uk/digital-news-report/2026/dnr-executive-summary), 48 markets:

- 42% sometimes or often avoid the news. So: calm, short, with an end.
- 37% trust most news most of the time, the lowest since 2015. So: proof on every line is our strongest card.
- 77% watch online news video every week, almost all growth is on social platforms. So: vertical clips that work alone.
- People find creators easier to understand than news outlets. So: plain words, and explain who and why.
- 45% prefer news that doesn't take sides. So: neutral, and show who reports what.

## What others do well, and our own version

Ideas only: no code, assets, text or look. World Monitor is AGPL; God's Eye View is MIT but its look is its own.

| From | What works | Ours |
| --- | --- | --- |
| [God's Eye View](https://github.com/bilawalsidhu/gods-eye-view) | One sentence anyone gets ("Except the data is real"). A guided first five minutes. Cloud images you can drag back in time. It says which layers are estimates | One plain line about what Earthlog is. A first film that starts by itself. **A time slider on Now: drag back 24 hours and watch the news light up around the turning Earth** |
| [World Monitor](https://www.worldmonitor.app/) | Something is already there when the page opens, with no setup. Source and time on every panel. Country timeline of the last 7 days | A real picture of the Earth at once, swapped for 3D when ready. **A page per country: what happened there this week** |
| [Kagi News](https://help.kagi.com/kagi/news/) | Five minutes, once a day, then you're done. Sections: timeline, perspectives, background. Hide topics you don't want | **"You're all caught up"**. Three lines per story: what happened, how it came to this, what's next. Hide a topic |
| [Ground News](https://ground.news/) | One story from many outlets, showing who covers it and who doesn't | We have "only outlets in Europe reported this": make it visible, and show how the same story is headlined in different regions |
| [Wikipedia Current events](https://en.wikipedia.org/wiki/Portal:Current_events) | One sentence and its source per event. A list of ongoing events | The same one-sentence rule on home. **"Still going on"** for wars and long crises, with what changed |

A criticism of Kagi News is worth remembering: [Android Authority](https://androidauthority.com/kagi-news-vs-google-news-3680440) says every story looks and behaves the same. That is our problem too, and Story Worlds and real lenses are the answer.

**Don't copy:** dozens of layers, live planes and ships, scores that look like conclusions, "know it first" urgency, the spy screen, or anything that needs paid keys.

## The steps

1. **True and fresh.** More outlets, cards for single-outlet stories, the titles fix live, no cut titles, right places, times on death tolls, old tolls replaced.
2. **Films that tell the story.** Who, what, why, what's next. No captions about coverage. Published stories stay in their edition.
3. **The one-minute home.** Earth at once, the few stories that matter in one cited sentence each, "since your last visit", three lines of why, "Catch me up", "You're all caught up". Design B. Fewer pages in the menu.
4. **The film screen.** Starts by itself, opens on the story's own place, readable text, few buttons.
5. **One wow of our own.** The time slider on Now, then one Story World as a test.
6. **Reasons to return.** Country pages, "Still going on", hide a topic.
7. **Phones, speed, sharing.** Vertical clips, share cards, a mid-range phone.
8. **Five strangers, then launch.**

## Ready for X only when all of these are true

- News collected less than an hour ago, for 7 days in a row, and 7 editions in a row on time.
- 30 films read by hand: no wrong fact, no cut or wrong title, under 10% of captions not about the story.
- An Earth is visible within one second on a mid-range phone, and a film starts by itself.
- Five people who have never seen it can say what happened in the world after one minute, without help.
- `reviewer` has no open serious problem.
- One film and one vertical clip we're proud of.
