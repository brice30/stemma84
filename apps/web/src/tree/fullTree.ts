/**
 * Affichage complet : tous les individus de l'arbre d'un coup, chacun une seule
 * fois (fratries, conjoints, leurs parents, leurs enfants…).
 *
 * Disposition : les personnes unies forment un groupe, côte à côte sur la même
 * rangée ; les enfants sont une rangée sous leurs parents (deux rangées ou plus
 * quand une union relie des générations différentes). L'ordre dans chaque rangée
 * est cherché en rapprochant chacun de ses parents et de ses enfants, puis les
 * places sont calculées de même, sans que rien ne se chevauche. Les branches
 * reliées à personne d'autre sont dessinées à part, en dessous, et les personnes
 * sans aucun lien en grille, tout en bas.
 */
import type { CompactPerson } from "./compact.ts";

export interface FullFamily {
  id: string;
  partners: string[];
  children: string[];
  marriageYear: string | null;
  marriagePlace: string | null;
}
export interface FullData {
  refId: string | null;
  people: Record<string, CompactPerson>;
  families: FullFamily[];
}

export const FULL_W = 150;
export const FULL_H = 62;
const PARTNER_GAP = 24;
const GROUP_GAP = 26;
/** Écart entre deux rangées, sans les traits ; chaque barre de fratrie qui en croise une autre en ajoute une. */
const ROW_GAP = 54;
const LANE = 13;
/** Étiquette d'union (date et lieu) : hauteur réservée et largeur la plus grande (.compact-marriage). */
export const LABEL_H = 17;
export const LABEL_W = 166;
const MARGIN = 40;
const BLOCK_GAP = 70;

export interface FullBox {
  id: string;
  x: number;
  y: number;
}
/** Nombre de couleurs de traits (styles.css, .full-line.union-0 à .union-5). */
export const UNION_COLOURS = 6;
export interface FullLine {
  d: string;
  /** Les points du trait, pour suivre un chemin d'une case à l'autre (relationPath.ts). */
  points: (readonly [number, number])[];
  /** Union que le trait dessine : toutes ses parties ont la même couleur. */
  family: string;
  colour: number;
  /** Trait qui relie les conjoints (et non les enfants). */
  couple: boolean;
  /** Cadre du trait, pour ne dessiner que ce qui est à l'écran. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
export interface FullLayout {
  width: number;
  height: number;
  boxes: FullBox[];
  lines: FullLine[];
  labels: { key: string; x: number; y: number; colour: number; family: FullFamily }[];
  /** Nombre de branches séparées, et de personnes sans aucun lien. */
  branches: number;
  loners: number;
}

/** Personnes unies entre elles, dans l'ordre où elles sont dessinées. */
interface Group {
  members: string[];
  row: number;
  x: number;
  width: number;
  up: Edge[];
  down: Edge[];
}
/** Lien parents → enfant : les deux groupes, et où il s'attache dans chacun. */
interface Edge {
  parent: Group;
  child: Group;
  parentAt: () => number;
  childAt: () => number;
}

const memberX = (g: Group, id: string) => g.members.indexOf(id) * (FULL_W + PARTNER_GAP) + FULL_W / 2;

/** Ordre des personnes unies : chacune à côté de son conjoint, celle qui a plusieurs unions au milieu. */
function chain(ids: string[], partnersOf: Map<string, string[]>, sexOf: (id: string) => string): string[] {
  if (ids.length === 1) return ids;
  const degree = (id: string) => partnersOf.get(id)?.length ?? 0;
  // Partir d'un bout : une personne unie une seule fois, un homme de préférence (le mari à gauche).
  const start = [...ids].sort((a, b) => degree(a) - degree(b) || Number(sexOf(b) === "M") - Number(sexOf(a) === "M"))[0]!;
  const order: string[] = [];
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const id = stack.pop()!;
    order.push(id);
    // Les plus reliés en dernier sur la pile, donc visités après les bouts de chaîne.
    const next = (partnersOf.get(id) ?? []).filter((p) => !seen.has(p)).sort((a, b) => degree(b) - degree(a));
    for (const p of next) {
      seen.add(p);
      stack.push(p);
    }
  }
  return order;
}

