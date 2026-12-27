/**
 * Disposition de l'arbre en cartes (inspirée de Heredis) : les ancêtres au-dessus,
 * chaque couple centré au-dessus de son enfant ; la personne centrale agrandie,
 * ses frères et sœurs à sa gauche, tous ses conjoints à sa droite, les enfants
 * de chaque union en dessous. Les autres unions des ancêtres (un grand-père
 * remarié) sont à côté d'eux : à gauche du père, à droite de la mère. Les
 * parents inconnus sont des cases « + » quand on peut modifier.
 *
 * Tout est calculé en pixels dans un repère propre à l'arbre ; l'écran le
 * déplace et le zoome ensuite d'un bloc.
 */

import { childDrops, type TreeLine } from "./lines.ts";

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
  otherUnions?: Record<string, { familyId: string; partnerId: string; marriage: string | null }[]>;
  descendants?: Record<string, TreeUnion[]>;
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
/** Les autres unions des ancêtres sont montrées jusqu'aux arrière-grands-parents (cartes pleines). */
const OTHER_UNIONS_UP_TO = 3;
/** Espace entre un ancêtre et le conjoint d'une autre union (laisse la place au trait). */
const UNION_GAP = 30;

export type Card =
  | { key: string; kind: "person"; personId: string; x: number; y: number; w: number; h: number; central: boolean; moreAbove: boolean; size: CardSize; otherUnion?: boolean }
  | { key: string; kind: "add"; relation: "father" | "mother"; childId: string; familyId: string | null; x: number; y: number; w: number; h: number };

export interface Label {
  key: string;
  x: number;
  y: number;
  text: string;
  /** Petit repère d'union seul (entre deux cartes serrées), le texte allant dans l'infobulle. */
  small?: boolean;
}

export interface Layout {
  cards: Card[];
  /** Chemins SVG des traits. */
  lines: TreeLine[];
  labels: Label[];
  width: number;
  height: number;
  /** Centre de la personne centrale, pour y placer la vue. */
  focus: { x: number; y: number };
}

/**
 * up : générations d'ancêtres (0 = aucun, vue Descendants) ; down : générations de
 * descendants (1 = les enfants) ; withSiblings : frères et sœurs à gauche.
 */
