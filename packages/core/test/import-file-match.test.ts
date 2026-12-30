// Fichier du dossier d'import proposé pour un acte, d'après son nom. Cotes et personnes fictives.
import { describe, expect, it } from "vitest";
import { suggestImportFiles } from "../src/import-file-match.ts";

const FILES = [
  "FRAD030_135_1881_6M999_0015.jpg",
  "FRAD030_135_1886_6M999_0008.jpg",
  "FRAD030_135_1886_6M999_0015.jpg",
  "FRAD030_135_1886_6M9990_0015.jpg",
  "6MI007_0362_D.JPG",
  "deces DUPONT Jean Pierre.jpg",
  "IMG_0015.jpg",
];
const url = "https://archives.example.org/v?s=FRAD030_135_1886_6M999_0001.jpg&e=FRAD030_135_1886_6M999_0040.jpg&img=FRAD030_135_1886_6M999_0015.jpg";
const paths = (clues: Parameters<typeof suggestImportFiles>[1], files = FILES) => suggestImportFiles(files, clues).map((s) => `${s.reason} ${s.path}`);

describe("fichier d'import proposé", () => {
  it("reconnaît l'image que montre le lien, même renommée par le navigateur ou complétée à la main", () => {
    expect(paths({ url })).toEqual(["link FRAD030_135_1886_6M999_0015.jpg"]);
    expect(paths({ url }, ["AD30/frad030_135_1886_6m999_0015 (1).JPG", "FRAD030_135_1886_6M999_0015 recensement DUPONT.jpg", "FRAD030_135_1886_6M999_00151.jpg"])).toEqual([
      "link AD30/frad030_135_1886_6m999_0015 (1).JPG",
      "link FRAD030_135_1886_6M999_0015 recensement DUPONT.jpg",
    ]);
  });
  it("sinon, la même cote et la même vue, de la même année", () => {
    expect(paths({ callNumber: "6 M 999", view: "15", date: "1886" })).toEqual(["callNumber FRAD030_135_1886_6M999_0015.jpg"]);
    expect(paths({ callNumber: "6M999", view: "8, 9", date: "mai 1886" })).toEqual(["callNumber FRAD030_135_1886_6M999_0008.jpg"]);
    expect(paths({ callNumber: "6 MI 7", view: "362", date: "1850" })).toEqual(["callNumber 6MI007_0362_D.JPG"]);
    expect(paths({ callNumber: "6 M 999", view: "15", date: "1891" })).toEqual([]);
    // Sans vue, toutes les pages du registre conviendraient : rien n'est proposé.
    expect(paths({ callNumber: "6 M 999", date: "1886" })).toEqual([]);
    // Registre de plusieurs années, et numéro de vue qui ressemble à une année.
    expect(paths({ callNumber: "5 E 12", view: "1851", date: "1785" }, ["AD30_5E12_1778-1790_1851.jpg"])).toEqual(["callNumber AD30_5E12_1778-1790_1851.jpg"]);
  });
  it("ou le nom et un prénom des personnes de l'acte", () => {
    expect(paths({ people: "Acte de décès - DUPONT Jean" })).toEqual(["people deces DUPONT Jean Pierre.jpg"]);
    expect(paths({ people: "Marie DUPONT" })).toEqual([]);
    expect(paths({})).toEqual([]);
  });
});
