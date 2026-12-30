/**
 * Chemin entre deux personnes dans l'affichage complet : les personnes par
 * lesquelles passe leur lien (réponse de /api/tree/kinship) et le tracé exact
 * entre leurs cases.
 *
 * Les traits d'une union forment un petit réseau (trait du couple, descente,
 * barre de la fratrie, départ de chaque enfant). On y cherche le trajet d'une
 * case à l'autre : seule la portion de barre utile ressort, pas toute la fratrie.
 */
import { FULL_H, FULL_W, type FullBox, type FullData, type FullLayout, type FullLine } from "./fullTree.ts";
import type { Kinship } from "./kinship.ts";

export interface RelationPath {
  people: Set<string>;
  /** Unions traversées. */
  families: Set<string>;
  /** Tracé du chemin (attribut d d'un seul path). */
  d: string;
  /** Cadre de toutes les cases du chemin. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

type Point = readonly [number, number];
const NEAR = 0.01;
const same = (a: number, b: number) => Math.abs(a - b) < NEAR;
const within = (v: number, a: number, b: number) => v >= Math.min(a, b) - NEAR && v <= Math.max(a, b) + NEAR;

/** Le point est-il au bord de la case ? */
const touches = ([x, y]: Point, b: FullBox) =>
  within(x, b.x, b.x + FULL_W) && within(y, b.y, b.y + FULL_H) && (same(x, b.x) || same(x, b.x + FULL_W) || same(y, b.y) || same(y, b.y + FULL_H));

/** Trajet d'une case à l'autre en suivant les traits (horizontaux et verticaux) d'une union ; null s'ils ne les relient pas. */
export function trace(lines: FullLine[], from: FullBox, to: FullBox): Point[] | null {
  const nodes: Point[] = [];
  const nodeAt = (p: Point) => {
    const known = nodes.findIndex((n) => same(n[0], p[0]) && same(n[1], p[1]));
    return known >= 0 ? known : nodes.push(p) - 1;
  };
  const segments = lines.flatMap((l) => l.points.slice(1).map((p, i) => [l.points[i]!, p] as const));
  for (const [a, b] of segments) {
    nodeAt(a);
    nodeAt(b);
  }
  const next = nodes.map(() => new Set<number>());
  for (const [a, b] of segments) {
    // Un trait qui part du milieu d'un autre s'y raccorde.
    const on = nodes.flatMap((n, i) => (within(n[0], a[0], b[0]) && within(n[1], a[1], b[1]) ? [i] : []));
    on.sort((i, j) => nodes[i]![0] - nodes[j]![0] || nodes[i]![1] - nodes[j]![1]);
    for (let i = 1; i < on.length; i++) {
      next[on[i - 1]!]!.add(on[i]!);
      next[on[i]!]!.add(on[i - 1]!);
    }
  }
  const before = new Map<number, number | null>();
  const queue = nodes.flatMap((n, i) => (touches(n, from) ? [i] : []));
  queue.forEach((i) => before.set(i, null));
  for (const i of queue) {
    if (touches(nodes[i]!, to)) {
      const path: Point[] = [];
      for (let at: number | null = i; at !== null; at = before.get(at)!) path.push(nodes[at]!);
      return path.reverse();
    }
    for (const j of next[i]!) {
      if (before.has(j)) continue;
      before.set(j, i);
      queue.push(j);
    }
  }
  return null;
}

/** Chemin à surligner ; null sans lien connu, ou si une des personnes n'est pas dans le dessin. */
export function relationPath(data: FullData, layout: FullLayout, kin: Kinship): RelationPath | null {
  const boxes = new Map(layout.boxes.map((b) => [b.id, b]));
  const people = new Set<string>();
  const families = new Set<string>();
  let d = "";
  const familyOf = (a: string, b: string) =>
    data.families.find((f) => (f.partners.includes(a) && (f.children.includes(b) || f.partners.includes(b))) || (f.partners.includes(b) && f.children.includes(a)));
  const join = (a: string, b: string) => {
    const family = familyOf(a, b);
    const [from, to] = [boxes.get(a), boxes.get(b)];
    if (!family || !from || !to) return;
    families.add(family.id);
    const points = trace(layout.lines.filter((l) => l.family === family.id), from, to);
    if (points) d += points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
  };

  if (kin.kind === "blood") {
    const tops = [kin.pathA[0], kin.pathB[0]].filter((id): id is string => id !== undefined);
    // Le second ancêtre n'est du chemin que s'il est bien l'autre parent.
    const ancestors = kin.ancestors.filter((a, i) => i === 0 || tops.every((c) => familyOf(a, c)));
    for (const a of ancestors) {
      people.add(a);
      for (const c of tops) join(a, c);
    }
    for (const path of [kin.pathA, kin.pathB]) {
      path.forEach((id, i) => {
        people.add(id);
        if (i > 0) join(path[i - 1]!, id);
      });
    }
  } else if (kin.kind === "spouse" || kin.kind === "alliance") {
    kin.chain.forEach((step, i) => {
      people.add(step.id);
      if (i > 0) join(kin.chain[i - 1]!.id, step.id);
    });
  }
  const shown = [...people].flatMap((id) => boxes.get(id) ?? []);
  if (shown.length === 0 || shown.length < people.size) return null;
  return {
    people,
    families,
    d,
    x1: Math.min(...shown.map((b) => b.x)),
    y1: Math.min(...shown.map((b) => b.y)),
    x2: Math.max(...shown.map((b) => b.x)) + FULL_W,
    y2: Math.max(...shown.map((b) => b.y)) + FULL_H,
  };
}
