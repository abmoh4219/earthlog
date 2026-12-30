// "The world answers": the US strikes on Cuba, told by who said what. Every quote below is
// checked word for word against the recorded page (test/films.test.ts).
import type { FilmScript } from "../types.ts";

const attack = "attack";
const reactions = "reactions";

export const voices: FilmScript = {
  id: "the-world-answers",
  title: "The world answers",
  kind: "War and politics",
  date: "30 December 2026",
  summary: "American jets struck Havana. 102 countries said what they think of it.",
  note: "Each point is a piece of land. A flag shows who is speaking, and covers no disputed ground. Shapes: Natural Earth.",
  sources: {
    attack: {
      name: "Wikipedia: 2026 United States attack on Cuba",
      version: "version of 30 December 2026",
      url: "https://en.wikipedia.org/w/index.php?oldid=1394003717",
      license: "CC BY-SA 4.0",
    },
    reactions: {
      name: "Wikipedia: International reactions to the 2026 United States attack on Cuba",
      version: "version of 30 December 2026",
      url: "https://en.wikipedia.org/w/index.php?oldid=1394003892",
      license: "CC BY-SA 4.0",
    },
  },
  scenes: [
    {
      id: "strike",
      chapter: "What happened",
      // The page gives 01:57 for Washington (EST) and 02:57 for Havana.
      main: "At 2:57 in the morning on 28 December, American jets attacked Havana’s harbour.",
      more: "Four warehouses were hit, US officials say. Cuba says one person was injured.",
      cites: [
        {
          source: attack,
          quotes: [
            "the operation began on December 28 at 01:57 EST (02:57 CDT; 06:57 UTC)",
            "US officials reported that four warehouses were struck, while Cuban president Miguel Díaz-Canel said that one person was injured.",
            "carried out by four F-35 stealth fighter jets",
          ],
        },
      ],
    },
    {
      id: "washington",
      chapter: "Two stories",
      main: "Washington: we hit a “dangerous drone program”.",
      more: "It threatened the United States, says Secretary of State Marco Rubio.",
      cites: [
        {
          source: attack,
          quotes: [
            'US Secretary of State Marco Rubio described the strike as against a "dangerous drone program" and a "threat" to national security.',
          ],
        },
      ],
    },
    {
      id: "havana",
      main: "Havana: this is an “international crime”.",
      more: "Cuba had no weapons meant to attack America, says President Miguel Díaz-Canel.",
      cites: [
        {
          source: attack,
          quotes: [
            'He condemned the US strikes as an "international crime"',
            "saying Cuba had no offensive weapons intended to strike the US and would not have them in the future.",
          ],
        },
      ],
    },
    {
      id: "proof",
      main: "The proof is disputed.",
      more: "Experts said most drones in Trump’s photos were made to watch, not to attack.",
      cites: [
        {
          source: attack,
          quotes: [
            "experts described the drones depicted in the photos as mostly short- to medium-range reconnaissance systems that likely did not pose an immediate security risk to the United States.",
          ],
        },
      ],
    },
    {
      id: "blockade",
      chapter: "How it came to this",
      main: "Cuba had lived under an American fuel blockade for almost a year.",
      more: "Two days before the strike, diesel on its way to Cuba was seized in the Dominican Republic.",
      cites: [
        {
          source: attack,
          quotes: [
            "The attack followed an almost one-year fuel blockade on Cuba",
            "On December 26, authorities in the Dominican Republic, with assistance from the US Department of Homeland Security, seized approximately 70,000 gallons of diesel while it was in transit to Cuba.",
          ],
        },
      ],
    },
    {
      id: "americas",
      chapter: "The world answers",
      main: "Latin America was divided.",
      more: "Colombia, Argentina and El Salvador backed the strikes. Brazil, Mexico and Uruguay opposed them.",
      cites: [
        {
          source: reactions,
          quotes: [
            "President Abelardo de la Espriella applauded the strikes",
            "President Javier Milei expressed his support for the strikes",
            "President Nayib Bukele voiced support for the strikes",
            "The Foreign Ministry condemned the US attack and stated that the operation violated international law",
            "The Secretariat of Foreign Affairs reiterated its rejection of the use of military force",
            "The Ministry of Foreign Relations issued a statement opposing the strikes",
          ],
          how: "Wikipedia asks for a better source for Colombia: its entry rests on a post by the president.",
        },
      ],
    },
    {
      id: "mexico",
      main: "“Full respect for Cuba’s sovereignty and territorial integrity.”",
      more: "President Claudia Sheinbaum of Mexico",
      cites: [
        {
          source: attack,
          quotes: [
            'Mexican president Claudia Sheinbaum opposed the attacks, demanding "full respect for Cuba\'s sovereignty and territorial integrity, as well as an end to any action that threatens peace."',
          ],
        },
      ],
    },
    {
      id: "argentina",
      main: "The destruction of Cuba’s communist regime is “a categorical imperative”.",
      more: "President Javier Milei of Argentina",
      cites: [
        {
          source: reactions,
          quotes: [
            "the destruction of the communist regime in Cuba is a categorical imperative for the protection of the American continent.",
          ],
        },
      ],
    },
    {
      id: "europe",
      main: "America’s allies in Europe did not agree either.",
      more: "France, Spain and Norway: it broke international law. Germany and Britain: we have not seen enough to justify it.",
      cites: [
        {
          source: reactions,
          quotes: [
            "French President Emmanuel Macron deplored that the attack carried out by the US took place in violation of international law",
            'Spain\'s acting government condemned the strikes as a "flagrant violation of international law,"',
            "Foreign Minister Espen Barth Eide condemned the attack on Cuba as a violation of international law and UN Charter",
            "the German government has no sufficient evidence to justify military intervention in this matter in accordance with international law",
            'the UK government "can\'t support" the attack because it hasn\'t "seen the evidence that would justify this military action in international law".',
          ],
        },
      ],
    },
    {
      id: "africa",
      main: "“Nothing justifies a military attack on another country.”",
      more: "President José Maria Neves of Cape Verde",
      cites: [
        {
          source: reactions,
          quotes: [
            'President José Maria Neves condemned the attack on Cuba, and stated "nothing justifies a military attack on another country."',
          ],
        },
      ],
    },
    {
      id: "asia",
      main: "Russia and China called in the Security Council.",
      more: "India and Japan asked both sides to step back and talk.",
      cites: [
        {
          source: reactions,
          quotes: [
            "The meeting, requested by Russia and China in response to the US action",
            "India called for restraint, respect for sovereignty and territorial integrity, and a return to the path of dialogue and diplomacy to resolve all issues.",
            "Foreign Minister Toshimitsu Motegi called on both parties to avoid escalation following the strikes",
          ],
        },
      ],
    },
    {
      id: "oceania",
      main: "“We don’t want to see the consequences of war …”",
      more: "Prime Minister Anthony Albanese of Australia",
      cites: [
        {
          source: reactions,
          quotes: [
            "we don't want to see the consequences of war that have an impact right around the world",
          ],
        },
      ],
    },
    {
      id: "count",
      main: "In two days, 102 countries had spoken.",
      more: "",
      extra: 1.5,
      cites: [
        {
          source: reactions,
          figures: [{ label: "Entries under “Countries”", value: "102", key: "countries" }],
          how: "Counted by Earthlog. The page lists Palestine, Taiwan, Kosovo and Vatican City as countries; the United States and Cuba are not in the list.",
        },
      ],
    },
    {
      id: "map",
      chapter: "Where they stood",
      main: "",
      more: "",
      extra: 3,
      note: "Map: Equal Earth, true sizes. Sorted by Earthlog from the words the source uses. Tap a country to read its statement.",
      // Equal in brightness, no red or green: no side is "bad".
      key: [
        {
          color: "#ff8c3d",
          count: 29,
          text: "condemned or opposed the strikes, or called them a breach of international law",
        },
        {
          color: "#9eccff",
          count: 57,
          text: "voiced concern, asked for calm or for respect for the law",
        },
        { color: "#cc99ff", count: 3, text: "voiced support for the strikes" },
        {
          color: "#b8b8b3",
          count: 13,
          text: "said something else, such as watching events or advising travellers",
        },
      ],
      cites: [
        {
          source: reactions,
          figures: [{ label: "Entries under “Countries”", value: "102", key: "countries" }],
          sums: ["29 + 57 + 3 + 13 = 102"],
          how: "Sorted by Earthlog, by hand; unclear statements are not put on a side. Every statement is in “What each country said”, so you can check where we put it.",
        },
      ],
    },
    {
      id: "home",
      chapter: "At home",
      main: "At home, America was split too.",
      more: "52% disapproved of the strikes, 26% approved, 22% were not sure.",
      cites: [
        {
          source: attack,
          quotes: [
            "A YouGov poll conducted on December 28 found that 52% of American adults disapproved of the US strikes on Cuba, while 26% approved and 22% were unsure.",
          ],
        },
      ],
    },
    {
      id: "next",
      chapter: "What comes next",
      main: "What comes next is open.",
      more: "The Security Council met on 29 December. Europe’s air safety agency advises airlines to avoid Cuba’s sky until 4 January.",
      extra: 1.5,
      cites: [
        {
          source: attack,
          quotes: [
            "The UN Security Council held an emergency meeting on December 29 to discuss the situation.",
            "The European Union Aviation Safety Agency issued a recommendation for airlines to avoid Cuban airspace until January 4",
          ],
        },
      ],
    },
  ],
};
