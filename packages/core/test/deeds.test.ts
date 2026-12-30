import { describe, expect, it } from "vitest";
import { deedTotals, moneyText, parseMoney } from "../src/deeds.ts";

const said = (s: string) => {
  const m = parseMoney(s);
  return m && moneyText(m).replace(/\u00a0/g, " ");
};
describe("montants des actes", () => {
  it("lit les livres, sous et deniers", () => {
    expect(said("1 200 livres 10 sous 6 deniers")).toBe("1 200 livres 10 sous 6 deniers");
    expect(said("350 l. 10 s.")).toBe("350 livres 10 sous");
    expect(said("120 livres tournois")).toBe("120 livres");
    expect(said("cent livres")).toBeNull();
    expect(said("45 livres et 25 sols")).toBe("46 livres 5 sous");
  });
  it("lit les francs et les euros", () => {
    expect(said("1.250 francs")).toBe("1 250 francs");
    expect(said("350 fr. 50 c.")).toBe("350,50 francs");
    expect(said("350,5 F")).toBe("350,50 francs");
    expect(said("12 000,75 €")).toBe("12 000,75 euros");
    expect(said("1 234 567 francs")).toBe("1 234 567 francs");
  });
  it("refuse ce qu'elle ne comprend pas, plutôt que de compter faux", () => {
    for (const s of ["", "3 écus", "environ 200 francs", "200", "200 francs par an", "10 francs 5 sous", "12 34 francs"]) expect(parseMoney(s), s).toBeNull();
  });
  it("additionne par monnaie, retire les dettes et dit ce qui n'est pas compté", () => {
    const total = deedTotals([
      { kind: "land", amount: "100 livres" },
      { kind: "debt", amount: "30 livres 10 sous" },
      { kind: "money", amount: "5 francs" },
      { kind: "other", amount: "un cochon" },
      { kind: "other", amount: null },
    ]);
    expect(total).toEqual({
      sums: [
        { unit: "livres", assets: "100 livres", debts: "30 livres 10 sous", net: "69 livres 10 sous" },
        { unit: "francs", assets: "5 francs", debts: null, net: "5 francs" },
      ],
      unread: 1,
    });
    expect(deedTotals([{ kind: "debt", amount: "10 francs" }]).sums[0]!.net).toBe("−10 francs");
  });
});
