// Détails des vignettes selon le zoom : plus on zoome, plus il y a de lignes, et elles tiennent. Données fictives.
import { describe, expect, it } from "vitest";
import { detailFactor, detailLines, LINE_H, type PersonDetails } from "../src/tree/cardDetails.ts";

const symbols = { birth: "*", union: "⚭", death: "†" };
const details: PersonDetails = {
  birth: "12 mars 1825", birthPlace: "Villeneuve-Exemple (30)", death: "4 mai 1890", deathPlace: "Saint-Fictif (39)", age: { n: 65, approx: false },
  occupations: ["Laboureur", "Cultivateur"], unions: [{ partner: "Rose MARTIN", date: "1er juin 1851" }], children: 4, parents: ["Pierre DUPONT", "Anne EXEMPLE"], portraitId: null,
};
const at = (scale: number, over: Partial<PersonDetails> = {}) => detailLines({ ...details, ...over }, symbols, { w: 150, h: 62, factor: detailFactor(scale), portrait: false, marks: false });

describe("détails des vignettes", () => {
  it("ajoute des lignes en zoomant, sans jamais dépasser la case", () => {
    const counts = [1.6, 2, 3, 4].map((s) => at(s).length);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(counts[3]).toBeGreaterThan(counts[0]!);
    for (const [i, s] of [1.6, 2, 3, 4].entries()) expect((counts[i]! + 1) * LINE_H + 10).toBeLessThanOrEqual(62 / detailFactor(s));
  });
  it("garde les dates d'abord, et montre tout au plus près", () => {
    expect(at(1.6).map((l) => l.key)).toEqual(["birth", "birth-place", "death"]);
    expect(at(4).map((l) => l.key)).toEqual(expect.arrayContaining(["birth", "death", "job", "union-0", "children"]));
  });
  it("ne montre rien de ce qui manque", () => {
    expect(at(4, { birth: null, birthPlace: null, occupations: [], unions: [], children: 0, parents: [] }).map((l) => l.key)).toEqual(["death"]);
  });
});
