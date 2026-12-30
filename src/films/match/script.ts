// "The unfinished flag": South Africa v England, second Test, December 2026. Every number is
// looked up again in the recorded pages, and every sum worked out again (test/films.test.ts).
// Sky Sports reported the matches and comes first; Wikipedia is background.
import { original } from "../original.ts";
import type { Cite, Figure, FilmScript } from "../types.ts";

const tour = "tour";

/** Words of the second Test's scorecard, as Sky Sports has them. */
const WON = "South Africa win by 191 runs.";
const CARD_SA1 = "South Africa 1st innings Total 247 all out";
const CARD_ENG1 = "England 1st innings Total 267 all out";
const CARD_SA2 = "South Africa 2nd innings Total 428 all out";
const CARD_ENG2 = "England 2nd innings Total 217 all out";
const card = (quotes: readonly string[], rest: Omit<Cite, "source" | "quotes"> = {}): Cite => ({
  source: "scorecard",
  quotes,
  ...rest,
});

/** A field of a match on the tour page; the key says which. */
const field = (label: string, value: string, key: string): Figure => ({ label, value, key });
const SA1 = field("South Africa, first innings", "247", "2nd Test/score-team1-inns1");
const ENG1 = field("England, first innings", "267", "2nd Test/score-team2-inns1");
const SA2 = field("South Africa, second innings", "428", "2nd Test/score-team1-inns2");
const ENG2 = field("England, second innings", "217", "2nd Test/score-team2-inns2");
const BEDINGHAM = field(
  "South Africa’s top scorer, second innings",
  "David Bedingham 182",
  "2nd Test/runs-team1-inns2",
);
const RESULT = field("Result", "South Africa won by 191 runs", "2nd Test/result");
const BEFORE = field("Result, first Test", "England won by 218 runs", "1st Test/result");