/** Places les plus proches des places voulues, dans l'ordre donné et sans chevauchement (moindres carrés). */
function spread(groups: Group[], wanted: number[]): void {
  const blocks: { sum: number; n: number; from: number }[] = [];
  let offset = 0;
  const offsets = groups.map((g) => {
    const at = offset;
    offset += g.width + GROUP_GAP;
    return at;
  });
  groups.forEach((_, i) => {
    blocks.push({ sum: wanted[i]! - offsets[i]!, n: 1, from: i });
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1]!;
      const a = blocks[blocks.length - 2]!;
      if (a.sum / a.n <= b.sum / b.n) break;
      blocks.pop();
      a.sum += b.sum;
      a.n += b.n;
    }
  });
  blocks.forEach((b, k) => {
    const end = blocks[k + 1]?.from ?? groups.length;
    for (let i = b.from; i < end; i++) groups[i]!.x = b.sum / b.n + offsets[i]!;
  });
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

export function layoutFull(data: FullData, twins: ReadonlyMap<string, string> = new Map()): FullLayout {
  const sexOf = (id: string) => data.people[id]?.sex ?? "U";
  const families = data.families
    .map((f) => ({ ...f, partners: f.partners.filter((p) => data.people[p]), children: f.children.filter((c) => data.people[c]) }))
    .filter((f) => f.partners.length + f.children.length > 1);

  // 1. Groupes de personnes unies.
  const partnersOf = new Map<string, string[]>();
  for (const f of families) {
    const [a, b] = f.partners;
    if (!a || !b || a === b) continue;
    if (!partnersOf.get(a)?.includes(b)) partnersOf.set(a, [...(partnersOf.get(a) ?? []), b]);
    if (!partnersOf.get(b)?.includes(a)) partnersOf.set(b, [...(partnersOf.get(b) ?? []), a]);
  }
  const groupOf = new Map<string, Group>();
  for (const id of Object.keys(data.people)) {
    if (groupOf.has(id)) continue;
    const ids = [id];
    const seen = new Set(ids);
    for (let i = 0; i < ids.length; i++) for (const p of partnersOf.get(ids[i]!) ?? []) if (!seen.has(p)) (seen.add(p), ids.push(p));
    const members = chain(ids, partnersOf, sexOf);
    const group: Group = { members, row: 0, x: 0, width: members.length * (FULL_W + PARTNER_GAP) - PARTNER_GAP, up: [], down: [] };
    for (const m of members) groupOf.set(m, group);
  }

  // 2. Liens entre groupes. Une fratrie dont aucun parent n'est connu est tenue ensemble par son premier membre.
  const siblings = new Map<Group, Set<Group>>();
  const tie = (a: Group, b: Group) => {
    if (a === b) return;
    siblings.set(a, (siblings.get(a) ?? new Set()).add(b));
    siblings.set(b, (siblings.get(b) ?? new Set()).add(a));
  };
  for (const f of families) {
    if (f.partners.length === 0) {
      for (const c of f.children.slice(1)) tie(groupOf.get(f.children[0]!)!, groupOf.get(c)!);
      continue;
    }
    const parent = groupOf.get(f.partners[0]!)!;
    for (const c of f.children) {
      const child = groupOf.get(c)!;
      if (child === parent) continue;
      const edge: Edge = { parent, child, parentAt: () => mean(f.partners.map((p) => memberX(parent, p))), childAt: () => memberX(child, c) };
      parent.down.push(edge);
      child.up.push(edge);
    }
  }

  // 3. Branches séparées et rangée de chaque groupe, en partant de la personne de référence.
  const blocks: Group[][] = [];
  const placed = new Set<Group>();
  const starts = [data.refId, ...Object.keys(data.people)].filter((id): id is string => id !== null && groupOf.has(id));
  const loners: string[] = [];
  for (const id of starts) {
    const first = groupOf.get(id)!;
    if (placed.has(first)) continue;
    placed.add(first);
    const block = [first];
    for (let i = 0; i < block.length; i++) {
      const g = block[i]!;
      const visit = (other: Group, row: number) => {
        if (placed.has(other)) return;
        placed.add(other);
        other.row = row;
        block.push(other);
      };
      for (const s of siblings.get(g) ?? []) visit(s, g.row);
      for (const e of g.up) visit(e.parent, g.row - 1);
      for (const e of g.down) visit(e.child, g.row + 1);
    }
    if (block.length === 1 && first.members.length === 1) loners.push(first.members[0]!);
    else blocks.push(block);
  }
  for (const block of blocks) settleRows(block);
  // La branche de la personne de référence d'abord, puis les autres de la plus grande à la plus petite.
  const main = blocks[0] && data.refId && blocks[0].includes(groupOf.get(data.refId)!) ? blocks.shift()! : null;
  blocks.sort((a, b) => b.length - a.length);
  if (main) blocks.unshift(main);

  // 4. Chaque branche est disposée à part, puis rangée sous les précédentes, côte à côte quand elles sont petites.
  const boxes: FullBox[] = [];
  const lines: FullLine[] = [];
  const labels: FullLayout["labels"] = [];
  const familiesOf = new Map<Group, FullFamily[]>();
  for (const f of families) {
    const g = groupOf.get((f.partners[0] ?? f.children[0])!)!;
    familiesOf.set(g, [...(familiesOf.get(g) ?? []), f]);
  }
  let shelfX = MARGIN;
  let shelfY = MARGIN;
  let shelfH = 0;
  let width = 0;
  let shelfWidth = 0;
  for (const block of blocks) {
    const drawn = layoutBlock(block, familiesOf, groupOf, twins);
    shelfWidth ||= Math.max(drawn.width, 3000);
    if (shelfX > MARGIN && shelfX + drawn.width > shelfWidth + MARGIN) {
      shelfX = MARGIN;
      shelfY += shelfH + BLOCK_GAP;
      shelfH = 0;
    }
    const [dx, dy] = [shelfX, shelfY];
    for (const b of drawn.boxes) boxes.push({ id: b.id, x: b.x + dx, y: b.y + dy });
    for (const l of drawn.labels) labels.push({ ...l, x: l.x + dx, y: l.y + dy });
    for (const s of drawn.segments) lines.push(lineOf(s, dx, dy));
    // La première branche est seule sur sa rangée : les autres sont « à part », en dessous.
    shelfX = block === blocks[0] ? Infinity : shelfX + drawn.width + BLOCK_GAP;
    shelfH = Math.max(shelfH, drawn.height);
    width = Math.max(width, dx + drawn.width);
  }
  let height = blocks.length ? shelfY + shelfH : 0;
  if (loners.length) {
    const top = blocks.length ? height + BLOCK_GAP : MARGIN;
    const perRow = Math.max(1, Math.floor((Math.max(shelfWidth, 1200) + GROUP_GAP) / (FULL_W + GROUP_GAP)));
    loners.forEach((id, i) => boxes.push({ id, x: MARGIN + (i % perRow) * (FULL_W + GROUP_GAP), y: top + Math.floor(i / perRow) * (FULL_H + GROUP_GAP) }));
    width = Math.max(width, MARGIN + Math.min(perRow, loners.length) * (FULL_W + GROUP_GAP) - GROUP_GAP);
    height = top + Math.ceil(loners.length / perRow) * (FULL_H + GROUP_GAP) - GROUP_GAP;
  }
  return { width: width + MARGIN, height: height + MARGIN, boxes, lines, labels, branches: blocks.length, loners: loners.length };
}

