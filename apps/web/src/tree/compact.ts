/**
 * Arbre compact (inspiré de MyFamilyTree) : toute la descendance d'un ancêtre,
 * de petites cases serrées, et le lien de parenté de chacun avec la personne de
 * référence (« oncle », « 3 × arrière-grand-père », « épouse du cousin germain »).
 *
 * Disposition : chaque personne de la descendance est sur une rangée avec ses
 * conjoints à sa droite ; les enfants de chaque union sont centrés sous cette
 * union, une rangée plus bas. La largeur d'une branche est celle de sa rangée ou
 * de ses enfants, la plus grande des deux ; tout est en pixels, puis l'écran
 * déplace et zoome le dessin d'un bloc, comme les autres vues.
 */
import { kinshipName, ofThe } from "./kinshipName.ts";
import { t, yearText } from "../i18n.ts";
import { childDrops, type TreeLine } from "./lines.ts";

export interface CompactPerson {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birthYear: string | null;
  deathYear: string | null;
  ageAtDeath: number | null;
  ageApprox: boolean;
  birthPlace: string | null;
  deathPlace: string | null;
}
export interface CompactUnion {
  familyId: string;
  partnerId: string | null;
  marriageYear: string | null;
  marriagePlace: string | null;
  children: CompactNode[];
}
export interface CompactNode {
  id: string;
  unions: CompactUnion[];
}
export interface CompactData {
  refId: string | null;
  topId: string | null;
  tops: { id: string; name: string; generation: number; line: "father" | "mother" | "other" }[];
  people: Record<string, CompactPerson>;
  root: CompactNode | null;
  truncated: boolean;
}

export const BOX_W = 156;
export const BOX_H = 84;
/** Écart entre une personne et son conjoint, entre deux branches, et entre deux rangées. */
const PARTNER_GAP = 22;
const BRANCH_GAP = 14;
const ROW_GAP = 46;
const MARGIN = 30;

export interface CompactBox {
  id: string;
  x: number;
  y: number;
  /** Personne de la descendance (sinon : conjoint venu d'ailleurs). */
  blood: boolean;
}
export interface CompactLabel {
  key: string;
  x: number;
  y: number;
  text: string;
}
export interface CompactLayout {
  width: number;
  height: number;
  focus: { x: number; y: number };
  boxes: CompactBox[];
  lines: TreeLine[];
  labels: CompactLabel[];
}

interface Measured {
  node: CompactNode;
  width: number;
  rowWidth: number;
  childrenWidth: number;
  unions: { union: CompactUnion; width: number; children: Measured[] }[];
}

function measure(node: CompactNode): Measured {
  const rowWidth = BOX_W + node.unions.filter((u) => u.partnerId).length * (BOX_W + PARTNER_GAP);
  const unions = node.unions.map((union) => {
    const children = union.children.map(measure);
    const width = children.reduce((s, c) => s + c.width, 0) + Math.max(0, children.length - 1) * BRANCH_GAP;
    return { union, width, children };
  });
  const withKids = unions.filter((u) => u.children.length > 0);
  const childrenWidth = withKids.reduce((s, u) => s + u.width, 0) + Math.max(0, withKids.length - 1) * BRANCH_GAP;
  return { node, width: Math.max(rowWidth, childrenWidth), rowWidth, childrenWidth, unions };
}

export function layoutCompact(data: CompactData, marriageText: (u: CompactUnion) => string, twins: ReadonlyMap<string, string> = new Map()): CompactLayout | null {
  if (!data.root) return null;
  const boxes: CompactBox[] = [];
  const lines: TreeLine[] = [];
  const labels: CompactLabel[] = [];
  let depth = 0;

  const place = (m: Measured, x0: number, y: number, level: number) => {
    depth = Math.max(depth, level);
    const rowX = x0 + (m.width - m.rowWidth) / 2;
    boxes.push({ id: m.node.id, x: rowX, y, blood: true });
    // Les conjoints à droite, dans l'ordre des unions ; le point de chaque union est entre les deux cases.
    let partnerIndex = 0;
    const junctions = m.unions.map(({ union }) => {
      if (!union.partnerId) return rowX + BOX_W / 2;
      partnerIndex++;
      const px = rowX + partnerIndex * (BOX_W + PARTNER_GAP);
      boxes.push({ id: union.partnerId, x: px, y, blood: false });
      const jx = px - PARTNER_GAP / 2;
      lines.push({ d: `M${px - PARTNER_GAP} ${y + BOX_H / 2}H${px}`, union: union.familyId });
      const text = marriageText(union);
      if (text) labels.push({ key: union.familyId, x: jx, y: y + BOX_H + 3, text });
      return jx;
    });

    // Les enfants de chaque union, côte à côte, centrés sous l'ensemble.
    let cx = x0 + (m.width - m.childrenWidth) / 2;
    const childY = y + BOX_H + ROW_GAP;
    m.unions.forEach((u, i) => {
      if (u.children.length === 0) return;
      const jx = junctions[i]!;
      const busY = y + BOX_H + ROW_GAP / 2;
      const top = u.union.partnerId ? y + BOX_H / 2 : y + BOX_H;
      const kids: { id: string; x: number }[] = [];
      let kx = cx;
      for (const child of u.children) {
        place(child, kx, childY, level + 1);
        kids.push({ id: child.node.id, x: kx + (child.width - child.rowWidth) / 2 + BOX_W / 2 });
        kx += child.width + BRANCH_GAP;
      }
      const { starts: centres, paths } = childDrops(kids, busY, () => childY, twins);
      lines.push({ d: `M${jx} ${top}V${busY}` });
      lines.push({ d: `M${Math.min(jx, ...centres)} ${busY}H${Math.max(jx, ...centres)}` });
      for (const d of paths) lines.push({ d });
      cx += u.width + BRANCH_GAP;
    });
  };

  const measured = measure(data.root);
  place(measured, MARGIN, MARGIN, 0);
  const ref = boxes.find((b) => b.id === data.refId) ?? boxes[0]!;
  return {
    width: measured.width + 2 * MARGIN,
    height: (depth + 1) * (BOX_H + ROW_GAP) - ROW_GAP + 2 * MARGIN + 16,
    focus: { x: ref.x + BOX_W / 2, y: ref.y + BOX_H / 2 },
    boxes,
    lines,
    labels,
  };
}

