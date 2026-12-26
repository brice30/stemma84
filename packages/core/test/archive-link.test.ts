// Cote et vue lues dans le lien d'un acte en ligne, et vue lue dans un nom de fichier. Adresses fictives.
import { describe, expect, it } from "vitest";
import { linkSuggestion, readArchiveLink, readableCallNumber, readPressLink } from "../src/archive-link.ts";
import { viewFromFileName } from "../src/media-file-clues.ts";

describe("archive links", () => {
  it("reads the call number and view from the image shown or from named parameters", () => {
    expect(readArchiveLink("https://archives.example.org/viewer/medias/collections/E/5E1234/FRAD030_5E1234_0071.jpg")).toEqual({ callNumber: "5 E 1234", view: "71", departmentCode: "30" });
    expect(readArchiveLink("https://archives.example.org/v?s=FRAD030_5E1234_0001.jpg&e=FRAD030_5E1234_0071.jpg")).toMatchObject({ callNumber: "5 E 1234", view: "71" });
    expect(readArchiveLink("https://archives.example.org/v?cote=4%20E%2098&vue=12")).toMatchObject({ callNumber: "4 E 98", view: "12" });
    // Gard : s et e bornent le registre (première et dernière vue), img est la vue de l'acte. Cote fictive.
    expect(
      readArchiveLink("https://v-earchives.gard.fr/viewer?s=FRAD030_135_05MI999999_0214.jpg&e=FRAD030_135_05MI999999_0314.jpg&img=FRAD030_135_05MI999999_0275.jpg"),
    ).toMatchObject({ view: "275", departmentCode: "30" });
    // C'est cette vue que find_leads propose (corrections.linkClues, fromLink.view), pas celle de « e ».
    expect(
      linkSuggestion({ url: "https://v-earchives.gard.fr/viewer?s=FRAD030_135_05MI999999_0214.jpg&e=FRAD030_135_05MI999999_0314.jpg&img=FRAD030_135_05MI999999_0275.jpg", callNumber: null, view: "314" })?.view,
    ).toBe("275");
    expect(readArchiveLink("https://archives.example.org/v?cote=2E1-9#vue/3")).toMatchObject({ callNumber: "2 E 1-9", view: "3" });
    expect(readArchiveLink("https://archives.example.org/v/FRAD084_3E_12_0045.jpg")).toEqual({ callNumber: "3 E 12", view: "45", departmentCode: "84" });
  });

  it("says nothing for a link without them", () => {
    expect(readArchiveLink("https://archives.example.org/ark:/12345/abcd")).toBeNull();
    expect(readArchiveLink("https://example.org/photos/IMG_2041.jpg")).toBeNull();
    expect(readArchiveLink("pas un lien")).toBeNull();
    expect(readArchiveLink(null)).toBeNull();
  });

  it("suggests only what is missing or different", () => {
    const url = "https://archives.example.org/v/FRAD030_5E1234_0071.jpg";
    expect(linkSuggestion({ url, callNumber: "", view: "" })).toEqual({ callNumber: "5 E 1234", view: "71", departmentCode: "30" });
    expect(linkSuggestion({ url, callNumber: "5E 1234", view: "0071" })).toBeNull();
    expect(linkSuggestion({ url, callNumber: "5 E 1234", view: "70-72" })).toBeNull();
    expect(linkSuggestion({ url, callNumber: "5 E 1235", view: "71" })).toEqual({ callNumber: "5 E 1234", departmentCode: "30" });
    expect(readableCallNumber("5e1234")).toBe("5 E 1234");
  });
});

