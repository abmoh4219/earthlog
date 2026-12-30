// The site's share card (ADR-0026), also used by pages without their own: the latest
// edition's stories on the map.
import { listEditions, loadEdition } from "@/lib/bundles";
import { CARD, CARD_TYPE, card } from "@/lib/og";

export const size = CARD;
export const contentType = CARD_TYPE;
export const alt = "Earthlog: the news, where it happened, in 3D";

export default async function Image() {
  const date = (await listEditions())[0];
  const e = date ? await loadEdition(date) : undefined;
  return card({
    eyebrow: "New stories every half hour",
    title: "The news, where it happened, in 3D.",
    note: "Every sentence links to its source.",
    points: (e?.stories ?? []).flatMap((s) =>
      s.place ? [{ lon: s.place.lon, lat: s.place.lat }] : [],
    ),
  });
}