/** Un enfant est toujours plus bas que ses parents ; un ancêtre sans parents connus, juste au-dessus de son premier enfant. */
function settleRows(block: Group[]): void {
  // Nombre de passes borné : une boucle dans les données (quelqu'un parmi ses propres ancêtres) ne bloque rien.
  for (let pass = 0, moved = true; moved && pass < 200; pass++) {
    moved = false;
    for (const g of block) {
      for (const e of g.down) {
        if (e.child.row <= g.row) {
          e.child.row = g.row + 1;
          moved = true;
        }
      }
    }
  }
  for (const g of block) if (g.up.length === 0 && g.down.length > 0) g.row = Math.max(g.row, Math.min(...g.down.map((e) => e.child.row)) - 1);
  const top = Math.min(...block.map((g) => g.row));
  for (const g of block) g.row -= top;
  // Les rangées vides (après une boucle) sont retirées.
  const used = [...new Set(block.map((g) => g.row))].sort((a, b) => a - b);
  const rank = new Map(used.map((r, i) => [r, i]));
  for (const g of block) g.row = rank.get(g.row)!;
}

interface Segment {
  family: string;
  colour: number;
  couple: boolean;
  points: [number, number][];
}

/** Première hauteur libre pour un trait horizontal de `lo` à `hi` ; `free` : la fin de chaque hauteur déjà prise. */
function laneFor(free: number[], lo: number, hi: number): number {
  // La marge laisse la place aux décalages de freeX.
  let lane = free.findIndex((end) => end < lo - 2 * MAX_SHIFT);
  if (lane === -1) lane = free.length;
  free[lane] = hi;
  return lane;
}

