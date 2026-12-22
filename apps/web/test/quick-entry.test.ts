// Saisie rapide sur la fiche : boutons « + Décès »…, sexe proposé, sources suggérées. Données fictives.
import { describe, expect, it } from "vitest";
import { missingEventTypes, nextEventType, suggestedSex } from "../src/people/editing.tsx";
import { suggestedSources, type SourceSummary } from "../src/sources/forms.tsx";

describe("boutons rapides des événements", () => {
  it("propose ce qui manque, dans l'ordre de la vie", () => {
    expect(missingEventTypes([], false)).toEqual(["BIRT", "BAPM", "DEAT", "BURI"]);
    expect(missingEventTypes(["BIRT", "DEAT"], false)).toEqual(["BAPM", "BURI"]);
    // Un ondoiement (CHR) vaut baptême, une crémation vaut inhumation.
    expect(missingEventTypes(["CHR", "CREM"], false)).toEqual(["BIRT", "DEAT"]);
    expect(missingEventTypes([], true)).toEqual(["MARR"]);
    expect(missingEventTypes(["MARR"], true)).toEqual([]);
  });

  it("« Autre événement » part du premier type non saisi", () => {
    expect(nextEventType([], false)).toBe("BIRT");
    expect(nextEventType(["BIRT", "BAPM"], false)).toBe("RESI");
    expect(nextEventType(["MARR"], true)).toBe("MARB");
  });
});

describe("sexe proposé pour un nouveau proche", () => {
  it("l'inverse pour un conjoint, fixé pour un père ou une mère, inconnu sinon", () => {
    expect(suggestedSex("partner", "M")).toBe("F");
    expect(suggestedSex("partner", "F")).toBe("M");
    expect(suggestedSex("partner", "U")).toBe("U");
    expect(suggestedSex("father")).toBe("M");
    expect(suggestedSex("mother")).toBe("F");
    expect(suggestedSex("child", "M")).toBe("U");
  });
});

describe("sources suggérées avant toute recherche", () => {
  const source = (id: string, title: string, kind: string): SourceSummary => ({
    id, title, kind, callNumber: null, repository: null, repositoryCode: null, citations: 1, images: 0, hasTranscription: false, hasNotes: false, isPrivate: false,
  });
  const list = [
    source("1", "Recensement de 1851 - Valbrune", "census"),
    source("2", "Acte de mariage - DUPONT Jean et MARTIN Anne", "civil"),
    source("3", "Registre paroissial - DUPONT", "parish"),
    source("4", "Acte de naissance - LEFÈVRE Paul", "civil"),
  ];
  it("garde les sources au nom des personnes, le type attendu d'abord", () => {
    expect(suggestedSources(list, ["Dupont"], "parish").map((s) => s.id)).toEqual(["3", "2"]);
    expect(suggestedSources(list, ["lefevre"], "civil").map((s) => s.id)).toEqual(["4"]);
    expect(suggestedSources(list, [""], "civil")).toEqual([]);
  });
});
