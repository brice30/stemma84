// All names below are fictitious.
import { describe, expect, it } from "vitest";
import { sourceLabel, suggestSourceTitle } from "../src/model.ts";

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