/** Décalage entre deux traits verticaux qui tomberaient au même endroit, et décalage le plus grand. */
const SHIFT = 9;
const MAX_SHIFT = 36;
/** Place les traits verticaux : deux traits ne se superposent jamais, le second est décalé de quelques points. */
function verticals() {
  const taken = new Map<number, { x: number; y1: number; y2: number }[]>();
  const cell = (x: number) => Math.floor(x / SHIFT);
  const free = (x: number, y1: number, y2: number) =>
    [-1, 0, 1].every((n) => (taken.get(cell(x) + n) ?? []).every((v) => Math.abs(v.x - x) >= SHIFT - 1 || v.y2 <= y1 || v.y1 >= y2));
  return (x: number, y1: number, y2: number): number => {
    let at = x;
    for (let d = SHIFT; d <= MAX_SHIFT && !free(at, y1, y2); d += SHIFT) at = free(x + d, y1, y2) ? x + d : x - d;
    taken.set(cell(at), [...(taken.get(cell(at)) ?? []), { x: at, y1, y2 }]);
    return at;
  };
}

function layoutBlock(block: Group[], familiesOf: Map<Group, FullFamily[]>, groupOf: Map<string, Group>, twins: ReadonlyMap<string, string>) {
  const rows: Group[][] = [];
  for (const g of block) (rows[g.row] ??= []).push(g);

  // Ordre de départ : un parcours en profondeur, pour que chaque branche soit d'un seul tenant.
  const order = new Map<Group, number>();
  const stack = [block[0]!];
  while (stack.length) {
    const g = stack.pop()!;
    if (order.has(g)) continue;
    order.set(g, order.size);
    for (const e of [...g.down].reverse()) if (!order.has(e.child)) stack.push(e.child);
    for (const e of [...g.up].reverse()) if (!order.has(e.parent)) stack.push(e.parent);
  }
  const rankOf = (g: Group) => order.get(g) ?? order.size;
  for (const row of rows) {
    row.sort((a, b) => rankOf(a) - rankOf(b));
    spread(row, row.map((_, i) => i));
  }

  const target = (g: Group, edges: Edge[]) =>
    mean(edges.map((e) => (e.child === g ? e.parent.x + e.parentAt() - e.childAt() : e.child.x + e.childAt() - e.parentAt())));
  const sweep = (row: Group[], edgesOf: (g: Group) => Edge[], reorder: boolean) => {
    const wanted = new Map(row.map((g) => [g, edgesOf(g).length ? target(g, edgesOf(g)) : g.x]));
    if (reorder) {
      row.sort((a, b) => wanted.get(a)! + a.width / 2 - (wanted.get(b)! + b.width / 2));
      // Un couple se retourne si chacun se retrouve ainsi du côté de ses propres parents.
      for (const g of row) if (g.members.length > 1 && g.up.length > 1 && facesAway(g)) g.members.reverse();
    }
    spread(row, row.map((g) => wanted.get(g)!));
  };
  const down = [...rows.keys()];
  const upward = [...down].reverse();
  for (let i = 0; i < 24; i++) {
    const reorder = i < 16;
    for (const r of down) sweep(rows[r]!, (g) => g.up, reorder);
    for (const r of upward) sweep(rows[r]!, (g) => g.down, reorder);
  }
  uncross(rows, () => {
    for (let i = 0; i < 6; i++) for (const r of i % 2 ? upward : down) sweep(rows[r]!, (g) => [...g.up, ...g.down], false);
  });

  // Barres des fratries : dans chaque intervalle, deux barres qui se croisent prennent deux hauteurs.
  const bars = new Map<FullFamily, { row: number; lane: number; at: number }>();
  const lanes: number[][] = rows.map(() => []);
  const list = block.flatMap((g) => (familiesOf.get(g) ?? []).map((family) => ({ family, g })));
  const centre = (id: string) => {
    const g = groupOf.get(id)!;
    return g.x + memberX(g, id);
  };
  const spans = list
    .filter(({ family }) => family.children.length > 0)
    .map(({ family, g }) => {
      const kids = family.children.map(centre);
      const at = family.partners.length ? mean(family.partners.map(centre)) : mean(kids);
      // Sans parents connus, la barre passe au-dessus de la fratrie.
      const row = family.partners.length ? g.row : Math.min(...family.children.map((c) => groupOf.get(c)!.row)) - 1;
      return { family, row, at, lo: Math.min(at, ...kids), hi: Math.max(at, ...kids) };
    })
    .sort((a, b) => a.lo - b.lo);
  for (const s of spans) {
    bars.set(s.family, { row: s.row, lane: laneFor(s.row >= 0 ? lanes[s.row]! : [], s.lo, s.hi), at: s.at });
  }
  // Conjoints séparés par un autre : le trait passe sous les cases, chacun à sa hauteur.
  const links = new Map<FullFamily, number>();
  const linkLanes: number[][] = rows.map(() => []);
  const couples = list
    .filter(({ family }) => family.partners.length === 2 && family.partners[0] !== family.partners[1])
    .map(({ family, g }) => ({ family, g, xs: family.partners.map(centre).sort((m, n) => m - n) as [number, number] }))
    .sort((a, b) => a.xs[0] - b.xs[0] || a.xs[1] - b.xs[1]);
  const isFar = ([a, b]: [number, number]) => b - a > FULL_W + PARTNER_GAP + 1;
  for (const c of couples) if (isFar(c.xs)) links.set(c.family, laneFor(linkLanes[c.g.row]!, c.xs[0], c.xs[1]));
  // Sous les cases d'une rangée : les étiquettes des conjoints voisins (une ligne par remariage), puis une ligne par trait de conjoints séparés.
  const nearRows = rows.map(() => 0);
  /** Les unions entre les deux mêmes personnes (remariage) : un trait et une ligne chacune. */
  const nths = new Map<FullFamily, number>();
  const between = new Map<string, number>();
  for (const c of couples) {
    if (links.has(c.family)) continue;
    const key = [...c.family.partners].sort().join(" ");
    const nth = between.get(key) ?? 0;
    between.set(key, nth + 1);
    nths.set(c.family, nth);
    nearRows[c.g.row] = Math.max(nearRows[c.g.row]!, nth + 1);
  }
  const linkY = (r: number, lane: number) => FULL_H + 2 + (nearRows[r]! + lane + 0.5) * LABEL_H;
  const extra = (r: number) => Math.max(0, nearRows[r]! + linkLanes[r]!.length - 1) * LABEL_H;
  const colourOf = colours(list, centre);
  const tops: number[] = [];
  let y = bars.size && [...bars.values()].some((b) => b.row < 0) ? 20 : 0;
  rows.forEach((_, r) => {
    tops[r] = y;
    y += FULL_H + ROW_GAP + extra(r) + (lanes[r]!.length ? lanes[r]!.length - 1 : 0) * LANE;
  });

  const minX = Math.min(...block.map((g) => g.x));
  const maxX = Math.max(...block.map((g) => g.x + g.width));
  const px = (x: number) => Math.round(x - minX);
  const boxes = block.flatMap((g) => g.members.map((id) => ({ id, x: px(centre(id) - FULL_W / 2), y: tops[g.row]! })));
  const segments: Segment[] = [];
  const labels: FullLayout["labels"] = [];
  const place = verticals();
  for (const { family, g } of list) {
    const top = tops[g.row]!;
    const colour = colourOf.get(family)!;
    let couple = true;
    const draw = (...points: [number, number][]) => segments.push({ family: family.id, colour, couple, points });
    const [a, b] = family.partners.map(centre).sort((m, n) => m - n);
    let from = top + FULL_H;
    if (a !== undefined && b !== undefined && a !== b) {
      const lane = links.get(family);
      if (lane === undefined) {
        const nth = nths.get(family)!;
        from = top + FULL_H / 2 + (nth % 4) * SHIFT;
        draw([px(a + FULL_W / 2), from], [px(b - FULL_W / 2), from]);
      } else {
        from = top + linkY(g.row, lane);
        const [xa, xb] = [place(px(a), top + FULL_H, from), place(px(b), top + FULL_H, from)];
        draw([xa, top + FULL_H], [xa, from], [xb, from], [xb, top + FULL_H]);
      }
      labels.push({ key: family.id, x: px((a + b) / 2), y: lane === undefined ? top + FULL_H + 2 + nths.get(family)! * LABEL_H : from - LABEL_H / 2, colour, family });
    }
    couple = false;
    const bar = bars.get(family);
    if (!bar) continue;
    const barY = bar.row >= 0 ? tops[bar.row]! + FULL_H + ROW_GAP + extra(bar.row) - 16 + bar.lane * LANE : tops[0]! - 12;
    const ends: number[] = [];
    if (family.partners.length) {
      const x = place(px(bar.at), from, barY);
      ends.push(x);
      draw([x, from], [x, barY]);
    }
    const born = new Map<string, { x: number; low: number }[]>();
    for (const c of family.children) {
      const low = tops[groupOf.get(c)!.row]!;
      const x = place(px(centre(c)), Math.min(barY, low), Math.max(barY, low));
      const key = twins.has(c) ? `t${twins.get(c)}` : c;
      born.set(key, [...(born.get(key) ?? []), { x, low }]);
    }
    for (const group of born.values()) {
      const [lo, hi] = [Math.min(...group.map((c) => c.x)), Math.max(...group.map((c) => c.x))];
      if (group.length === 1 || group.some((c) => c.low <= barY)) {
        for (const c of group) {
          ends.push(c.x);
          draw([c.x, barY], [c.x, c.low]);
        }
        continue;
      }
      // Jumeaux, triplés… : un même départ sur la barre, puis une petite barre à eux.
      const own = barY + LANE / 2;
      const mid = place((lo + hi) / 2, barY, own);
      ends.push(mid);
      draw([mid, barY], [mid, own]);
      draw([lo, own], [hi, own]);
      for (const c of group) draw([c.x, own], [c.x, c.low]);
    }
    const [lo, hi] = [Math.min(...ends), Math.max(...ends)];
    if (hi > lo) draw([lo, barY], [hi, barY]);
  }
  return { boxes, segments, labels, width: maxX - minX, height: tops[rows.length - 1]! + FULL_H };
}

