/**
 * Géométrie de l'arbre en éventail : la personne centrale au milieu, chaque
 * génération d'ancêtres sur un anneau, le père à gauche de la mère. La place
 * d'un ancêtre donne son numéro Sosa (père = 2n, mère = 2n + 1).
 *
 * Les quatre premiers anneaux sont étroits et le texte suit l'arc ; au-delà,
 * les anneaux sont plus larges et le texte part du centre, pour que les noms
 * tiennent même sur 10 générations et plus.
 */
import type { TreeData } from "./layout.ts";

const ROOT_R = 62;
const MARGIN = 24;
/** Largeur d'un anneau selon la génération. */
const ringWidth = (g: number) => (g <= 4 ? 66 : 124);
/** Génération à partir de laquelle le texte est écrit dans le sens du rayon. */
export const RADIAL_FROM = 5;

export interface FanSector {
  key: string;
  /** Personne de la case ; null pour un parent inconnu. */
  personId: string | null;
  /** Parent inconnu : de qui, et lequel. */
  add: { childId: string; relation: "father" | "mother"; familyId: string | null } | null;
  generation: number;
  sosa: number;
  /** Lignée : 0 et 1 côté père (grand-père, grand-mère), 2 et 3 côté mère ; null pour la personne centrale. */
  lineage: number | null;
  /** Contour de la case (chemin SVG). */
  path: string;
  r0: number;
  r1: number;
  /** Angles en degrés (0 : à droite, 90 : en bas, comme en SVG). */
  a0: number;
  a1: number;
}

export interface FanLayout {
  width: number;
  height: number;
  cx: number;
  cy: number;
  rootR: number;
  sectors: FanSector[];
  focus: { x: number; y: number };
}

const rad = (deg: number) => (deg * Math.PI) / 180;
export const polar = (cx: number, cy: number, r: number, deg: number) => ({ x: cx + r * Math.cos(rad(deg)), y: cy + r * Math.sin(rad(deg)) });
const f = (n: number) => Math.round(n * 100) / 100;

/** Case d'anneau entre les rayons r0 et r1, de l'angle a0 à a1. */
function sectorPath(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const large = a1 - a0 > 180 ? 1 : 0;
  const p = (r: number, a: number) => polar(cx, cy, r, a);
  const o0 = p(r1, a0);
  const o1 = p(r1, a1);
  const i1 = p(r0, a1);
  const i0 = p(r0, a0);
  return `M${f(o0.x)} ${f(o0.y)}A${r1} ${r1} 0 ${large} 1 ${f(o1.x)} ${f(o1.y)}L${f(i1.x)} ${f(i1.y)}A${r0} ${r0} 0 ${large} 0 ${f(i0.x)} ${f(i0.y)}Z`;
}

/** Arc au rayon r, de a0 à a1 (ou à l'envers), pour y poser un texte. */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number, reverse: boolean): string {
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  const [from, to] = reverse ? [a1, a0] : [a0, a1];
  const s = polar(cx, cy, r, from);
  const e = polar(cx, cy, r, to);
  return `M${f(s.x)} ${f(s.y)}A${r} ${r} 0 ${large} ${reverse ? 0 : 1} ${f(e.x)} ${f(e.y)}`;
}

export function fanLayout(tree: TreeData, up: number, span: number, withAdd: boolean): FanLayout | null {
  const rootId = tree.rootId;
  if (!rootId) return null;
  const inner: number[] = [0, ROOT_R];
  for (let g = 1; g <= up; g++) inner[g + 1] = inner[g]! + ringWidth(g);
  const outer = inner[up + 1]!;

  // L'éventail est centré vers le haut ; on calcule jusqu'où il descend sous le centre.
  const start = -90 - span / 2;
  const end = -90 + span / 2;
  let below = ROOT_R;
  if (start <= 90 - 360 || end >= 90) below = outer;
  else below = Math.max(ROOT_R, outer * Math.max(Math.sin(rad(start)), Math.sin(rad(end)), 0));
  const left = span >= 180 ? outer : outer * Math.max(Math.abs(Math.cos(rad(start))), Math.abs(Math.cos(rad(end))), ROOT_R / outer);
  const cx = MARGIN + left;
  const cy = MARGIN + outer;
  const sectors: FanSector[] = [];

  const lineageOf = (g: number, k: number) => (g === 1 ? k * 2 : Math.floor(k / 2 ** (g - 2)));
  const place = (personId: string | null, g: number, k: number, add: FanSector["add"]) => {
    const step = span / 2 ** g;
    const a0 = start + k * step;
    const a1 = a0 + step;
    const r0 = inner[g]!;
    const r1 = inner[g + 1]!;
    sectors.push({ key: `${g}-${k}`, personId, add, generation: g, sosa: 2 ** g + k, lineage: lineageOf(g, k), path: sectorPath(cx, cy, r0, r1, a0, a1), r0, r1, a0, a1 });
  };

  const walk = (id: string, g: number, k: number) => {
    if (g > 0) place(id, g, k, null);
    if (g >= up) return;
    const c = tree.parents[id];
    const parents: [string | null, "father" | "mother", number][] = [
      [c?.fatherId ?? null, "father", 2 * k],
      [c?.motherId ?? null, "mother", 2 * k + 1],
    ];
    for (const [pid, relation, slot] of parents) {
      if (pid) walk(pid, g + 1, slot);
      else if (withAdd) place(null, g + 1, slot, { childId: id, relation, familyId: c?.familyId ?? null });
    }
  };
  walk(rootId, 0, 0);

  return {
    width: 2 * MARGIN + left + (span >= 180 ? outer : left),
    height: MARGIN + outer + below + MARGIN,
    cx,
    cy,
    rootR: ROOT_R,
    sectors,
    focus: { x: cx, y: cy },
  };
}
