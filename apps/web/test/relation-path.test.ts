// Chemin entre deux personnes dans l'affichage complet : le trait suit le lien, sans allumer la fratrie. Données fictives.
import { describe, expect, it } from "vitest";
import { FULL_H, FULL_W, layoutFull, type FullData, type FullFamily } from "../src/tree/fullTree.ts";
import type { Kinship } from "../src/tree/kinship.ts";
import { pick } from "../src/tree/RelateBar.tsx";
import { relationPath, trace } from "../src/tree/relationPath.ts";

const person = (id: string) => ({ id, surname: "Exemple", given: id, sex: "M", birthYear: null, deathYear: null, ageAtDeath: null, ageApprox: false, birthPlace: null, deathPlace: null });
const family = (id: string, partners: string[], children: string[]): FullFamily => ({ id, partners, children, marriageYear: null, marriagePlace: null });
const tree = (families: FullFamily[]): FullData => {
  const ids = [...new Set(families.flatMap((f) => [...f.partners, ...f.children]))];
  return { refId: ids[0]!, people: Object.fromEntries(ids.map((id) => [id, person(id)])), families };
};
const kin = (part: Partial<Kinship>): Kinship => ({ kind: "blood", up: 0, down: 0, half: false, ancestors: [], pathA: [], pathB: [], chain: [], people: {}, ...part });
/** Points du tracé, un tableau par morceau. */
const pieces = (d: string) => d.split("M").slice(1).map((p) => p.split("L").map((xy) => xy.split(" ").map(Number) as [number, number]));

const uncle = tree([
  family("f1", ["gp", "gm"], ["ainee", "pere", "milieu", "oncle", "cadet"]),
  family("f2", ["pere", "mere"], ["frere", "moi", "soeur"]),
]);

/** Cases touchées par le tracé (bords compris). */
function touched(data: FullData, k: Kinship) {
  const layout = layoutFull(data);
  const path = relationPath(data, layout, k)!;
  const points = pieces(path.d).flat();
  return { path, ids: layout.boxes.filter((b) => points.some(([x, y]) => x >= b.x && x <= b.x + FULL_W && y >= b.y && y <= b.y + FULL_H)).map((b) => b.id).sort() };
}

describe("chemin dans l'affichage complet", () => {
  it("oncle et neveu : le trait ne touche ni les frères ni les sœurs", () => {
    const { path, ids } = touched(uncle, kin({ up: 1, down: 2, ancestors: ["gp", "gm"], pathA: ["oncle"], pathB: ["pere", "moi"] }));
    expect([...path.people].sort()).toEqual(["gm", "gp", "moi", "oncle", "pere"]);
    expect(ids).toEqual(["gm", "gp", "moi", "oncle", "pere"]);
    expect([...path.families].sort()).toEqual(["f1", "f2"]);
  });

  it("la barre de la fratrie n'est suivie que jusqu'à l'enfant", () => {
    const layout = layoutFull(uncle);
    const box = (id: string) => layout.boxes.find((b) => b.id === id)!;
    const first = [...["ainee", "pere", "milieu", "oncle", "cadet"]].sort((a, b) => box(a).x - box(b).x)[0]!;
    const { path } = touched(uncle, kin({ up: 0, down: 1, ancestors: ["gp"], pathB: [first] }));
    const xs = pieces(path.d).flat().map(([x]) => x);
    const last = Math.max(...["ainee", "pere", "milieu", "oncle", "cadet"].map((id) => box(id).x));
    expect(Math.max(...xs)).toBeLessThan(last);
  });

  it("couple marié et lien par alliance", () => {
    expect(touched(uncle, kin({ kind: "spouse", chain: [{ id: "pere", link: null }, { id: "mere", link: "spouse" }] })).ids).toEqual(["mere", "pere"]);
    const chain = [{ id: "mere", link: null }, { id: "pere", link: "spouse" }, { id: "gp", link: "parent" }, { id: "oncle", link: "child" }] as const;
    expect(touched(uncle, kin({ kind: "alliance", chain: [...chain] })).ids).toEqual(expect.arrayContaining(["gp", "mere", "oncle", "pere"]));
  });

  it("jumeaux : seul celui du chemin ressort", () => {
    const layout = layoutFull(uncle, new Map([["moi", "t"], ["soeur", "t"]]));
    const path = relationPath(uncle, layout, kin({ up: 0, down: 1, ancestors: ["pere"], pathB: ["moi"] }))!;
    const twin = layout.boxes.find((b) => b.id === "soeur")!;
    expect(path.d).not.toBe("");
    expect(pieces(path.d).flat().some(([x, y]) => x >= twin.x && x <= twin.x + FULL_W && y >= twin.y)).toBe(false);
  });

  it("sans lien, ou avec une personne absente du dessin : pas de chemin", () => {
    expect(relationPath(uncle, layoutFull(uncle), kin({ kind: "none" }))).toBeNull();
    expect(relationPath(uncle, layoutFull(uncle), kin({ up: 0, down: 1, ancestors: ["gp"], pathB: ["inconnu"] }))).toBeNull();
  });

  it("dans de grandes familles mêlées, chaque lien a son tracé", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let round = 0; round < 12; round++) {
      const families: FullFamily[] = [];
      let row = Array.from({ length: 10 }, (_, i) => `r0-${i}`);
      let n = 0;
      for (let g = 1; g < 5; g++) {
        const born: string[] = [];
        for (let i = 0; i < row.length; i += 2) {
          // Remariages (un conjoint pris plus loin), parent seul, unions sans enfant.
          const partners = random(6) === 0 ? [row[i]!] : [row[i]!, row[(i + 1 + (random(4) === 0 ? 2 : 0)) % row.length]!];
          if (partners[0] === partners[1]) partners.pop();
          const children = Array.from({ length: random(5) }, () => `r${g}-${n++}`);
          families.push(family(`f${g}-${i}`, partners, children));
          born.push(...children);
        }
        row = born.length > 3 ? born : [...born, `x${g}-1`, `x${g}-2`, `x${g}-3`];
      }
      const layout = layoutFull(tree(families));
      const box = (id: string) => layout.boxes.find((b) => b.id === id)!;
      for (const f of families) {
        const lines = layout.lines.filter((l) => l.family === f.id);
        for (const p of f.partners) for (const other of [...f.children, ...f.partners.filter((x) => x !== p)]) expect(trace(lines, box(p), box(other)), `${round} ${f.id} ${p} ${other}`).not.toBeNull();
      }
    }
  });
});

describe("choix des deux personnes", () => {
  it("la 1, puis la 2 ; jamais deux fois la même", () => {
    const one = pick({ a: null, b: null, next: "a" }, "x");
    expect(one).toMatchObject({ a: "x", b: null, next: "b" });
    expect(pick(one, "x")).toMatchObject({ a: "x", b: null, next: "b", twice: true });
    expect(pick(one, "y")).toMatchObject({ a: "x", b: "y", next: null, twice: false });
  });
  it("changer la 1 garde la 2", () => {
    expect(pick({ a: "x", b: "y", next: "a" }, "z")).toMatchObject({ a: "z", b: "y", next: null });
  });
});
