// Catalogue des grands faits : dates lisibles, périodes à l'endroit, régimes qui se suivent, faits régionaux à leur place.
import { describe, expect, it } from "vitest";
import { factConcerns, factDuring, factYears, HISTORY, notableFacts, notableInventions, parseGedcomDate } from "../src/index.ts";

const get = (id: string) => HISTORY.find((f) => f.id === id)!;
const area = (departments: string[], communes: string[] = [], abroad = false) => ({ departments: new Set(departments), communes: new Set(communes), abroad });

describe("contexte historique", () => {
  it("a des faits complets, dans les deux langues, chacun avec sa référence", () => {
    expect(new Set(HISTORY.map((f) => f.id)).size).toBe(HISTORY.length);
    for (const f of HISTORY) {
      expect(parseGedcomDate(f.date), f.id).not.toBeNull();
      if (f.end) expect(f.endSort! >= f.sort, f.id).toBe(true);
      expect([f.fr.title, f.fr.text, f.en.title, f.en.text, f.source].every(Boolean), f.id).toBe(true);
    }
  });

  it("couvre les régimes sans trou de plus de quelques jours", () => {
    const regimes = HISTORY.filter((f) => f.category === "regime");
    const day = (s: string) => Date.parse(s) / 86_400_000;
    regimes.slice(1).forEach((f, i) => expect(Math.abs(day(f.sort) - day(regimes[i]!.endSort!)), f.id).toBeLessThan(10));
    expect(regimes.at(-1)!.end).toBeNull();
  });

  it("ne montre un fait régional que là où il s'est passé", () => {
    expect(factConcerns(get("camisards"), area(["30"]))).toBe(true);
    expect(factConcerns(get("camisards"), area(["59"]))).toBe(false);
    expect(factConcerns(get("ferry"), area([]))).toBe(true);
    expect(factConcerns(get("ferry"), area([], ["rome"], true))).toBe(false);
    expect(factConcerns(get("ww1"), area([], ["rome"], true))).toBe(true);
  });

  it("compte une période, une année seule, ou un régime qui dure", () => {
    expect(factDuring(get("ww1"), "1890-05-01", "1914-00-00")).toBe(true);
    expect(factDuring(get("ww1"), "1919-01-01", "1980-01-01")).toBe(false);
    expect(factDuring(get("no-summer"), "1817-11-02", "1900-01-01")).toBe(true);
    expect(factDuring(get("republic-5"), "1990-01-01", "2020-01-01")).toBe(true);
    expect([factYears(get("ww1")), factYears(get("ferry")), factYears(get("republic-5")), factYears(get("republic-5"), "en")]).toEqual(["1914-1918", "1882", "depuis 1958", "since 1958"]);
  });

  it("choisit peu de faits, les plus proches d'abord, dans l'ordre des dates", () => {
    const chosen = notableFacts([get("ferry"), get("republic-3"), get("ww1"), get("winegrowers"), get("metric")], 2);
    expect(chosen.map((f) => f.id)).toEqual(["winegrowers", "ww1"]);
  });

  it("a les grandes inventions, montrées à part dans le récit", () => {
    const inventions = HISTORY.filter((f) => f.category === "invention");
    expect(inventions.filter((f) => f.major).map((f) => f.id)).toEqual(expect.arrayContaining(["telephone", "car", "light-bulb", "rural-electricity", "photography", "television"]));
    expect(inventions.map((f) => f.sort)).toEqual(inventions.map((f) => f.sort).sort());
    expect(notableFacts(inventions, 5)).toEqual([]);
    const chosen = notableInventions(inventions, 2);
    expect(chosen).toHaveLength(2);
    expect(chosen[0]!.sort < chosen[1]!.sort).toBe(true);
    expect(notableInventions([get("car"), get("aspirin")], 2).map((f) => f.id)).toEqual(["car"]);
  });
});
