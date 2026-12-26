import { describe, expect, it } from "vitest";
import { importGedcom, splitOccupations } from "../src/index.ts";

describe("métiers écrits à la suite", () => {
  it.each([
    ["Menuisier, Cultivateur, Meunier", ["Menuisier", "Cultivateur", "Meunier"]],
    ["Couturière - Cultivatrice", ["Couturière", "Cultivatrice"]],
    ["Boucher ; militaire\nouvrier", ["Boucher", "militaire", "ouvrier"]],
    ["Boulanger/Pâtissier", ["Boulanger", "Pâtissier"]],
    ["Berger puis meunier", ["Berger", "meunier"]],
    ["Berger, puis meunier,", ["Berger", "meunier"]],
    ["Maçon, tailleur de pierres, maçon", ["Maçon", "tailleur de pierres"]],
  ])("sépare « %s »", (text, expected) => expect(splitOccupations(text)).toEqual(expected));

  it.each(["Sage-femme", "Tailleur d'habits", "Employé des postes et télégraphes", "Domestique, chez un notaire", "Gendarme, retraité", "Ouvrier (tissage, filature)", "S/Lieutenant", "Laboureur"])(
    "laisse entier « %s »",
    (text) => expect(splitOccupations(text)).toEqual([text]),
  );

  it("donne un événement par métier à l'import, avec la date et la source", () => {
    const ged = "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n0 @S1@ SOUR\n1 TITL Registre fictif\n0 @I1@ INDI\n1 NAME Jean /EXEMPLE/\n1 OCCU Menuisier, Cultivateur\n2 DATE 1850\n2 SOUR @S1@\n2 NOTE Remarque\n0 TRLR\n";
    const { rows } = importGedcom(ged, { now: "2026-01-01T00:00:00.000Z" });
    const jobs = rows.events.filter((e) => e.type === "OCCU");
    expect(jobs.map((e) => [e.label, e.date_gedcom, e.notes])).toEqual([
      ["Menuisier", "1850", "Remarque"],
      ["Cultivateur", "1850", null],
    ]);
    expect(rows.citations.map((c) => c.event_id)).toEqual(jobs.map((e) => e.id));
    expect(rows.sources).toHaveLength(1);
  });

  it("ne trouve rien dans un texte vide", () => {
    expect(splitOccupations("  ")).toEqual([]);
    expect(splitOccupations(null)).toEqual([]);
  });
});