export function layoutTree(tree: TreeData, up: number, unionIndex: number, withAdd: boolean, down = 1, withSiblings = true, twins: ReadonlyMap<string, string> = new Map()): Layout | null {
  const rootId = tree.rootId;
  if (!rootId) return null;
  const cards: Card[] = [];
  const lines: TreeLine[] = [];
  /** Trait ordinaire, ou celui d'une union (`union`). */
  const line = (d: string, union?: string) => lines.push(union ? { d, union } : { d });
  const labels: Label[] = [];

  // Largeur occupée par une personne et ses ancêtres (g : sa génération, 0 = personne centrale).
  const widths = new Map<string, number>();
  let depth = 0;
  /** Conjoints des autres unions d'un ancêtre affichés à côté de lui. */
  const others = (id: string, g: number) => (g >= 1 && g <= OTHER_UNIONS_UP_TO ? (tree.otherUnions?.[id] ?? []) : []);
  const othersWidth = (id: string, g: number) => others(id, g).length * (sizeOf(g).w + UNION_GAP);
  const slot = (id: string | null, g: number) => (id ? measure(id, g) : withAdd ? sizeOf(g).w : 0);
  /** Largeur de la personne et de ses ancêtres, sans ses autres unions. */
  function core(id: string, g: number): number {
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
  const measure = (id: string, g: number) => core(id, g) + othersWidth(id, g);
  measure(rootId, 0);
  // Haut de chaque rangée, de la génération la plus ancienne (en haut) à la personne centrale.
  const tops: number[] = [];
  tops[depth] = 0;
  for (let g = depth - 1; g >= 0; g--) tops[g] = tops[g + 1]! + sizeOf(g + 1).h + sizeOf(g + 1).vgap;
  const rowY = (g: number) => tops[g]!;

  // Place une personne et ses ancêtres à partir de `left` ; renvoie le centre de sa carte.
  // side : où mettre ses autres unions (à gauche pour un père, à droite pour une mère).
  function place(id: string, g: number, outerLeft: number, side: "left" | "right" = "right"): number {
    const extra = othersWidth(id, g);
    const left = side === "left" ? outerLeft + extra : outerLeft;
    const w = core(id, g);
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
        if (pid) xs.push(place(pid, g + 1, start, relation === "father" ? "left" : "right"));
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
        for (const x of xs) line(`M${x} ${bottom}V${junction}`, c?.familyId);
        if (xs.length > 1) line(`M${Math.min(...xs)} ${junction}H${Math.max(...xs)}`, c?.familyId);
        line(`M${center} ${junction}V${top}`);
        if (c?.marriage && xs.length > 1 && g + 1 <= MARRIAGE_UP_TO) labels.push({ key: `m-${id}-${g}`, x: center, y: junction, text: c.marriage });
      }
    }
    const own = sizeOf(g);
    // Autres unions : conjoint à côté, relié par un trait, mariage au-dessus du trait.
    others(id, g).forEach((u, i) => {
      const dir = side === "left" ? -1 : 1;
      const x = center + dir * (own.w / 2 + UNION_GAP + i * (own.w + UNION_GAP) + own.w / 2);
      const y = rowY(g);
      cards.push({ key: `o-${u.partnerId}-${id}-${g}`, kind: "person", personId: u.partnerId, x: x - own.w / 2, y, w: own.w, h: own.h, size: own.size, central: false, moreAbove: false, otherUnion: true });
      const from = center + dir * (own.w / 2 + i * (own.w + UNION_GAP));
      const to = x - dir * (own.w / 2);
      line(`M${Math.min(from, to)} ${y + own.h / 2}H${Math.max(from, to)}`, u.familyId);
      labels.push({ key: `om-${u.familyId}-${g}`, x: (from + to) / 2, y: y + own.h / 2 - 12, text: u.marriage ?? "", small: true });
    });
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
  if (withSiblings && tree.siblings.length > 0) {
    const bar = rootY - 14;
    const others: { id: string; x: number }[] = [];
    tree.siblings.forEach((sid, i) => {
      const cx = rootX - ROOT_W / 2 - GAP - CARD_W / 2 - i * (CARD_W + GAP);
      const low = rootY + ROOT_H - CARD_H;
      if (twins.has(sid) && twins.get(sid) === twins.get(rootId)) {
        // Né avec la personne centrale : son trait part du même que le sien, sous la barre des autres.
        line(`M${cx} ${low}V${bar + 7}H${rootX}`);
      } else others.push({ id: sid, x: cx });
      cards.push({ key: `s-${sid}`, kind: "person", personId: sid, x: cx - CARD_W / 2, y: rootY + (ROOT_H - CARD_H), w: CARD_W, h: CARD_H, central: false, moreAbove: false, size: "full" });
    });
    const drops = childDrops(others, bar, () => rootY + ROOT_H - CARD_H, twins);
    drops.paths.forEach((d) => line(d));
    if (tree.parents[rootId] && others.length > 0) line(`M${Math.min(...drops.starts)} ${bar}H${rootX}`);
  }

  // Descendance : toutes les unions, de gauche à droite dans l'ordre des
  // mariages, chaque conjoint à droite du précédent, les enfants de chaque union
  // sous le trait qui y mène ; puis leurs propres unions et enfants, sur
  // `down` générations (1 = les enfants seulement). Chaque branche reçoit la
  // largeur de sa propre descendance, pour que rien ne se chevauche.
  // unionIndex : union de la personne centrale mise en avant (celle où « Ajouter un enfant » ajoute).
  const unionsFor = (id: string, g: number): TreeUnion[] => (g === 0 ? tree.unions : g < down ? (tree.descendants?.[id] ?? []) : []);
  const partnerSize = (g: number) => (g === 0 ? sizeOf(1) : sizeOf(g));
  const unionGap = (g: number) => (g <= 3 ? GAP * 2 : sizeOf(g).gap * 3);
  const downTops: number[] = [rootY];
  const rowDown = (g: number) => {
    for (let i = downTops.length; i <= g; i++) downTops[i] = downTops[i - 1]! + sizeOf(i - 1).h + (i === 1 ? 70 : sizeOf(i - 1).vgap);
    return downTops[g]!;
  };
  /** Largeur de la personne et de ses conjoints, sur sa rangée. */
  const ownWidth = (id: string, g: number) =>
    sizeOf(g).w + unionsFor(id, g).reduce((w, u) => w + unionGap(g) + (u.partnerId ? partnerSize(g).w : 0), 0);
  const subtrees = new Map<string, number>();
  const childrenWidth = (id: string, g: number) => {
    let w = 0;
    let count = 0;
    for (const u of unionsFor(id, g)) {
      for (const c of u.children) {
        w += (count > 0 ? sizeOf(g + 1).gap + 4 : 0) + subtree(c, g + 1);
        count++;
      }
    }
    return w;
  };
  function subtree(id: string, g: number): number {
    const key = `${g}:${id}`;
    const known = subtrees.get(key);
    if (known !== undefined) return known;
    const w = Math.max(ownWidth(id, g), childrenWidth(id, g));
    subtrees.set(key, w);
    return w;
  }
  /** Conjoints et enfants d'une personne dont la carte commence à `personLeft`. */
  function placeUnions(id: string, g: number, personLeft: number, childrenLeft: number) {
    const own = sizeOf(g);
    const y = rowDown(g);
    const midY = y + own.h / 2;
    const ps = partnerSize(g);
    let cursor = personLeft + own.w;
    let childCursor = childrenLeft;
    const list = unionsFor(id, g);
    list.forEach((union, u) => {
      const gap = unionGap(g);
      const mid = cursor + gap / 2;
      const partnerLeft = cursor + gap;
      if (union.partnerId) {
        cards.push({
          key: `u-${union.partnerId}-${id}-${g}`,
          kind: "person",
          personId: union.partnerId,
          x: partnerLeft,
          y: midY - ps.h / 2,
          w: ps.w,
          h: ps.h,
          central: false,
          moreAbove: false,
          size: ps.size,
          otherUnion: g === 0 && u !== unionIndex && list.length > 1,
        });
      }
      line(`M${cursor} ${midY}H${union.partnerId ? partnerLeft : mid}`, union.familyId);
      const n = union.children.length;
      if (n > 0) {
        const childTop = rowDown(g + 1);
        const bar = childTop - (g === 0 ? 16 : Math.round(own.vgap * 0.3));
        const kids = union.children.map((c) => {
          const w = subtree(c, g + 1);
          const center = placePerson(c, g + 1, childCursor);
          childCursor += w + sizeOf(g + 1).gap + 4;
          return { id: c, x: center };
        });
        const { starts: xs, paths } = childDrops(kids, bar, () => childTop, twins);
        line(`M${mid} ${midY}V${bar}`);
        const lo = Math.min(mid, ...xs);
        const hi = Math.max(mid, ...xs);
        if (hi > lo) line(`M${lo} ${bar}H${hi}`);
        paths.forEach((d) => line(d));
      }
      if (g === 0) labels.push({ key: `m-union-${u}`, x: mid, y: n > 0 ? y + own.h + 26 : midY - 14, text: union.marriage ?? "", small: !union.marriage || n === 0 });
      else labels.push({ key: `m-${union.familyId}-${g}`, x: mid, y: midY - 12, text: union.marriage ?? "", small: true });
      cursor = union.partnerId ? partnerLeft + ps.w : cursor + gap;
    });
  }
  /** Place un descendant et sa descendance dans [left, left + largeur] ; renvoie le centre de sa carte. */
  function placePerson(id: string, g: number, left: number): number {
    const w = subtree(id, g);
    const own = sizeOf(g);
    const block = ownWidth(id, g);
    const personLeft = left + (w - block) / 2;
    cards.push({ key: `d-${id}-${g}-${cards.length}`, kind: "person", personId: id, x: personLeft, y: rowDown(g), w: own.w, h: own.h, central: false, moreAbove: false, size: own.size });
    placeUnions(id, g, personLeft, left + (w - childrenWidth(id, g)) / 2);
    return personLeft + own.w / 2;
  }
  {
    // La personne centrale est déjà placée (au milieu de ses ancêtres) : ses enfants se centrent sous elle et ses conjoints.
    const personLeft = rootX - ROOT_W / 2;
    const block = ownWidth(rootId, 0);
    placeUnions(rootId, 0, personLeft, personLeft + block / 2 - childrenWidth(rootId, 0) / 2);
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
    lines: lines.map((l) => ({ ...l, d: shift(l.d, dx, dy) })),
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
