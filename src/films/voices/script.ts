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
  note: "Each point is a piece of land. Flags cover no disputed ground. Shapes: Natural Earth.",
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
      main: "On 28 December, American jets attacked Havana’s harbour.",
      more: "Four warehouses were hit, US officials say. One person was injured, Cuba says.",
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
      id: "stories",
      chapter: "Two stories",
      main: "Washington says it hit a “dangerous drone program”.",
      more: "Havana calls it an “international crime”.",
      cites: [
        {
          source: attack,
          quotes: [
            'US Secretary of State Marco Rubio described the strike as against a "dangerous drone program" and a "threat" to national security.',
            'He condemned the US strikes as an "international crime"',
          ],
          how: "“He” is Cuba’s president, Miguel Díaz-Canel.",
        },
      ],
    },
    {
      // Never cut this while the film repeats the "drone program" claim: it is the other half.
      id: "proof",
      main: "The proof is disputed.",
      more: "Experts said the drones in Trump’s photos were mostly for watching and likely no immediate risk.",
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
      more: "France, Spain and Norway: it broke international law. Germany and Britain: we have not seen enough evidence to justify it.",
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
      more: "India and Japan urged restraint.",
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
      id: "map",
      chapter: "Where they stood",
      // In the line itself, so no screen size or text version can lose who did the sorting.
      main: "102 countries, sorted by Earthlog.",
      more: "",
      extra: 3,
      note: "Map: Equal Earth, true sizes. Tap a country to read its statement.",
      // Equal in brightness, no red or green: no side is "bad".
      key: [
        {
          color: "#ff8c3d",
          count: 29,
          text: "condemned or opposed the strikes, or called them illegal",
        },
        {
          color: "#9eccff",
          count: 57,
          text: "voiced concern, or asked for calm",
        },
        { color: "#cc99ff", count: 3, text: "supported the strikes" },
        {
          color: "#b8b8b3",
          count: 13,
          text: "said something else",
        },
      ],
      cites: [
        {
          source: reactions,
          figures: [{ label: "Entries under “Countries”", value: "102", key: "countries" }],
          sums: ["29 + 57 + 3 + 13 = 102"],
          how: "Sorted by Earthlog, by hand, from the words the source uses. “Asked for calm” includes asking for respect for the law; “something else” includes watching events and advising travellers. Unclear statements are not put on a side. Every statement is in “What each country said”, so you can check where we put it. The page lists Palestine, Taiwan, Kosovo and Vatican City as countries; the United States and Cuba are not in the list.",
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
      more: "Europe’s air safety agency advises airlines to avoid Cuba’s sky until 4 January.",
      extra: 1.5,
      cites: [
        {
          source: attack,
          quotes: [
            "The European Union Aviation Safety Agency issued a recommendation for airlines to avoid Cuban airspace until January 4",
          ],
        },
      ],
    },
  ],
};
