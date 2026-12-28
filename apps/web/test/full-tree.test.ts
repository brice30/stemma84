// Affichage complet : chacun une seule fois, aucun chevauchement, enfants sous leurs parents. Données fictives.
import { describe, expect, it } from "vitest";
import { FULL_H, FULL_W, LABEL_H, LABEL_W, layoutFull, type FullData, type FullFamily } from "../src/tree/fullTree.ts";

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

  it("ne superpose jamais les traits de deux unions, et leur donne des couleurs différentes", () => {
    const { layout } = check(
      tree(["p", "a", "b", "c", "d", "ea", "eb", "ec", "ed", "x"], [
        family("f1", ["p", "a"], ["ea"]),
        family("f2", ["p", "b"], ["eb", "x"]),
        family("f3", ["p", "c"], ["ec"]),
        family("f4", ["p", "d"], ["ed"]),
        // Le même enfant dans deux unions (naissance et adoption), et un remariage des mêmes personnes.
        family("f5", ["p", "a"], ["x"]),
      ]),
    );
    const parts = layout.lines.flatMap((l) => {
      const points = [...l.d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
      return points.slice(1).map((q, i) => ({ family: l.family, p: points[i]!, q }));
    });
    const overlap = (a1: number, a2: number, b1: number, b2: number) => Math.min(Math.max(a1, a2), Math.max(b1, b2)) - Math.max(Math.min(a1, a2), Math.min(b1, b2)) > 0;
    for (const s of parts)
      for (const o of parts) {
        if (s.family >= o.family) continue;
        if (s.p[0] === s.q[0] && o.p[0] === o.q[0] && s.p[0] === o.p[0]) expect(overlap(s.p[1], s.q[1], o.p[1], o.q[1]), `${s.family} et ${o.family}`).toBe(false);
        if (s.p[1] === s.q[1] && o.p[1] === o.q[1] && s.p[1] === o.p[1]) expect(overlap(s.p[0], s.q[0], o.p[0], o.q[0]), `${s.family} et ${o.family}`).toBe(false);
      }
    expect(new Set(layout.lines.map((l) => `${l.family} ${l.colour}`)).size).toBe(5);
    expect(new Set(layout.lines.map((l) => l.colour)).size).toBe(5);
  });

  it("ne recouvre jamais l'étiquette d'une union, ni par une autre ni par une case", () => {
    const { layout } = check(
      tree(["p", "a", "b", "c", "d", "ea", "eb", "ec"], [
        family("f1", ["p", "a"], ["ea"]),
        family("f2", ["p", "b"], ["eb"]),
        family("f3", ["p", "c"], ["ec"]),
        family("f4", ["p", "d"], []),
        family("f5", ["p", "a"], []),
        family("f6", ["b", "c"], []),
      ]),
    );
    expect(layout.labels).toHaveLength(6);
    const zones = layout.labels.map((l) => ({ x: l.x - LABEL_W / 2, y: l.y, w: LABEL_W, h: LABEL_H }));
    const cards = layout.boxes.map((b) => ({ x: b.x, y: b.y, w: FULL_W, h: FULL_H }));
    zones.forEach((z, i) => {
      for (const o of [...zones.slice(i + 1), ...cards]) expect(z.x < o.x + o.w && o.x < z.x + z.w && z.y < o.y + o.h && o.y < z.y + z.h, JSON.stringify([z, o])).toBe(false);
    });
  });

  it("range les fratries dans l'ordre de leurs parents, sans croisement inutile", () => {
    // Deux couples dont les enfants sont donnés entremêlés.
    const { at } = check(tree(["p", "m", "q", "n", "r", "a1", "b1", "a2", "b2"], [family("f0", ["r"], ["p", "q"]), family("f1", ["p", "m"], ["a1", "a2"]), family("f2", ["q", "n"], ["b1", "b2"])]));
    const [a, b] = [["a1", "a2"].map((i) => at(i).x), ["b1", "b2"].map((i) => at(i).x)] as [number[], number[]];
    expect(Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)).toBe(true);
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
