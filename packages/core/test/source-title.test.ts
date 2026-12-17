// All names below are fictitious.
import { describe, expect, it } from "vitest";
import { sourceLabel, suggestSourceTitle } from "../src/model.ts";
import { documentFromTitle, standardSourceTitle } from "../src/source-title.ts";

describe("source titles", () => {
  it("prefills a title from the document type and the people", () => {
    expect(suggestSourceTitle("Acte de décès", [{ surname: "Dupont", given: "Jean" }])).toBe(
      "Acte de décès - DUPONT Jean",
    );
    expect(
      suggestSourceTitle("Acte de mariage", [
        { surname: "Dupont", given: "Jean" },
        { surname: "Martin", given: "Marie" },
      ]),
    ).toBe("Acte de mariage - DUPONT Jean et MARTIN Marie");
  });

  it("adds the repository and call number to the label", () => {
    expect(sourceLabel("Acte de décès - DUPONT Jean", "AD30", "5 E 1234")).toBe(
      "Acte de décès - DUPONT Jean - AD30, 5 E 1234",
    );
    expect(sourceLabel("Article", null)).toBe("Article");
  });
});

describe("titre standard d'une source", () => {
  const jean = [{ surname: "Dupont", given: "Jean Pierre" }];
  const couple = [{ surname: "Dupont", given: "Jean" }, { surname: "Martin", given: "Marie" }];

  it("lit le document dans le titre et le remet au format standard", () => {
    expect(documentFromTitle("Baptême - DUPONT Jean")).toBe("Acte de baptême");
    expect(documentFromTitle("Acte de décés - DUPONT Jean")).toBe("Acte de décès");
    expect(documentFromTitle("acte d'inhumation")).toBe("Acte de sépulture");
    expect(documentFromTitle("Enterrement - DUPONT")).toBe("Acte de sépulture");
    expect(documentFromTitle("Carnet de famille")).toBeNull();
  });

  it("nomme le document d'après l'événement quand le titre ne dit rien, puis les personnes", () => {
    expect(standardSourceTitle("x", [{ eventType: "BIRT", people: jean }])).toBe("Acte de naissance - DUPONT Jean Pierre");
    expect(standardSourceTitle("", [{ eventType: "MARR", people: couple }])).toBe("Acte de mariage - DUPONT Jean et MARTIN Marie");
  });

  it("garde le document du titre même quand l'acte est cité pour un autre événement", () => {
    // Un acte de baptême cité pour prouver la naissance reste un acte de baptême.
    expect(standardSourceTitle("Baptême - DUPONT", [{ eventType: "BIRT", people: jean }])).toBe("Acte de baptême - DUPONT Jean Pierre");
    // Un acte de décès cité d'abord pour une naissance : les personnes viennent du décès.
    expect(
      standardSourceTitle("Acte de décés - LEFÈVRE", [
        { eventType: "BIRT", people: [{ surname: "Lefèvre", given: "Paul" }] },
        { eventType: "DEAT", people: [{ surname: "Lefèvre", given: "Anne" }] },
      ]),
    ).toBe("Acte de décès - LEFÈVRE Anne");
  });

  it("ne calcule rien sans document ni personne", () => {
    expect(standardSourceTitle("Notes diverses", [{ eventType: "RESI", people: jean }])).toBeNull();
    expect(standardSourceTitle("Notes", [{ eventType: null, people: jean }])).toBeNull();
    expect(standardSourceTitle("Acte de naissance", [])).toBeNull();
    expect(standardSourceTitle("x", [{ eventType: "BIRT", people: [{ surname: " ", given: "" }] }])).toBeNull();
  });
});