describe("view in a file name", () => {
  it("is read when it can be trusted", () => {
    expect(viewFromFileName("AD30_5E1234_0071.jpg")).toBe("71");
    expect(viewFromFileName("FRAD030_5E1234_1203.jpg")).toBe("1203");
    expect(viewFromFileName("deces/5E1234_0072_deces_EXEMPLE_Paul.jpg")).toBe("72");
    expect(viewFromFileName("IMG_2041.jpg")).toBeNull();
    expect(viewFromFileName("IMG_0042.png")).toBeNull();
    expect(viewFromFileName("scan_0012.jpg")).toBeNull();
    expect(viewFromFileName("acte_recto.jpg")).toBeNull();
    expect(viewFromFileName(null)).toBeNull();
  });
  it("is not confused with the call number", () => {
    const names: [string, string | null][] = [
      ["Décés - 3E 1234 - Lot 1 - Média 282 - EXEMPLE Marie.jpg", "282"],
      ["Naissance - 3E 1234 - Lot 1 - Me\u0301dia 7 - EXEMPLE Paul.jpg", "7"],
      ["ad39-3E 1234 - Lot 1 - Média 105_mariage_DUPONT_MARTIN.jpg", "105"],
      ["5E1234 vues 12-13 mariage DUPONT.jpg", "12-13"],
      ["Naissance - 3E 1234 - Lot 1 - EXEMPLE Paul.jpg", null],
      ["3E 1234.jpg", null],
      ["AD13_201E_1234_0018_naissance EXEMPLE Paul.jpg", "18"],
      ["FRAD005_5MI_00123_1133_naissance EXEMPLE.JPG", "1133"],
      ["ad06_02E_0123_00271_deces EXEMPLE Paul.jpg", "271"],
      ["FRAD012_EC_000123_4E012345_017_mariage DUPONT.jpg", "17"],
      ["FRAD012_EC_000123_4E012345.jpg", null],
      ["FRAD030_135_5E12340000.jpg", null],
      ["FRAD030_135_05MI123456_0137_naissance EXEMPLE.jpg", "137"],
      ["FRAD007_156_07_BM_0123_bapteme EXEMPLE.JPG", "123"],
      ["ad071-5mi1234-01118-c_naissance EXEMPLE Paul.jpg", "1118"],
      ["ad071-5e-123-02-0014_naissance_EXEMPLE_Paul 2.jpg", "14"],
      ["AD30_5E1234_0071_2.jpg", "71"],
      ["AD30_5E1234_0071_1851.jpg", "71"],
      ["Capture d'écran 2026-03-29 223613.png", null],
    ];
    for (const [name, view] of names) expect([name, viewFromFileName(name)]).toEqual([name, view]);
  });
});

describe("liens d'articles de presse", () => {
  it("lit la page et la date dans un lien Gallica", () => {
    expect(readPressLink("https://gallica.bnf.fr/ark:/12148/bpt6k0000000x/f3.item")).toEqual({ site: "gallica", newspaper: null, date: null, page: "3" });
    expect(readPressLink("https://gallica.bnf.fr/ark:/12148/bpt6k0000000x/f12.image.r=exemple")?.page).toBe("12");
    expect(readPressLink("https://gallica.bnf.fr/ark:/12148/cb00000000a/date19340714")).toEqual({ site: "gallica", newspaper: null, date: "1934-07-14", page: null });
  });

  it("lit le journal et la date dans un lien RetroNews", () => {
    expect(readPressLink("https://www.retronews.fr/journal/le-petit-exemple/14-juillet-1934/123/4567/2")).toEqual({
      site: "retronews",
      newspaper: "Le Petit Exemple",
      date: "1934-07-14",
      page: null,
    });
    expect(readPressLink("https://www.retronews.fr/journal/l-echo-de-l-exemple/1-fevrier-1901/1/2/3")?.date).toBe("1901-02-01");
  });

  it("ne propose rien d'un lien sans indice", () => {
    expect(readPressLink("https://gallica.bnf.fr/accueil/fr/content/accueil-fr")).toBeNull();
    expect(readPressLink("pas une adresse")).toBeNull();
    expect(readPressLink("https://presse.exemple.fr/numero?page=4")?.page).toBe("4");
  });
});
