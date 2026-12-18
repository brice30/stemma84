/**
 * Disposition de l'arbre en cartes (inspirée de Heredis) : les ancêtres au-dessus,
 * chaque couple centré au-dessus de son enfant ; la personne centrale agrandie,
 * ses frères et sœurs à sa gauche, son conjoint à sa droite, leurs enfants en
 * dessous. Les parents inconnus sont des cases « + » quand on peut modifier.
 *
 * Tout est calculé en pixels dans un repère propre à l'arbre ; l'écran le
 * déplace et le zoome ensuite d'un bloc.
 */

export interface TreePerson {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birth: string | null;
  death: string | null;
  birthYear: string | null;
  deathYear: string | null;
  portraitId: string | null;
  hasParents: boolean;
}
export interface TreeCouple {
  familyId: string;
  fatherId: string | null;
  motherId: string | null;
  marriage: string | null;
}
export interface TreeUnion {
  familyId: string;
  partnerId: string | null;
  marriage: string | null;
  children: string[];
}
export interface TreeData {
  rootId: string | null;
  mainId: string | null;
  people: Record<string, TreePerson>;
  parents: Record<string, TreeCouple>;
  siblings: string[];
  unions: TreeUnion[];
}

export const CARD_W = 184;
export const CARD_H = 78;
export const ROOT_W = 216;
export const ROOT_H = 92;
const GAP = 18;
const MARGIN = 40;

/**
 * Taille des cartes selon la génération : pleines près de la personne
 * centrale, puis de plus en plus petites, pour que 10 générations et plus
 * tiennent à l'écran. `vgap` : espace sous la rangée, pour le trait et le mariage.
 */
export type CardSize = "full" | "compact" | "mini";
interface GenerationSize {
  size: CardSize;
  w: number;
  h: number;
  gap: number;
  vgap: number;
}
function sizeOf(g: number): GenerationSize {
  if (g === 0) return { size: "full", w: ROOT_W, h: ROOT_H, gap: GAP, vgap: 70 };
  if (g <= 3) return { size: "full", w: CARD_W, h: CARD_H, gap: GAP, vgap: 70 };
  if (g <= 5) return { size: "compact", w: 136, h: 58, gap: 10, vgap: 48 };
  return { size: "mini", w: 104, h: 44, gap: 6, vgap: 34 };
}
/** Le mariage n'est écrit sous les couples que sur les premières générations, pour rester lisible. */
const MARRIAGE_UP_TO = 4;

export type Card =
  | { key: string; kind: "person"; personId: string; x: number; y: number; w: number; h: number; central: boolean; moreAbove: boolean; size: CardSize }
  | { key: string; kind: "add"; relation: "father" | "mother"; childId: string; familyId: string | null; x: number; y: number; w: number; h: number };

export interface Label {
  key: string;
  x: number;
  y: number;
  text: string;
}

export interface Layout {
  cards: Card[];
  /** Chemins SVG des traits. */
  lines: string[];
  labels: Label[];
  width: number;
  height: number;
  /** Centre de la personne centrale, pour y placer la vue. */
  focus: { x: number; y: number };
}

