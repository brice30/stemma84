// Âge à l'acte : saisie, lecture, calcul. Données fictives.
import { describe, expect, it } from "vitest";
import { ageAt, ageDisagrees, ageText, computedAgeText, gedcomAge, parseAgeInput } from "../src/ages.ts";
import { exportGedcom } from "../src/gedcom/export.ts";
import { importGedcom } from "../src/gedcom/import.ts";

describe("age typed in a record", () => {
  it("understands the ways an age is written", () => {
    const cases: [string, string][] = [
      ["35", "35y"],
      ["35 ans", "35y"],
      ["âgé de 35 ans", "35y"],
      ["âgée d'environ 40 ans", "~40y"],
      ["35 ans et 3 mois", "35y 3m"],
      ["3 mois", "3m"],
      ["8 jours", "8d"],
      ["2 semaines", "14d"],
      ["un an et demi", "1y 6m"],
      ["moins d'un an", "<1y"],
      ["plus de 60 ans", ">60y"],
      ["trente et un ans", "31y"],
      ["soixante-quinze ans", "75y"],
      ["35y 3m", "35y 3m"],
      ["mort-né", "STILLBORN"],
      ["", ""],
    ];
    for (const [typed, stored] of cases) expect(parseAgeInput(typed), typed).toBe(stored);
  });

  it("keeps what it does not understand as written", () => {
    expect(parseAgeInput("majeur")).toBe("majeur");
    expect(ageText("majeur")).toBe("majeur");
  });

  it("writes the age back in French and in English", () => {
    expect(ageText("35y 3m")).toBe("35 ans et 3 mois");
    expect(ageText("1y")).toBe("1 an");
    expect(ageText("<1y")).toBe("moins d'un an");
    expect(ageText("~40y")).toBe("environ 40 ans");
    expect(ageText("35 ans")).toBe("35 ans");
    expect(ageText("35y 3m", "en")).toBe("35 years and 3 months");
    expect(ageText("STILLBORN")).toBe("mort-né");
  });

  it("drops « environ » for GEDCOM, which has no such word", () => {
    expect(gedcomAge("~40y")).toBe("40y");
    expect(gedcomAge("35y")).toBe("35y");
    expect(gedcomAge("")).toBeNull();
  });
});

describe("age computed from the dates", () => {
  it("gives the exact age when both dates are known to the day", () => {
    expect(ageAt("3 MAY 1850", "2 MAY 1884")?.value).toBe("33y");
    expect(ageAt("3 MAY 1850", "3 MAY 1884")?.value).toBe("34y");
    expect(ageAt("3 MAY 1850", "10 AUG 1851")?.value).toBe("1y 3m");
    expect(ageAt("3 MAY 1850", "15 MAY 1850")?.value).toBe("12d");
  });

  it("gives the possible years otherwise", () => {
    expect(computedAgeText(ageAt("3 MAY 1850", "1880"))).toBe("29 ou 30 ans");
    expect(computedAgeText(ageAt("ABT 1850", "12 JAN 1890"))).toBe("environ 40 ans");
    expect(computedAgeText(ageAt("1850", "1890"), "en")).toBe("39 or 40 years");
  });

  it("gives nothing when a date is missing or the record comes first", () => {
    expect(ageAt(null, "1890")).toBeNull();
    expect(ageAt("1850", null)).toBeNull();
    expect(ageAt("1850", "1800")).toBeNull();
    expect(ageAt("BEF 1850", "1890")).toBeNull();
  });

  it("flags a stated age far from the computed one, with the tolerance of old records", () => {
    const computed = ageAt("3 MAY 1850", "3 MAY 1890");
    expect(ageDisagrees("41 ans", computed)).toBe(false);
    expect(ageDisagrees("38 ans", computed)).toBe(false);
    expect(ageDisagrees("50 ans", computed)).toBe(true);
    expect(ageDisagrees("environ 50 ans", computed)).toBeNull();
    expect(ageDisagrees("majeur", computed)).toBeNull();
  });
});

describe("age in GEDCOM", () => {
  const file = [
    "0 HEAD", "1 GEDC", "2 VERS 5.5.1", "1 CHAR UTF-8",
    "0 @I1@ INDI", "1 NAME Paul /ESSAI/", "1 SEX M", "1 DEAT", "2 DATE 3 MAY 1890", "2 AGE 40y", "2 CAUS fièvre",
    "0 @I2@ INDI", "1 NAME Anne /EXEMPLE/", "1 SEX F",
    "0 @F1@ FAM", "1 HUSB @I1@", "1 WIFE @I2@", "1 MARR", "2 DATE 1875", "2 HUSB", "3 AGE 25y", "2 WIFE", "3 AGE 22y",
    "0 TRLR", "",
  ].join("\n");

  it("reads the ages into their own fields and writes them back", () => {
    const { rows } = importGedcom(file, { now: "2026-12-22T10:00:00.000Z" });
    const death = rows.events.find((e) => e.type === "DEAT")!;
    expect(death).toMatchObject({ age: "40y", details: "Cause : fièvre" });
    expect(rows.events.find((e) => e.type === "MARR")).toMatchObject({ husband_age: "25y", wife_age: "22y", details: null });
    const out = exportGedcom(rows, { version: "0.0.0", now: new Date("2026-12-22T10:00:00Z") }).text;
    expect(out).toMatch(/1 DEAT\r?\n2 DATE 3 MAY 1890\r?\n2 CAUS fièvre\r?\n2 AGE 40y/);
    expect(out).toMatch(/2 HUSB\r?\n3 AGE 25y\r?\n2 WIFE\r?\n3 AGE 22y/);
  });
});

describe("cause in GEDCOM", () => {
  it("does not take « CAUS Y » (the event took place) for a cause", () => {
    const file = ["0 HEAD", "1 CHAR UTF-8", "0 @I1@ INDI", "1 NAME Paul /ESSAI/", "1 BIRT", "2 DATE 1850", "2 CAUS Y", "1 DEAT Y", "2 CAUS y", "0 TRLR", ""].join("\n");
    const { rows } = importGedcom(file, { now: "2026-12-30T10:00:00.000Z" });
    expect(rows.events.map((e) => e.details)).toEqual([null, null]);
  });
});

describe("birth estimated from a stated age", () => {
  it("counts completed years back from the record", async () => {
    const { birthFromAge } = await import("../src/ages.ts");
    expect(birthFromAge("52 ans", "3 MAY 1890")).toBe("CAL 1837");
    expect(birthFromAge("environ 52 ans", "3 MAY 1890")).toBe("ABT 1837");
    expect(birthFromAge("3 mois", "12 MAY 1890")).toBe("CAL 12 FEB 1890");
    expect(birthFromAge("12 jours", "12 MAY 1890")).toBe("CAL 30 APR 1890");
    expect(birthFromAge("moins d'un an", "1890")).toBeNull();
    expect(birthFromAge("majeur", "1890")).toBeNull();
    expect(birthFromAge("52 ans", "BEF 1890")).toBeNull();
    expect(birthFromAge("52 ans", null)).toBeNull();
  });
});
