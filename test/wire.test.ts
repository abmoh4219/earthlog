import { describe, expect, it } from "vitest";
import { heatOf } from "../src/scene/hot";
import { headlineSignals } from "../src/scene/newsworthy";
import { independentOutlets, sameText } from "../src/scene/wire";

const told = (outlet: string, title: string) => ({ outlet, title });

describe("one agency report carried by several outlets (29 December 2026)", () => {
  it("knows the same text, lightly edited", () => {
    expect(
      sameText(
        "Chinese foreign minister hails 'historic' year in US ties",
        "Chinese foreign minister hails ‘historic’ year in US ties",
      ),
    ).toBe(true);
    expect(
      sameText(
        "Ousted PM vows to try again after failed attempt to return to Bangladesh",
        "Ousted PM Sheikh Hasina vows to try again after failed attempt to return to Bangladesh",
      ),
    ).toBe(true);
  });

  it("doesn't take two desks' own headlines for one text", () => {
    const nepal = [
      "Helicopter crash kills four in Nepal",
      "Four killed in helicopter crash in Nepal",
      "Helicopter crash in Nepal kills all four on board",
    ];
    for (const a of nepal) for (const b of nepal) if (a !== b) expect(sameText(a, b)).toBe(false);
    expect(
      sameText(
        "Boko Haram attack kills 56 Chadian soldiers, army says",
        "Boko Haram kills 56 Chad soldiers near Niger border, army says",
      ),
    ).toBe(false);
    // Too short to tell.
    expect(sameText("US strikes Cuba", "US strikes Cuba")).toBe(false);
  });

  it("counts an outlet only for a report of its own, whatever the order", () => {
    const wire = "Thousands rally in Europe against US strikes on Cuba";
    const a = told("france24", wire);
    const b = told("mainichi", wire);
    expect(independentOutlets([a, b])).toHaveLength(1);
    const own = told("france24", "Paris crowd marches to the US embassy over Cuba");
    expect(independentOutlets([a, own, b])).toEqual(["france24"]);
    expect(independentOutlets([b, own, a])).toEqual(["france24"]);
    const third = told("bbc", "Protesters across Europe condemn attack on Cuba");
    expect(independentOutlets([a, b, third])).toHaveLength(2);
    expect(independentOutlets([])).toEqual([]);
  });

  it("doesn't let copies make a story hotter, breaking, or 'reported by 3 outlets'", () => {
    const title = "Thousands rally in Europe against US strikes on Cuba";
    const hs = ["france24", "mainichi", "hkfp"].map((outlet, i) => ({
      id: `${i}`.padStart(12, "0"),
      outlet,
      title,
      url: "https://example.org/a",
      t: "2026-12-29T08:00:00Z",
      seen: "2026-12-29T08:00:00Z",
    }));
    expect(headlineSignals(hs)).toMatchObject({ outlets: 1, regions: 1, early: 1 });
    const heat = heatOf(hs, Date.parse("2026-12-29T08:30:00Z"));
    expect(heat.breaking).toBe(false);
    expect(heat.why.join(" ")).not.toContain("3 outlets");
  });
});
