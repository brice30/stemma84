// Petit arbre de la fiche. Données fictives.
import { describe, expect, it } from "vitest";
import { miniFamily, type MiniSource } from "../src/people/familyMini.ts";

const person = (id: string) => ({ id, given: id, surname: "Exemple", sex: "M", years: "" });
const base: MiniSource = { id: "moi", sex: "F", years: "1850 –", names: [{ given: "Moi", surname: "Exemple" }], parents: [], unions: [] };

describe("miniFamily", () => {
  it("ne montre rien sans proche", () => {
    expect(miniFamily(base)).toBeNull();
    expect(miniFamily({ ...base, parents: [{ familyId: "f", father: null, mother: null, siblings: [], rank: 0 }] })).toBeNull();
  });
  it("met la personne à sa place dans la fratrie", () => {
    const parents = [{ familyId: "f", father: person("père"), mother: null, siblings: [person("a"), person("b")], rank: 1 }];
    expect(miniFamily({ ...base, parents })!.parents[0]!.children.map((p) => p.id)).toEqual(["a", "moi", "b"]);
  });
  it("garde les enfants d'un conjoint inconnu", () => {
    const family = miniFamily({ ...base, unions: [{ familyId: "u", partner: null, children: [person("c")] }] })!;
    expect(family.parents).toEqual([]);
    expect(family.unions[0]!.children[0]!.id).toBe("c");
  });
});