/**
 * Échange des voisins de rangée tant que cela retire des croisements entre les
 * traits, puis recalcule les places ; la disposition la moins croisée est gardée.
 */
function uncross(rows: Group[][], settle: () => void): void {
  /** Croisements entre les traits de deux voisins, selon que a est à gauche de b ou l'inverse. */
  const pair = (a: Group, b: Group): [number, number] => {
    let [ab, ba] = [0, 0];
    for (const side of ["up", "down"] as const) {
      const ends = (g: Group) => g[side].map((e) => (side === "up" ? e.parent.x + e.parentAt() : e.child.x + e.childAt()));
      const [xs, ys] = [ends(a), ends(b)];
      for (const x of xs) for (const y of ys) x > y ? ab++ : x < y && ba++;
    }
    return [ab, ba];
  };
  const total = () => {
    let n = 0;
    for (const row of rows) {
      const edges = row.flatMap((g) => g.down.map((e) => [g.x + e.parentAt(), e.child.x + e.childAt()] as const));
      // Longueur des traits comprise : à croisements égaux, la disposition la plus resserrée l'emporte.
      edges.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < edges.length; i++) {
        n += Math.abs(edges[i]![0] - edges[i]![1]) / 1000;
        for (let j = i + 1; j < edges.length; j++) if (edges[i]![0] < edges[j]![0] && edges[i]![1] > edges[j]![1]) n++;
      }
    }
    return n;
  };
  const save = () => rows.map((row) => row.map((g) => ({ g, x: g.x, members: [...g.members] })));
  settle();
  let best = save();
  let least = total();
  for (let pass = 0; pass < 10; pass++) {
    let moved = false;
    for (const row of rows) {
      for (let turn = 0, again = true; again && turn < 20; turn++) {
        again = false;
        for (let i = 1; i < row.length; i++) {
          const [a, b] = [row[i - 1]!, row[i]!];
          const [now, swapped] = pair(a, b);
          if (now <= swapped) continue;
          [row[i - 1], row[i]] = [b, a];
          b.x = a.x;
          a.x = b.x + b.width + GROUP_GAP;
          again = moved = true;
        }
      }
    }
    if (!moved) break;
    settle();
    const n = total();
    if (n < least) [least, best] = [n, save()];
  }
  best.forEach((row, r) => {
    rows[r] = row.map(({ g, x, members }) => {
      g.x = x;
      g.members = members;
      return g;
    });
  });
}

