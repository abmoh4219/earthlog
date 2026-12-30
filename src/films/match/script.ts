// "The unfinished flag": South Africa v England, second Test, December 2026. Every number is
// looked up again in the recorded page, and every sum worked out again (test/films.test.ts).
import type { Figure, FilmScript } from "../types.ts";

const tour = "tour";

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
          sums: ["247 + 428 = 675", "267 + 217 = 484", "675 - 484 = 191"],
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
          source: tour,
          figures: [
            BEFORE,
            field("Place", "Wanderers Stadium, Johannesburg", "1st Test/venue"),
            field("England, first innings", "372", "1st Test/score-team1-inns1"),
            field("England, second innings", "328", "1st Test/score-team1-inns2"),
            field("South Africa, first innings", "150", "1st Test/score-team2-inns1"),
            field("South Africa, second innings", "332", "1st Test/score-team2-inns2"),
          ],
          sums: ["372 + 328 = 700", "150 + 332 = 482", "700 - 482 = 218"],
        },
      ],
    },
    {
      id: "behind",
      main: "In the new match, they fell behind again.",
      more: "After one turn each, South Africa had 247 runs and England 267.",
      cites: [{ source: tour, figures: [SA1, ENG1] }],
    },
    {
      id: "bedingham",
      chapter: "The turn",
      main: "Then came a man who was not in the team one match before.",
      more: "His name is David Bedingham. These are his 182 runs.",
      cites: [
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
        {
          source: tour,
          figures: [
            BEDINGHAM,
            SA2,
            field("The next highest total", "372", "1st Test/score-team1-inns1"),
          ],
          sums: ["182 / 428 = 0.43"],
        },
      ],
    },
    {
      id: "target",
      chapter: "The chase",
      main: "Now England needed 409 to win.",
      more: "So this is England’s flag, with 409 empty places.",
      cites: [
        {
          source: tour,
          figures: [SA1, SA2, ENG1],
          sums: ["247 + 428 - 267 + 1 = 409"],
          how: "South Africa’s runs, less England’s first innings, and one more to win.",
        },
      ],
    },
    {
      id: "unfinished",
      main: "They stopped at 217.",
      more: "The flag stays unfinished.",
      atLeast: 11,
      cites: [{ source: tour, figures: [ENG2, RESULT] }],
    },
    {
      id: "nortje",
      chapter: "One constant",
      main: "One man was there in the defeat and in the victory.",
      more: "Anrich Nortje took 9 wickets in the match they lost, and 8 in the match they won.",
      cites: [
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
          sums: ["6 + 3 = 9", "4 + 4 = 8"],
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
