// "The world answers": the US strikes on Cuba, told by who said what. Every quote below is
// checked word for word against the recorded words of its source (test/films.test.ts). Each
// scene cites the statement or report itself; Wikipedia only where that could not be opened.
import type { Figure, FilmScript, FilmSource } from "../types.ts";

const reactions = "reactions";

/** A statement or report we opened and read ourselves. Only short quotations are kept. */
const original = (outlet: string, title: string, day: number, url: string): FilmSource => ({
  name: `${outlet}: ${title}`,
  when: `${day} December`,
  version: `${day} December 2026, read 30 December 2026`,
  url,
  license: "short quotation",
});

/** An answer in YouGov's table. */
const poll = (answer: string, share: string): Figure => ({
  label: answer,
  value: share,
  key: `yougov/${answer}`,
});

export const voices: FilmScript = {
  id: "the-world-answers",
  title: "The world answers",
  kind: "War and politics",
  date: "30 December 2026",
  summary: "American jets struck Havana. 102 countries said what they think of it.",
  note: "Each point is a piece of land. Flags cover no disputed ground. Shapes: Natural Earth.",
  sources: {
    elpais: original(
      "El País",
      "United States launches “precision strike” against Cuba",
      28,
      "https://english.elpais.com/usa/2026-12-28/trump-says-us-has-launched-attack-on-cuba.html",
    ),
    aljazeera: original(
      "Al Jazeera",
      "US launches military strike against Cuba",
      28,
      "https://www.aljazeera.com/news/2026/12/28/trump-says-us-launched-strike-against-cuba",
    ),
    world: original(
      "Al Jazeera",
      "World reacts to US military attack on Cuba",
      28,
      "https://www.aljazeera.com/news/2026/12/28/world-reacts-to-us-military-attack-on-cuba",
    ),
    // Published on the 28th; these are the words of its update.
    bbc: original(
      "BBC News",
      "Why has the US struck Cuba and what do we know so far?",
      29,
      "https://www.bbc.com/news/articles/ckz66p2x3lzeo",
    ),
    wired: original(
      "WIRED",
      "The Truth About Cuba’s “Dangerous” Drone Program",
      28,
      "https://www.wired.com/story/the-truth-about-cubas-dangerous-drone-program/",
    ),
    brazil: original(
      "Brazil’s foreign ministry",
      "Ataque dos Estados Unidos a Cuba",
      28,
      "https://www.gov.br/mre/pt-br/canais_atendimento/imprensa/notas-a-imprensa/ataque-dos-estados-unidos-a-cuba",
    ),
    mexico: original(
      "Mexico’s foreign ministry",
      "México rechaza el uso de la fuerza contra Cuba",
      28,
      "https://www.gob.mx/sre/prensa/mexico-rechaza-el-uso-de-la-fuerza-contra-cuba-y-llama-al-cese-inmediato-de-las-acciones-militares",
    ),
    uruguay: original(
      "Uruguay’s foreign ministry",
      "Gobierno uruguayo expresa rechazo a acción militar unilateral contra Cuba",
      28,
      "https://www.gub.uy/ministerio-relaciones-exteriores/comunicacion/comunicados/gobierno-uruguayo-expresa-rechazo-accion-militar-unilateral-contra-cuba",
    ),
    rtve: original(
      "RTVE",
      "Ataque de EEUU a Cuba: reacciones del Gobierno y los partidos",
      28,
      "https://www.rtve.es/noticias/20261228/reacciones-nacionales-ataque-estados-unidos-cuba/17375743.shtml",
    ),
    independent: original(
      "The Independent",
      "Foreign Secretary Ed Miliband says UK Government cannot support Trump’s Cuba strike",
      29,
      "https://www.independent.co.uk/news/uk/home-news/cuba-uk-reaction-ed-miliband-trump-b3109434.html",
    ),
    lusa: original(
      "Lusa",
      "Cabo Verde: President condemns US attack on Cuba, calls for dialogue",
      29,
      "https://www.lusa.pt/article/Xg0bxdBGK4xh9M3XPMynDDMSZM5iuSI1",
    ),
    china: original(
      "China’s foreign ministry",
      "Remarks on U.S. Strike on Cuba",
      28,
      "https://www.fmprc.gov.cn/mfa_eng/xw/fyrbt/202612/t20261228_12087549.html",
    ),
    ddnews: original(
      "DD News",
      "India Expresses Concern Over US Military Strike on Cuba",
      28,
      "https://ddnews.gov.in/en/india-expresses-concern-over-us-military-strike-on-cuba-calls-for-restraint-and-dialogue/",
    ),
    yougov: original(
      "YouGov",
      "Do you approve or disapprove of the U.S. attacks on Cuba?",
      28,
      "https://yougov.com/en-us/daily-results/20261228-f83b5-1",
    ),
    easa: original(
      "EU Aviation Safety Agency",
      "Airspace of Cuba, bulletin CZIB-2026-10",
      28,
      "https://www.easa.europa.eu/en/domains/air-operations/czibs/czib-2026-10",
    ),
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
      main: "On 28 December, American jets attacked the port of Havana.",
      more: "Four warehouses were hit, US officials say. One person was injured, Cuba says.",
      cites: [
        {
          source: "elpais",
          quotes: [
            "following a U.S. strike in Havana, Cuba, Monday, Dec. 28, 2026.",
            "said the operation destroyed the military facility and naval shipyard in the port of Havana.",
            "carried out by F-35 fighter jets.",
          ],
        },
        {
          source: "aljazeera",
          quotes: [
            "The US attack on Havana began at 3am local time (07:00 GMT), CBS News reported, quoting US officials. US forces struck four warehouse units in Havana that housed the Cuban military’s underwater and aerial drones, the officials said.",
            "damaging its infrastructure and injuring one person, he said in a post on X.",
          ],
          how: "“He” is Cuba’s president, Miguel Díaz-Canel.",
        },
      ],
    },
    {
      id: "stories",
      chapter: "Two stories",
      main: "Washington says it hit a “dangerous” drone program.",
      more: "Havana calls it an “illegal and cowardly attack”.",
      cites: [
        {
          source: "wired",
          quotes: [
            "Specifically, the Trump administration claimed that Cuba had been developing a “dangerous” drone program that, according to secretary of state Marco Rubio, “was a threat to the national security of the United States.”",
          ],
          how: "“Washington” is the US government.",
        },
        {
          source: "bbc",
          quotes: [
            'Díaz-Canel accused the US of wanting to "exterminate" the Cuban people and engaging in an "illegal and cowardly attack".',
          ],
          how: "“Havana” is Cuba’s government: Miguel Díaz-Canel is its president.",
        },
      ],
    },
    {
      // Never cut this while the film repeats the "drone program" claim: it is the other half.
      id: "proof",
      main: "The proof is disputed.",
      more: "Experts said the drones Trump showed have limited abilities and range.",
      cites: [
        {
          source: "wired",
          quotes: [
            "Experts say images shared by the Trump administration show UAVs with limited capabilities and ranges",
            "Based on images shared on Truth Social by Donald Trump, experts largely disagree.",
            "The seeming lack of sophistication and capabilities of the drones shown off by US officials Monday doesn’t necessarily mean Cuba’s program posed no threat at all, says Sarah Kreps",
          ],
          how: "UAVs are drones. The experts disagree with the claim that the program was a threat to the United States; one of them says it may still have been one.",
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
          source: "brazil",
          quotes: [
            "O governo brasileiro condena nos mais veementes termos os ataques militares perpetrados pelos Estados Unidos contra a República de Cuba",
          ],
          how: "In English: the government of Brazil condemns in the strongest terms the military attacks by the United States against the Republic of Cuba.",
        },
        {
          source: "mexico",
          quotes: [
            "El Gobierno de México reitera su firme rechazo a la amenaza o al uso de la fuerza, incluida cualquier intervención militar",
          ],
          how: "In English: the government of Mexico repeats that it firmly rejects the threat or use of force, including any military intervention.",
        },
        {
          source: "uruguay",
          quotes: [
            "El Gobierno uruguayo expresa su firme rechazo a la acción militar unilateral por parte de los Estados Unidos de América contra Cuba",
          ],
          how: "In English: the government of Uruguay firmly rejects the one-sided military action by the United States of America against Cuba.",
        },
        {
          source: "world",
          quotes: [
            "Colombian President Abelardo De La Espriella backed the US strikes",
            "President Javier Milei expressed support for the US military strikes",
          ],
          how: "Javier Milei is the president of Argentina. Abelardo De La Espriella is the president of Colombia.",
        },
        {
          source: reactions,
          quotes: ["President Nayib Bukele voiced support for the strikes"],
          how: "Nayib Bukele is the president of El Salvador.",
        },
      ],
    },
    {
      id: "mexico",
      main: "“We demand unconditional respect for Cuba’s sovereignty and territorial integrity.”",
      more: "President Claudia Sheinbaum of Mexico",
      cites: [
        {
          source: "world",
          quotes: [
            "President Claudia Sheinbaum demanded an end to further aggression.",
            "“We demand unconditional respect for Cuba’s sovereignty and territorial integrity, as well as an end to any action that threatens peace,” Sheinbaum said in a statement shared on X.",
          ],
          how: "From the part of the report about Mexico.",
        },
      ],
    },
    {
      id: "argentina",
      main: "“Excellent.”",
      more: "President Javier Milei of Argentina, on a post calling for the destruction of Cuba’s government",
      cites: [
        {
          source: "world",
          quotes: [
            "President Javier Milei expressed support for the US military strikes, writing “excellent” in response to a post on X calling for the destruction of the Cuban government.",
          ],
          how: "From the part of the report about Argentina.",
        },
      ],
    },
    {
      id: "europe",
      main: "America’s allies in Europe did not agree either.",
      more: "France, Spain and Norway: it broke international law. Germany and Britain: we have not seen enough evidence to justify it.",
      cites: [
        {
          source: "world",
          quotes: [
            "French President Emmanuel Macron denounced the attack, saying that it violated international law",
            "“The US attack on Cuba is not in line with international law or the UN Charter,” Foreign Minister Espen Barth Eide said.",
            "Germany has not yet seen sufficient evidence to justify the US strike on Cuba under international law, government spokesman Stefan Kornelius said.",
          ],
          how: "Emmanuel Macron is the president of France, Espen Barth Eide the foreign minister of Norway. All five countries are in Europe, and are allies of America in NATO.",
        },
        {
          source: "rtve",
          quotes: [
            'El Gobierno en funciones califica el ataque de Estados Unidos a Cuba de este lunes de "flagrante vulneración del derecho internacional".',
          ],
          how: "In English: the acting government of Spain calls Monday’s attack by the United States on Cuba a “flagrant violation of international law”.",
        },
        {
          source: "independent",
          quotes: [
            "Mr Miliband told reporters: “We haven’t seen the evidence that would justify this military action in international law, and that’s why we can’t support it as a Government.",
          ],
          how: "Ed Miliband is the foreign secretary of Britain.",
        },
      ],
    },
    {
      id: "africa",
      main: "“Nothing justifies a military attack on another country.”",
      more: "President José Maria Neves of Cape Verde",
      cites: [
        {
          source: "lusa",
          quotes: ["Cabo Verde: President condemns US attack on Cuba, calls for dialogue"],
          how: "Cabo Verde is Cape Verde’s own name for itself. Only the headline can be read without paying, so his exact words below are from Wikipedia.",
        },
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
      main: "Russia and China condemned the strikes.",
      more: "India and Japan urged restraint.",
      cites: [
        {
          source: "china",
          quotes: [
            "The U.S. again used force against a sovereign state.",
            "China strongly condemns the act.",
          ],
        },
        {
          source: "world",
          quotes: [
            "Kremlin foreign policy aide Yuri Ushakov also condemned the attack. “It’s an act of unprovoked aggression,” he told reporters.",
          ],
          how: "The Kremlin is the office of Russia’s president.",
        },
        {
          source: "ddnews",
          quotes: [
            "“India calls for restraint, respect for sovereignty and territorial integrity and a return to the path of dialogue and diplomacy to resolve all issues,”",
          ],
          how: "A statement of India’s foreign ministry, as reported by India’s public broadcaster.",
        },
        {
          source: reactions,
          quotes: [
            "Foreign Minister Toshimitsu Motegi called on both parties to avoid escalation following the strikes",
          ],
          how: "Toshimitsu Motegi is the foreign minister of Japan.",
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
          source: "yougov",
          quotes: ["Survey conducted on December 28, 2026 on 3891 U.S. adults"],
          figures: [
            poll("Strongly disapprove", "43%"),
            poll("Somewhat disapprove", "9%"),
            poll("Strongly approve", "14%"),
            poll("Somewhat approve", "12%"),
            poll("Not sure", "22%"),
          ],
          sums: ["43 + 9 = 52", "14 + 12 = 26"],
          how: "The sums are ours: strongly and somewhat, added together.",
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
          source: "easa",
          quotes: [
            "Not operate within FIR Habana (MUFH) at all altitudes and flight levels",
            "4/01/2027, unless reviewed earlier.",
          ],
          how: "The first is the agency’s advice to airlines, the second how long it is valid: until 4 January 2027. FIR Habana is the airspace that Cuba controls. The agency works for the European Union.",
        },
      ],
    },
  ],
};