/** Couleur de chaque union : différente de celles des unions voisines sur la même rangée et de celles de ses propres membres. */
function colours(list: { family: FullFamily; g: Group }[], centre: (id: string) => number): Map<FullFamily, number> {
  const NEAR = 2 * (FULL_W + PARTNER_GAP);
  const spans = list
    .map(({ family, g }) => {
      const xs = [...family.partners, ...family.children].map(centre);
      return { family, row: g.row, lo: Math.min(...xs), hi: Math.max(...xs) };
    })
    .sort((a, b) => a.row - b.row || a.lo - b.lo);
  const out = new Map<FullFamily, number>();
  const ofPerson = new Map<string, number[]>();
  let row: typeof spans = [];
  let last = -1;
  for (const s of spans) {
    row = row.filter((o) => o.row === s.row && o.hi > s.lo - NEAR);
    const members = [...s.family.partners, ...s.family.children];
    const used = [...members.flatMap((m) => ofPerson.get(m) ?? []), ...row.map((o) => out.get(o.family)!)];
    // La moins employée autour ; à égalité, celle qui suit la dernière donnée.
    const cost = (c: number) => used.filter((u) => u === c).length;
    const turn = Array.from({ length: UNION_COLOURS }, (_, i) => (last + 1 + i) % UNION_COLOURS);
    const colour = turn.reduce((best, c) => (cost(c) < cost(best) ? c : best));
    out.set(s.family, colour);
    for (const m of members) ofPerson.set(m, [...(ofPerson.get(m) ?? []), colour]);
    row.push(s);
    last = colour;
  }
  return out;
}

/** Les parents de chacun sont-ils du côté opposé à leur enfant dans le couple ? */
function facesAway(g: Group): boolean {
  const own = g.up.map((e) => e.childAt());
  const parents = g.up.map((e) => e.parent.x + e.parentAt());
  const [mo, mp] = [mean(own), mean(parents)];
  return own.reduce((s, x, i) => s + (x - mo) * (parents[i]! - mp), 0) < 0;
}

function lineOf({ family, colour, couple, points }: Segment, dx: number, dy: number): FullLine {
  const at = points.map(([x, y]) => [x + dx, y + dy] as const);
  const xs = at.map((p) => p[0]);
  const ys = at.map((p) => p[1]);
  return { family, colour, couple, points: at, d: at.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(""), x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}