export function layoutTree(tree: TreeData, up: number, unionIndex: number, withAdd: boolean): Layout | null {
  const rootId = tree.rootId;
  if (!rootId) return null;
  const cards: Card[] = [];
  const lines: string[] = [];
  const labels: Label[] = [];

  // Largeur occupée par une personne et ses ancêtres (g : sa génération, 0 = personne centrale).
  const widths = new Map<string, number>();
  let depth = 0;
  const slot = (id: string | null, g: number) => (id ? measure(id, g) : withAdd ? sizeOf(g).w : 0);
  function measure(id: string, g: number): number {
    const key = `${g}:${id}`;
    const known = widths.get(key);
    if (known !== undefined) return known;
    depth = Math.max(depth, g);
    const own = sizeOf(g).w;
    let w = own;
    if (g < up) {
      const c = tree.parents[id];
      const showParents = c || (withAdd && g < Math.min(up, 2));
      if (showParents) {
        depth = Math.max(depth, g + 1);
        const fw = slot(c?.fatherId ?? null, g + 1);
        const mw = slot(c?.motherId ?? null, g + 1);
        w = Math.max(own, fw && mw ? fw + sizeOf(g + 1).gap + mw : fw + mw);
      }
    }
    widths.set(key, w);
    return w;
  }
  measure(rootId, 0);
  // Haut de chaque rangée, de la génération la plus ancienne (en haut) à la personne centrale.
  const tops: number[] = [];
  tops[depth] = 0;
  for (let g = depth - 1; g >= 0; g--) tops[g] = tops[g + 1]! + sizeOf(g + 1).h + sizeOf(g + 1).vgap;
  const rowY = (g: number) => tops[g]!;

  // Place une personne et ses ancêtres à partir de `left` ; renvoie le centre de sa carte.
  function place(id: string, g: number, left: number): number {
    const w = measure(id, g);
    let center = left + w / 2;
    const c = tree.parents[id];
    if (g < up && (c || (withAdd && g < Math.min(up, 2)))) {
      const top = rowY(g);
      const parentRow = rowY(g + 1);
      const fw = slot(c?.fatherId ?? null, g + 1);
      const mw = slot(c?.motherId ?? null, g + 1);
      const xs: number[] = [];
      const ps = sizeOf(g + 1);
      const parentAt = (pid: string | null, relation: "father" | "mother", start: number) => {
        if (pid) xs.push(place(pid, g + 1, start));
        else if (withAdd) {
          cards.push({ key: `add-${relation}-${id}-${g}`, kind: "add", relation, childId: id, familyId: c?.familyId ?? null, x: start, y: parentRow, w: ps.w, h: ps.h });
          xs.push(start + ps.w / 2);
        }
      };
      const start = left + (w - (fw && mw ? fw + ps.gap + mw : fw + mw)) / 2;
      parentAt(c?.fatherId ?? null, "father", start);
      parentAt(c?.motherId ?? null, "mother", start + (fw ? fw + ps.gap : 0));
      if (xs.length > 0) {
        center = xs.reduce((a, b) => a + b, 0) / xs.length;
        const junction = top - (g === 0 && tree.siblings.length > 0 ? 40 : Math.round(ps.vgap * 0.4));
        const bottom = parentRow + ps.h;
        for (const x of xs) lines.push(`M${x} ${bottom}V${junction}`);
        if (xs.length > 1) lines.push(`M${Math.min(...xs)} ${junction}H${Math.max(...xs)}`);
        lines.push(`M${center} ${junction}V${top}`);
        if (c?.marriage && xs.length > 1 && g + 1 <= MARRIAGE_UP_TO) labels.push({ key: `m-${id}-${g}`, x: center, y: junction, text: c.marriage });
      }
    }
    const own = sizeOf(g);
    cards.push({
      key: `p-${id}-${g}-${cards.length}`,
      kind: "person",
      personId: id,
      x: center - own.w / 2,
      y: rowY(g),
      w: own.w,
      h: own.h,
      size: own.size,
      central: g === 0,
      moreAbove: g === up && Boolean(tree.people[id]?.hasParents),
    });
    return center;
  }
  const rootX = place(rootId, 0, 0);
  const rootY = rowY(0);

  // Frères et sœurs à gauche, reliés par une barre au trait qui descend des parents.
  if (tree.siblings.length > 0) {
    const bar = rootY - 14;
    const xs: number[] = [];
    tree.siblings.forEach((sid, i) => {
      const cx = rootX - ROOT_W / 2 - GAP - CARD_W / 2 - i * (CARD_W + GAP);
      xs.push(cx);
      cards.push({ key: `s-${sid}`, kind: "person", personId: sid, x: cx - CARD_W / 2, y: rootY + (ROOT_H - CARD_H), w: CARD_W, h: CARD_H, central: false, moreAbove: false, size: "full" });
      lines.push(`M${cx} ${bar}V${rootY + ROOT_H - CARD_H}`);
    });
    if (tree.parents[rootId]) lines.push(`M${Math.min(...xs)} ${bar}H${rootX}`);
  }

  // Union choisie : conjoint à droite, enfants en dessous.
  const union = tree.unions[Math.min(unionIndex, tree.unions.length - 1)];
  if (union) {
    let mid = rootX;
    if (union.partnerId) {
      const px = rootX + ROOT_W / 2 + GAP * 2 + CARD_W / 2;
      cards.push({ key: `u-${union.partnerId}`, kind: "person", personId: union.partnerId, x: px - CARD_W / 2, y: rootY + (ROOT_H - CARD_H) / 2, w: CARD_W, h: CARD_H, central: false, moreAbove: false, size: "full" });
      lines.push(`M${rootX + ROOT_W / 2} ${rootY + ROOT_H / 2}H${px - CARD_W / 2}`);
      mid = (rootX + ROOT_W / 2 + px - CARD_W / 2) / 2;
    }
    const childY = rootY + ROOT_H + 70;
    if (union.children.length > 0) {
      const from = union.partnerId ? rootY + ROOT_H / 2 : rootY + ROOT_H;
      const bar = childY - 16;
      lines.push(`M${mid} ${from}V${bar}`);
      const total = union.children.length * CARD_W + (union.children.length - 1) * GAP;
      const xs = union.children.map((_, i) => mid - total / 2 + CARD_W / 2 + i * (CARD_W + GAP));
      union.children.forEach((cid, i) => {
        cards.push({ key: `c-${cid}`, kind: "person", personId: cid, x: xs[i]! - CARD_W / 2, y: childY, w: CARD_W, h: CARD_H, central: false, moreAbove: false, size: "full" });
        lines.push(`M${xs[i]} ${bar}V${childY}`);
      });
      if (xs.length > 1) lines.push(`M${xs[0]} ${bar}H${xs[xs.length - 1]}`);
    }
    if (union.marriage) labels.push({ key: "m-union", x: mid, y: union.children.length > 0 ? rootY + ROOT_H + 26 : rootY + ROOT_H / 2 + (union.partnerId ? 0 : 30), text: union.marriage });
  }

  // Recadre tout dans un repère qui commence à la marge.
  const minX = Math.min(...cards.map((c) => c.x));
  const minY = Math.min(...cards.map((c) => c.y), ...labels.map((l) => l.y - 12));
  const dx = MARGIN - minX;
  const dy = MARGIN - minY;
  const maxX = Math.max(...cards.map((c) => c.x + c.w));
  const maxY = Math.max(...cards.map((c) => c.y + c.h));
  return {
    cards: cards.map((c) => ({ ...c, x: c.x + dx, y: c.y + dy })),
    lines: lines.map((p) => shift(p, dx, dy)),
    labels: labels.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })),
    width: maxX - minX + 2 * MARGIN,
    height: maxY - minY + 2 * MARGIN,
    focus: { x: rootX + dx, y: rootY + dy + ROOT_H / 2 },
  };
}

/** Décale un chemin fait seulement de M x y, H x et V y. */
function shift(path: string, dx: number, dy: number): string {
  return path.replace(/([MHV])(-?[\d.]+)(?: (-?[\d.]+))?/g, (_, cmd: string, a: string, b?: string) =>
    cmd === "M" ? `M${Number(a) + dx} ${Number(b) + dy}` : cmd === "H" ? `H${Number(a) + dx}` : `V${Number(a) + dy}`,
  );
}
