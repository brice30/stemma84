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
  it("à défaut, les images du même microfilm, dont la vue est comptée dans la bobine entière", () => {
    const reel = ["6MI007_0210_D.JPG", "6MI007_0359_D.JPG", "6MI018_0210_D.JPG", "AD071_39_1836_0149.JPG"];
    const url = "https://archives.example.org/ark:12345/s001/002.fiche=x";
    expect(paths({ url, callNumber: "6 MI 7", view: "9", date: "1836" }, reel)).toEqual(["microfilm 6MI007_0210_D.JPG", "microfilm 6MI007_0359_D.JPG"]);
    // La bonne vue l'emporte ; une cote qui n'est pas un microfilm, ou un lien qui nomme l'image, ne propose pas les autres pages.
    expect(paths({ callNumber: "6 MI 7", view: "359" }, reel)).toEqual(["callNumber 6MI007_0359_D.JPG"]);
    expect(paths({ callNumber: "6 M 999", view: "9", date: "1886" })).toEqual([]);
    expect(paths({ url: "https://archives.example.org/v/FRAD071_6MI007_0009.jpg", callNumber: "6 MI 7", view: "9" }, reel)).toEqual([]);
  });
  it("à défaut, les images de la cote générale quand l'acte dit une pièce", () => {
    const files = ["FRAD005_6M_00999_0032.JPG", "FRAD005_6M_00999_0053.JPG", "FRAD005_6M_00998_0053.JPG", "FRAD005_6M_00999_02_0053.JPG", "FRAD030_135_1836_6M999_0053.jpg", "FRAD005_6M_00999.JPG"];
    const clues = { callNumber: "6 M 999/5", view: "4", date: "1836", department: "05", census: true };
    expect(paths(clues, files)).toEqual(["register FRAD005_6M_00999_0032.JPG", "register FRAD005_6M_00999_0053.JPG"]);
    // Le nom qui dit la pièce est plus sûr ; une cote sans pièce ne propose pas les autres pages.
    expect(paths({ ...clues, callNumber: "6 M 999/2", view: "53" }, files)).toEqual(["callNumber FRAD005_6M_00999_02_0053.JPG"]);
    expect(paths({ ...clues, callNumber: "6 M 999" }, files)).toEqual([]);
  });
  it("jamais la même cote d'un autre département", () => {
    const clues = { callNumber: "6 M 999", view: "15", date: "1886" };
    expect(paths({ ...clues, department: "05" })).toEqual([]);
    expect(paths({ ...clues, department: "30" })).toEqual(["callNumber FRAD030_135_1886_6M999_0015.jpg"]);
  });
  it("à défaut, un recensement sans cote dans le nom, du même département et de la même année", () => {
    const files = ["AD071_39_1921_0149.JPG", "AD071_39_1926_0142.JPG", "AD071_5MI5272_01921_C.JPG", "AD030_39_1921_0149.JPG", "FRAD071_1921_6M999_0149.jpg"];
    expect(paths({ view: "14", date: "1921", department: "71", census: true }, files)).toEqual(["year AD071_39_1921_0149.JPG"]);
    expect(paths({ view: "14", date: "1921", department: "71" }, files)).toEqual([]);
    expect(paths({ view: "14", date: "1921", census: true }, files)).toEqual([]);
  });
  it("ou le nom et un prénom des personnes de l'acte", () => {
    expect(paths({ people: "Acte de décès - DUPONT Jean" })).toEqual(["people deces DUPONT Jean Pierre.jpg"]);
    expect(paths({ people: "Marie DUPONT" })).toEqual([]);
    expect(paths({})).toEqual([]);
  });
});