export const match: FilmScript = {
  id: "the-unfinished-flag",
  title: "The unfinished flag",
  kind: "Sport, cricket",
  date: "30 December 2026",
  summary: "England needed 409 runs to win. Every run is one light.",
  note: "Each light is one run, or one wicket where the film says so. Field, streets and buildings: © OpenStreetMap contributors, OpenMapTiles. The stands are not on the map, so they are not shown; trees and windows are drawn.",
  sources: {
    scorecard: original(
      "Sky Sports",
      "Scorecard, South Africa v England, second Test",
      undefined,
      "https://www.skysports.com/cricket/south-africa-v-england/scorecard/c5870f6d-0468-5b42-8745-591a863c4a54",
    ),
    firstTest: original(
      "Sky Sports",
      "England beat South Africa by 218 runs in first Test in Johannesburg",
      "21 December",
      "https://www.skysports.com/cricket/news/13626009/england-beat-south-africa-by-218-runs-in-first-test-in-johannesburg-to-take-1-0-lead-in-three-match-series",
    ),
    dayThree: original(
      "Sky Sports",
      "David Bedingham’s monster knock spurs South Africa to commanding 385-run lead over England",
      "28 December",
      "https://www.skysports.com/cricket/news/12123/13628076/david-bedinghams-monster-knock-spurs-south-africa-to-commanding-385-run-lead-over-england-on-third-day-of-second-test",
    ),
    tour: {
      name: "Wikipedia: English cricket team in South Africa in 2026–27",
      version: "version of 30 December 2026",
      url: "https://en.wikipedia.org/w/index.php?oldid=1393930380",
      license: "CC BY-SA 4.0",
    },
    teams: {
      name: "Cricsheet: ball-by-ball file of the first Test",
      version: "file 1525671.json",
      url: "https://cricsheet.org/matches/",
      license: "ODC-BY 1.0",
    },
  },
  scenes: [
    {
      id: "result",
      chapter: "What happened",
      main: "South Africa beat England by 191 runs.",
      more: "It was the second Test, at Centurion. In cricket a run is a point. Here, every run is one light.",
      cites: [
        card([WON, "Venue: SuperSport Park, Centurion", CARD_SA1, CARD_SA2, CARD_ENG1, CARD_ENG2], {
          sums: ["247 + 428 = 675", "267 + 217 = 484", "675 - 484 = 191"],
        }),
        {
          source: tour,
          figures: [
            RESULT,
            field("Place", "Centurion Park, Centurion", "2nd Test/venue"),
            SA1,
            SA2,
            ENG1,
            ENG2,
          ],
        },
      ],
    },
    {
      id: "defeat",
      chapter: "Before",
      main: "One match earlier, they had been crushed.",
      more: "In Johannesburg, England won by 218 runs. Each wall holds all the runs of one team.",
      cites: [
        {
          source: "firstTest",
          quotes: [
            "England wrapped up an emphatic 218-run victory over South Africa in Johannesburg",
            "England 372 all out after 93.2 overs in first innings",
            "England 328-8-declared after 72 overs in second innings",
            "South Africa 150 all out after 50.5 overs in first innings",
            "South Africa 332 all out after 92.2 overs in second innings",
          ],
          sums: ["372 + 328 = 700", "150 + 332 = 482", "700 - 482 = 218"],
        },
        {
          source: tour,
          figures: [
            BEFORE,
            field("Place", "Wanderers Stadium, Johannesburg", "1st Test/venue"),
            field("England, first innings", "372", "1st Test/score-team1-inns1"),
            field("England, second innings", "328", "1st Test/score-team1-inns2"),
            field("South Africa, first innings", "150", "1st Test/score-team2-inns1"),
            field("South Africa, second innings", "332", "1st Test/score-team2-inns2"),
          ],
        },
      ],
    },
    {
      id: "behind",
      main: "In the new match, they fell behind again.",
      more: "After one turn each, South Africa had 247 runs and England 267.",
      cites: [card([CARD_SA1, CARD_ENG1]), { source: tour, figures: [SA1, ENG1] }],
    },
    {
      id: "bedingham",
      chapter: "The turn",
      main: "Then came a man who was not in the team one match before.",
      more: "His name is David Bedingham. These are his 182 runs.",
      cites: [
        {
          source: "dayThree",
          quotes: [
            "Bedingham, 32, had been dropped from the first Test in Johannesburg",
            "David Bedingham's epic 182 pushed South Africa into the driving seat at stumps on day three of the second Test",
          ],
        },
        card(["Bedingham c Cox b Baker; 182 runs, 218 balls"]),
        { source: tour, figures: [BEDINGHAM] },
        {
          source: "teams",
          figures: [
            field(
              "South Africa’s eleven in the first Test",
              "AK Markram, MJ Ackerman, Zubayr Hamza, T Bavuma, LG Pretorius, RD Rickelton, PWA Mulder, M Jansen, SR Harmer, K Rabada, A Nortje",
              "teams/South Africa",
            ),
          ],
          how: "David Bedingham is not among them.",
        },
      ],
    },
    {
      id: "total",
      main: "His 182 carried South Africa to 428.",
      more: "More than 4 of every 10 runs were his. No team has scored more in one turn in this series.",
      extra: 1,
      cites: [
        card(["Bedingham c Cox b Baker; 182 runs, 218 balls", CARD_SA2], {
          sums: ["182 / 428 = 0.43"],
        }),
        {
          source: "firstTest",
          quotes: ["England 372 all out after 93.2 overs in first innings"],
          how: "372 is the next highest total. The two matches had eight: 428, 372, 332, 328, 267, 247, 217 and 150.",
        },
        {
          source: tour,
          figures: [
            BEDINGHAM,
            SA2,
            field("The next highest total", "372", "1st Test/score-team1-inns1"),
          ],
        },
      ],
    },
    {
      id: "target",
      chapter: "The chase",
      main: "Now England needed 409 to win.",
      more: "So this is England’s flag, with 409 empty places.",
      cites: [
        card([CARD_SA1, CARD_SA2, CARD_ENG1], {
          sums: ["247 + 428 - 267 + 1 = 409"],
          how: "South Africa’s runs, less England’s first innings, and one more to win.",
        }),
        {
          source: tour,
          figures: [SA1, SA2, ENG1],
        },
      ],
    },
    {
      id: "unfinished",
      main: "They stopped at 217.",
      more: "The flag stays unfinished.",
      atLeast: 11,
      cites: [card([CARD_ENG2, WON]), { source: tour, figures: [ENG2, RESULT] }],
    },
    {
      id: "nortje",
      chapter: "One constant",
      main: "One man was there in the defeat and in the victory.",
      more: "Anrich Nortje took 9 wickets in the match they lost, and 8 in the match they won.",
      cites: [
        {
          source: "firstTest",
          quotes: ["Anrich Nortje (6-96)", "Anrich Nortje (3-85)"],
          sums: ["6 + 3 = 9"],
          how: "6-96 means 6 wickets for 96 runs.",
        },
        card(
          [
            "Nortje: 13 overs, 0 maidens, 82 runs, 4 wickets",
            "Nortje: 10 overs, 1 maidens, 59 runs, 4 wickets",
          ],
          { sums: ["4 + 4 = 8"] },
        ),
        {
          source: tour,
          figures: [
            field(
              "First Test, first innings",
              "Anrich Nortje 6/96",
              "1st Test/wickets-team1-inns1",
            ),
            field(
              "First Test, second innings",
              "Anrich Nortje 3/85",
              "1st Test/wickets-team1-inns2",
            ),
            field(
              "Second Test, first innings",
              "Anrich Nortje 4/82",
              "2nd Test/wickets-team2-inns1",
            ),
            field(
              "Second Test, second innings",
              "Anrich Nortje 4/59",
              "2nd Test/wickets-team2-inns2",
            ),
          ],
          how: "6/96 means 6 wickets for 96 runs.",
        },
      ],
    },
    {
      id: "next",
      chapter: "What comes next",
      main: "One match each. Cape Town decides.",
      more: "The third Test starts on 3 January.",
      extra: 1.5,
      cites: [
        card([WON]),
        {
          source: "dayThree",
          quotes: [
            "First Test: England won by 218 runs in Johannesburg",
            "January 3-7: Third Test, Cape Town (8.30am)",
          ],
        },
        {
          source: tour,
          figures: [
            BEFORE,
            RESULT,
            field("Third Test", "3–7 January 2027", "3rd Test/date"),
            field("Place", "Newlands Cricket Ground, Cape Town", "3rd Test/venue"),
          ],
        },
      ],
    },
  ],
};
