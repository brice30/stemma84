// All names below are fictitious.
import { describe, expect, it } from "vitest";
import {
  buildMediaName,
  normaliseCallNumber,
  normaliseDepartmentCode,
  normaliseView,
  toSafeAscii,
  withUniqueSuffix,
} from "../src/media-naming.ts";

const ad = (dep: string) => ({ kind: "AD" as const, departmentCode: dep, name: "Archives" });

describe("buildMediaName", () => {
  it("names a birth record with call number, view, event and person", () => {
    const result = buildMediaName({
      repository: ad("30"),
      callNumber: "5 E 1234",
      view: "71",
      eventType: "BIRT",
      people: [{ surname: "Dupont", given: "Jean Pierre" }],
      extension: "JPG",
    });
    expect(result.relativePath).toBe(
      "naissances/30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg",
    );
  });

  it("uses both surnames for a marriage", () => {
    const result = buildMediaName({
      repository: ad("39"),
      callNumber: "3E 5678",
      view: "12",
      eventType: "MARR",
      people: [{ surname: "Dupont", given: "Jean" }, { surname: "Martin", given: "Marie" }],
      extension: "jpg",
    });
    expect(result.relativePath).toBe("mariages/39/AD39_3E5678_0012_mariage_DUPONT_MARTIN.jpg");
  });

  it("removes accents from file names", () => {
    const result = buildMediaName({
      repository: ad("5"),
      callNumber: "2 E 1/9",
      view: "3",
      eventType: "DEAT",
      people: [{ surname: "Lefèvre", given: "Françoise Hélène" }],
      extension: "jpeg",
    });
    expect(result.relativePath).toBe(
      "deces/05/AD05_2E1-9_0003_deces_LEFEVRE_Francoise-Helene.jpeg",
    );
  });

  it("names press articles after the issue", () => {
    const result = buildMediaName({
      sourceKind: "press",
      documentDate: "1934-07-14",
      publication: "Le Petit Exemple",
      people: [{ surname: "Dupont" }],
      extension: "jpg",
    });
    expect(result.relativePath).toBe("presse/1934-07-14_Le-Petit-Exemple_DUPONT.jpg");
  });

  it("files military records in their own folder", () => {
    const result = buildMediaName({
      repository: ad("13"),
      callNumber: "1 R 456",
      view: "89",
      eventType: "MILI",
      people: [{ surname: "Dupont", given: "Jean" }],
      extension: "jpg",
    });
    expect(result.relativePath).toBe("militaire/13/AD13_1R456_0089_matricule_DUPONT_Jean.jpg");
  });

  it("still produces a name when almost nothing is known", () => {
    expect(buildMediaName({ extension: "pdf" }).relativePath).toBe("autres/sans-departement/sans-nom.pdf");
  });
});

describe("normalisation helpers", () => {
  it("brings department codes to two characters", () => {
    expect(normaliseDepartmentCode("5")).toBe("05");
    expect(normaliseDepartmentCode("084")).toBe("84");
    expect(normaliseDepartmentCode("2a")).toBe("2A");
    expect(normaliseDepartmentCode("971")).toBe("971");
  });

  it("compacts call numbers and pads views", () => {
    expect(normaliseCallNumber("5 Mi 38/108")).toBe("5Mi38-108");
    expect(normaliseView("13-18")).toBe("0013-0018");
    expect(toSafeAscii("Cœur d'Œuvre")).toBe("Coeur-d-OEuvre");
  });

  it("adds a suffix when a name is taken", () => {
    const taken = new Set(["a/b.jpg", "a/b_2.jpg"]);
    expect(withUniqueSuffix("a/b.jpg", (p) => taken.has(p))).toBe("a/b_3.jpg");
  });
});