/**
 * Lien de parenté de chaque personne avec la personne de référence, d'après sa
 * place dans la descendance : l'ancêtre commun est le plus proche ancêtre
 * partagé dans l'arbre dessiné. Un conjoint venu d'ailleurs est nommé d'après
 * celui qu'il a épousé (« épouse de l'oncle »). Sans personne de référence dans
 * l'arbre, aucun lien n'est nommé.
 */
export function compactRelations(data: CompactData): Record<string, string> {
  const out: Record<string, string> = {};
  if (!data.root || !data.refId) return out;
  // Pour chaque descendant : son parent dans l'arbre, la famille par laquelle il descend, sa profondeur.
  const up = new Map<string, { parent: string | null; family: string | null; depth: number }>();
  const spouses = new Map<string, string[]>();
  const partnerOf = new Map<string, string>();
  const walk = (node: CompactNode, parent: string | null, family: string | null, depth: number) => {
    up.set(node.id, { parent, family, depth });
    for (const u of node.unions) {
      if (u.partnerId) {
        spouses.set(u.partnerId, [...(spouses.get(u.partnerId) ?? []), node.id]);
        partnerOf.set(u.familyId, u.partnerId);
      }
      for (const c of u.children) walk(c, node.id, u.familyId, depth + 1);
    }
  };
  walk(data.root, null, null, 0);
  const ref = data.refId;
  if (!up.has(ref)) return out;

  const chain = (id: string) => {
    const list: string[] = [];
    for (let cur: string | null = id; cur; cur = up.get(cur)?.parent ?? null) list.push(cur);
    return list; // de la personne jusqu'au sommet
  };
  const refChain = chain(ref);
  const blood = (id: string): string | null => {
    if (id === ref) return null;
    const mine = chain(id);
    const common = mine.find((x) => refChain.includes(x));
    if (!common) return null;
    const a = mine.indexOf(common);
    const b = refChain.indexOf(common);
    // Demi-frère, demi-oncle… : chacun descend de l'ancêtre commun par une union différente.
    const half = a > 0 && b > 0 && up.get(mine[a - 1]!)?.family !== up.get(refChain[b - 1]!)?.family;
    return kinshipName(a, b, half, data.people[id]?.sex ?? "U");
  };
  for (const id of up.keys()) {
    const name = blood(id);
    if (name) out[id] = name;
  }
  // L'autre parent de chaque ancêtre de la lignée (venu d'une autre famille) est lui aussi un ancêtre.
  for (let i = 1; i < refChain.length; i++) {
    const family = up.get(refChain[i - 1]!)?.family;
    const other = family ? partnerOf.get(family) : undefined;
    if (other && !up.has(other)) out[other] = kinshipName(0, i, false, data.people[other]?.sex ?? "U");
  }
  for (const [partner, of] of spouses) {
    if (up.has(partner) || out[partner]) continue; // un descendant marié à un autre descendant garde son lien de sang
    const sex = data.people[partner]?.sex;
    const word = sex === "F" ? t("kin.wife") : sex === "M" ? t("kin.husband") : t("kin.spouse");
    const k = of[0]!;
    if (k === ref) out[partner] = word;
    else if (out[k]) out[partner] = `${word} ${ofThe(out[k]!, data.people[k]?.sex ?? "U")}`;
  }
  return out;
}

/** « 1825–1890 (65 ans) » ; « vers » quand l'âge est approché. */
export function lifeText(p: CompactPerson, years: (n: number) => string): string {
  if (!p.birthYear && !p.deathYear) return "";
  const span = `${yearText(p.birthYear) ?? "?"}–${yearText(p.deathYear) ?? ""}`;
  return p.ageAtDeath !== null ? `${span} (${p.ageApprox ? "~" : ""}${years(p.ageAtDeath)})` : span;
}

