// All names below are fictitious or generic.
import { describe, expect, it } from "vitest";
import {
  formatGivenNames,
  formatPlaceName,
  formatSurname,
  guessSex,
  parseGivenNames,
  placeFullLabel,
  placeShortLabel,
  suggest,
} from "../src/entry-format.ts";

describe("names", () => {
  it("shows surnames in capitals", () => {
    expect(formatSurname("  le  fèvre ")).toBe("LE FÈVRE");
    expect(formatSurname("de La Exemple", true)).toBe("de La Exemple");
  });

  it("capitalises given names and hyphenated parts", () => {
    expect(formatGivenNames("jean-pierre MARIE")).toBe("Jean-Pierre Marie");
    expect(formatGivenNames("jean, marie")).toBe("Jean Marie");
  });

  it("keeps the usual given name between quotes", () => {
    expect(parseGivenNames('jean "pierre" marie')).toEqual({
      names: ["Jean", "Pierre", "Marie"],
      usualIndex: 1,
    });
    expect(formatGivenNames("Jean «Pierre»")).toBe('Jean "Pierre"');
  });

  it("suggests the sex from the first given name", () => {
    const dict: Record<string, "M" | "F" | "U"> = { jean: "M", marie: "F", dominique: "U" };
    expect(guessSex("Jean Marie", (n) => dict[n])).toBe("M");
    expect(guessSex("Marie", (n) => dict[n])).toBe("F");
    expect(guessSex("Inconnu", (n) => dict[n])).toBe("U");
  });
});

describe("places", () => {
  it("formats place names with lowercase linking words", () => {
    expect(formatPlaceName("la cluse")).toBe("La Cluse");
    expect(formatPlaceName("SAINT-MARTIN-DE-PROVENÇALS")).toBe("Saint-Martin-de-Provençals");
    expect(formatPlaceName("villeneuve lès exemple")).toBe("Villeneuve lès Exemple");
    expect(formatPlaceName("l'isle sur la sorgue")).toBe("L'Isle sur la Sorgue");
    expect(formatPlaceName("aigues d'exemple")).toBe("Aigues d'Exemple");
  });

  it("builds full and short labels", () => {
    const p = {
      name: "Villeneuve-Exemple",
      postalCode: "30999",
      departmentCode: "30",
      departmentName: "Gard",
      regionName: "Occitanie",
      country: "France",
    };
    expect(placeFullLabel(p)).toBe("Villeneuve-Exemple (30999) - Gard - Occitanie - FRANCE");
    expect(placeShortLabel(p)).toBe("Villeneuve-Exemple (30)");
    expect(placeShortLabel({ name: "Exemplona", country: "Espagne" })).toBe("Exemplona (Espagne)");
  });
});

describe("suggestions", () => {
  const tree = [{ value: "La Cluse" }];
  const catalogue = [
    { value: "Les Cluses" },
    { value: "La Cluse" },
    { value: "Cluses" },
    { value: "Pont-de-Cluse" },
  ];

  it("lists the tree first, then the catalogue without duplicates", () => {
    const s = suggest("cluse", tree, catalogue);
    expect(s.fromTree.map((e) => e.value)).toEqual(["La Cluse"]);
    expect(s.fromCatalogue.map((e) => e.value)).toEqual(["Cluses", "Les Cluses", "Pont-de-Cluse"]);
  });

  it("ignores accents and case", () => {
    expect(suggest("ÉCOLE", [], [{ value: "Ecole" }]).fromCatalogue).toHaveLength(1);
  });
});

describe("case exceptions (as in the Heredis preferences)", () => {
  it("keeps surname particles as listed", () => {
    expect(formatSurname("van den berg")).toBe("van DEN BERG");
    expect(formatSurname("d'exemple")).toBe("d'EXEMPLE");
    expect(formatSurname("DE LA EXEMPLE")).toBe("de LA EXEMPLE");
    expect(formatSurname("de la exemple", false, [])).toBe("DE LA EXEMPLE"); // exceptions off
  });

  it("keeps small words and regnal numbers in given names", () => {
    expect(formatGivenNames("louis xiv")).toBe("Louis XIV");
    expect(formatGivenNames("jean DIT pierre")).toBe("Jean dit Pierre");
  });

  it("writes ordinals and linking words of places as listed", () => {
    expect(formatPlaceName("paris 10ÈME")).toBe("Paris 10ème");
    expect(formatPlaceName("villeneuve LÈS exemple")).toBe("Villeneuve lès Exemple");
    expect(formatPlaceName("la cluse")).toBe("La Cluse"); // first word stays capitalised
  });
});
