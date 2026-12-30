// Contexte historique à l'écran : réglage, rangées sans chevauchement, faits glissés dans la frise.
import { describe, expect, it } from "vitest";
import { HISTORY } from "@stemma84/core";
import { packFacts, shownFacts } from "../src/tree/history.tsx";
import { factEnd, factStart } from "../src/tree/ChronologyScreen.tsx";
import { mergeFacts } from "../src/tree/TimelineView.tsx";

describe("contexte historique", () => {
  it("se masque, se réduit à l'essentiel ou se montre en entier", () => {
    expect(shownFacts(HISTORY, "off")).toEqual([]);
    const main = shownFacts(HISTORY, "main");
    expect(main.length).toBeGreaterThan(20);
    expect(main.length).toBeLessThan(HISTORY.length);
    expect(shownFacts(HISTORY, "all")).toHaveLength(HISTORY.length);
  });

  it("range les faits sans chevauchement, et laisse ce qui ne tient pas", () => {
    const placed = packFacts([{ from: 0, to: 200, text: 50 }, { from: 100, to: 104, text: 60 }, { from: 150, to: 154, text: 60 }, { from: 390, to: 395, text: 60 }], 2, 400);
    expect(placed).toEqual([
      { index: 0, row: 0, textX: 5 },
      { index: 1, row: 1, textX: 109 },
      { index: 3, row: 0, textX: 325 },
    ]);
  });

  it("étend une année seule de janvier à décembre", () => {
    expect([factStart("1816-00-00"), factEnd({ sort: "1816-00-00", endSort: "1817-00-00", category: "crisis" })]).toEqual([1816, 1818]);
    expect(factEnd({ sort: "1958-10-04", endSort: null, category: "regime" })).toBeGreaterThan(2025);
  });

  it("glisse les faits à leur date, avant les événements sans date", () => {
    const merged = mergeFacts([{ id: "a", sort: "1850" }, { id: "b", sort: "1880" }, { id: "c", sort: null }], [{ id: "y", sort: "1890" }, { id: "x", sort: "1870" }]);
    expect(merged.map((e) => ("fact" in e ? e.fact.id : e.item.id))).toEqual(["a", "x", "b", "y", "c"]);
  });
});
