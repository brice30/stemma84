// Affichage complet : chacun une seule fois, aucun chevauchement, enfants sous leurs parents. Données fictives.
import { describe, expect, it } from "vitest";
import { FULL_H, FULL_W, layoutFull, type FullData, type FullFamily } from "../src/tree/fullTree.ts";

const person = (id: string, sex = "M") => ({ id, surname: "Exemple", given: id, sex, birthYear: null, deathYear: null, ageAtDeath: null, ageApprox: false, birthPlace: null, deathPlace: null });
const family = (id: string, partners: string[], children: string[]): FullFamily => ({ id, partners, children, marriageYear: null, marriagePlace: null });
const tree = (ids: string[], families: FullFamily[], refId = ids[0]!): FullData => ({ refId, people: Object.fromEntries(ids.map((id) => [id, person(id)])), families });

function check(data: FullData) {
  const layout = layoutFull(data);
  const ids = layout.boxes.map((b) => b.id);
  expect([...ids].sort()).toEqual(Object.keys(data.people).sort());
  const byRow = new Map<number, typeof layout.boxes>();
  for (const b of layout.boxes) byRow.set(b.y, [...(byRow.get(b.y) ?? []), b]);
  for (const row of byRow.values()) {
    row.sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) expect(row[i]!.x - row[i - 1]!.x).toBeGreaterThanOrEqual(FULL_W);
  }
  for (const b of layout.boxes) {
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + FULL_W).toBeLessThanOrEqual(layout.width);
    expect(b.y + FULL_H).toBeLessThanOrEqual(layout.height);
  }
  return { layout, at: (id: string) => layout.boxes.find((b) => b.id === id)! };
}

describe("affichage complet", () => {
  it("montre fratrie, conjoints de la fratrie, leurs parents et leurs enfants", () => {
    const { at, layout } = check(
      tree(["moi", "pere", "mere", "soeur", "beau-frere", "neveu", "pere-bf", "seul", "autre-a", "autre-b"], [
        family("f1", ["pere", "mere"], ["moi", "soeur"]),
        family("f2", ["beau-frere", "soeur"], ["neveu"]),
        family("f3", ["pere-bf"], ["beau-frere"]),
        family("f4", ["autre-a", "autre-b"], []),
      ]),
    );
    expect(at("pere").y).toBe(at("mere").y);
    expect(at("moi").y).toBeGreaterThan(at("pere").y);
    expect(at("soeur").y).toBe(at("beau-frere").y);
    expect(at("neveu").y).toBeGreaterThan(at("soeur").y);
    expect(at("pere-bf").y).toBe(at("pere").y);
    expect(layout.branches).toBe(2);
    expect(layout.loners).toBe(1);
    expect(at("autre-a").y).toBeGreaterThanOrEqual(at("moi").y);
  });

  it("place l'enfant sous ses parents quand une union relie deux générations", () => {
    const { at } = check(
      tree(["a", "b", "c", "d", "e"], [family("f1", ["a"], ["b", "c"]), family("f2", ["b"], ["d"]), family("f3", ["c", "d"], ["e"])]),
    );
    expect(at("c").y).toBe(at("d").y);
    expect(at("d").y).toBeGreaterThan(at("b").y);
    expect(at("e").y).toBeGreaterThan(at("d").y);
  });

  it("supporte une boucle dans les données, les fratries sans parents et l'arbre vide", () => {
    check(tree(["a", "b", "c"], [family("f1", ["a"], ["b"]), family("f2", ["b"], ["c"]), family("f3", ["c"], ["a"])]));
    check(tree(["a", "b"], [family("f1", [], ["a", "b"])]));
    check(tree(["a", "b"], [family("f1", ["a", "b"], ["a"])]));
    expect(layoutFull({ refId: null, people: {}, families: [] }).boxes).toEqual([]);
  });

  it("dispose des milliers de personnes en peu de temps", () => {
    const ids: string[] = ["r"];
    const families: FullFamily[] = [];
    let level = ["r"];
    for (let g = 0; g < 7; g++) {
      const next: string[] = [];
      for (const p of level) {
        const wife = `${p}w`;
        const kids = [0, 1, 2].map((k) => `${p}${k}`);
        ids.push(wife, ...kids);
        families.push(family(`f${p}`, [p, wife], kids));
        next.push(...kids);
      }
      level = next;
    }
    const start = Date.now();
    const layout = layoutFull(tree(ids, families));
    expect(layout.boxes.length).toBe(ids.length);
    expect(Date.now() - start).toBeLessThan(5000);
  });
});
