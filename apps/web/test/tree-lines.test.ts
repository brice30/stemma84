// Traits de l'arbre : départ commun des jumeaux, union de chaque trait.
import { describe, expect, it } from "vitest";
import { childDrops } from "../src/tree/lines.ts";
import { layoutFull } from "../src/tree/fullTree.ts";

describe("traits vers les enfants", () => {
  it("fait partir les jumeaux du même point, les autres du leur", () => {
    const twins = new Map([["a", "0"], ["b", "0"]]);
    const { starts, paths } = childDrops([{ id: "a", x: 0 }, { id: "b", x: 100 }, { id: "c", x: 200 }], 10, () => 30, twins);
    expect(starts).toEqual([50, 200]);
    expect(paths).toEqual(["M50 10V20", "M0 20H100", "M0 20V30", "M100 20V30", "M200 10V30"]);
  });

  it("reste comme avant sans naissance multiple", () => {
    expect(childDrops([{ id: "a", x: 0 }, { id: "b", x: 100 }], 10, () => 30, new Map())).toEqual({ starts: [0, 100], paths: ["M0 10V30", "M100 10V30"] });
  });

  it("distingue, dans l'affichage complet, le trait du couple de ceux des enfants", () => {
    const person = (id: string, sex = "M") => ({ id, given: id, surname: "Fictif", sex, birthYear: null, deathYear: null, birthPlace: null, deathPlace: null, ageAtDeath: null, ageApprox: false });
    const data = {
      refId: "a",
      people: Object.fromEntries([person("p"), person("m", "F"), person("a"), person("b")].map((x) => [x.id, x])),
      families: [{ id: "f", partners: ["p", "m"], children: ["a", "b"], marriageYear: null, marriagePlace: null }],
    } as unknown as Parameters<typeof layoutFull>[0];
    const plain = layoutFull(data);
    const twins = layoutFull(data, new Map([["a", "0"], ["b", "0"]]));
    expect(plain.lines.filter((l) => l.couple)).toHaveLength(1);
    expect(twins.lines.filter((l) => l.couple)).toHaveLength(1);
    // Un départ commun et une petite barre en plus.
    expect(twins.lines.length).toBeGreaterThan(plain.lines.length);
  });
});
