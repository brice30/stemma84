/**
 * Impression de l'arbre : ce qui se dessine sur chaque feuille, en millimètres.
 *
 * Trois dessins : l'éventail (la géométrie de l'écran, fan.ts), les ascendants
 * de gauche à droite, et le sablier (ancêtres au-dessus, descendants dessous).
 * Une branche inconnue ne prend pas de place : on remonte plus loin sur la
 * même feuille. Le texte rétrécit pour tenir ; les noms ne sont jamais coupés.
 *
 * Découpe par branche : chaque ancêtre du bord dont les parents sont connus a
 * sa propre feuille, et ainsi de suite, sans limite de générations. Sa case dit
 * sur quelle feuille continuer (« →3 »). Un ancêtre présent plusieurs fois
 * (implexe) n'est dessiné qu'une fois. Les petites branches se partagent une
 * feuille, à 2, 4 ou 6, tant qu'elles y restent lisibles.
 *
 * Aucun texte traduit ici, ni accès à la page : voir TreePrint.tsx.
 */
import { arcPath, fanLayout, polar, RADIAL_FROM } from "./fan.ts";
import type { TreeData, TreeUnion } from "./layout.ts";

export interface PrintData extends TreeData {
  /** Personnes à masquer si on le demande : vivantes, ou marquées privées. */
  masked: Record<string, "living" | "private">;
  /** Dates en GEDCOM, communes abrégées. */
  details: Record<string, { birth: { date: string | null; place: string | null }; death: { date: string | null; place: string | null } }>;
}
export const PAPERS = { A4: [210, 297], A3: [297, 420], A2: [420, 594], A1: [594, 841], A0: [841, 1189] } as const;
export type Paper = keyof typeof PAPERS;
export type Drawing = "fan" | "cards" | "hourglass";

export interface PrintOptions {
  drawing: Drawing;
  paper: Paper;
  landscape: boolean;
  /** Générations d'ancêtres en tout. */
  total: number;
  /** Générations de descendants, pour le sablier. */
  down: number;
  /** Une feuille par branche ; perSheet : ancêtres par feuille, 0 pour laisser choisir. */
  split: boolean;
  perSheet: number;
  /** Ouverture de l'éventail, en degrés. */
  span: number;
  colours: boolean;
  sosa: boolean;
  legend: boolean;
  title: string;
}

/** Les textes d'une personne, déjà traduits et masqués s'il le faut. */
export interface PersonText {
  surname: string;
  given: string;
  /** Années, ou naissance et décès en entier : une ligne ou deux. */
  life: string[];
}
export interface PrintTexts {
  person: (id: string) => PersonText;
  /** « Branche de DUPONT Jean (Sosa 16) » */
  branch: (name: string, sosa: string) => string;
  /** « suite de la feuille 1 » */
  from: (n: number) => string;
  /** « Feuille 3 sur 12 » */
  sheet: (n: number, total: number) => string;
  lineages: [string, string, string, string];
  /** « →3 : suite sur la feuille 3 » */
  arrow: string;
  /** « Stemma84, 30 décembre 2026 » */
  footer: string;
  /** Largeur d'un texte pour une taille de 1. */
  measure: (text: string, bold: boolean) => number;
}

export type Shape =
  | { kind: "path"; d: string; fill: string; stroke: string; width: number }
  | { kind: "text"; text: string; size: number; bold: boolean; muted: boolean; x: number; y: number; rotate: number; anchor: "start" | "middle" | "end" }
  | { kind: "arc"; text: string; size: number; bold: boolean; muted: boolean; d: string };

export interface Sheet {
  number: number;
  /** Personnes d'où partent les dessins de la feuille : une, ou plusieurs petites branches. */
  roots: { id: string; sosa: bigint }[];
  width: number;
  height: number;
  shapes: Shape[];
  /** Plus petite écriture du dessin, en points. */
  minPt: number;
  people: number;
}
export interface Plan {
  sheets: Sheet[];
  minPt: number;
}

/** En dessous, l'écriture ne se lit plus sans loupe. */
export const READABLE_PT = 5;
const MM_PER_PT = 0.3528;
/** Au-delà, une feuille n'est ni lisible ni affichable. */
const MAX_BOXES = 6000;
const INK = "#64748b";
/** Teintes claires de l'éventail à l'écran, sur papier blanc. */
export const LINEAGE_FILLS = ["#cfe3fb", "#cdf0e4", "#fddfcd", "#fbdeeb"] as const;

/** Générations d'ancêtres connues au-dessus de quelqu'un. */
export function knownDepth(tree: Pick<TreeData, "parents">, id: string): number {
  const seen = new Map<string, number>();
  const walk = (p: string): number => {
    const known = seen.get(p);
    if (known !== undefined) return known;
    seen.set(p, 0); // Garde contre une boucle dans les données.
    const c = tree.parents[p];
    const above = [c?.fatherId, c?.motherId].filter((x): x is string => Boolean(x)).map(walk);
    const depth = above.length ? 1 + Math.max(...above) : 0;
    seen.set(p, depth);
    return depth;
  };
  return walk(id);
}

/** Nombre de cases d'un dessin de `up` générations, sans le dérouler. */
function countBoxes(tree: TreeData, id: string, up: number): number {
  const seen = new Map<string, number>();
  const walk = (p: string, g: number): number => {
    const key = `${p} ${g}`;
    const known = seen.get(key);
    if (known !== undefined) return known;
    const c = g > 0 ? tree.parents[p] : undefined;
    const n = 1 + (c?.fatherId ? walk(c.fatherId, g - 1) : 0) + (c?.motherId ? walk(c.motherId, g - 1) : 0);
    seen.set(key, n);
    return n;
  };
  return walk(id, up);
}

interface Line {
  text: string;
  size: number;
  bold: boolean;
  muted: boolean;
}
const LIFE = 0.82;
const LEADING = 1.18;

/** Un nom en deux moitiés aussi égales que possible, sans jamais couper un mot ; un numéro Sosa reste avec la suite. */
function halvesOf(name: string): [string, string] | null {
  const from = name.includes(" · ") ? name.indexOf(" · ") + 3 : 0;
  let best: [string, string] | null = null;
  for (let i = from + 1; i < name.length - 1; i++) {
    if (name[i] !== " " && name[i] !== "-") continue;
    const halves: [string, string] = [name.slice(0, name[i] === "-" ? i + 1 : i), name.slice(i + 1)];
    if (!best || Math.max(...halves.map((h) => h.length)) < Math.max(...best.map((h) => h.length))) best = halves;
  }
  return best;
}

/** La plus grande écriture qui fait tenir la personne dans une case de `w` sur `h`. */
export function fitBlock(p: PersonText, w: number, h: number, max: number, measure: PrintTexts["measure"]): Line[] {
  const name = `${p.surname} ${p.given}`.trim();
  const choices: { names: [string, boolean][]; life: string[] }[] = [{ names: [[name, true]], life: p.life }];
  if (p.surname && p.given) choices.push({ names: [[p.surname, true], [p.given, false]], life: p.life });
  // Nom long : coupé en deux lignes à une espace ou à un trait d'union.
  const halves = p.given ? halvesOf(p.surname) : null;
  if (halves) choices.push({ names: [[halves[0], true], [halves[1], true], [p.given, false]], life: p.life });
  if (p.life.length === 1) choices.push({ names: [[`${name} ${p.life[0]}`, true]], life: [] });
  let best: { size: number; choice: (typeof choices)[number] } | null = null;
  for (const choice of choices) {
    const size = Math.min(max, h / ((choice.names.length + choice.life.length * LIFE) * LEADING), ...choice.names.map(([text, bold]) => w / Math.max(0.1, measure(text, bold))));
    if (!best || size > best.size * 1.02) best = { size, choice };
  }
  const { size, choice } = best!;
  // Dates et lieux : écrits plus petit s'ils débordent, puis abrégés si cela ne suffit pas ; un nom, jamais.
  const life = (text: string): Line => {
    const full = size * LIFE;
    const small = Math.min(full, Math.max(w / Math.max(0.1, measure(text, false)), size * 0.5, READABLE_PT * MM_PER_PT));
    let s = text;
    if (measure(s, false) * small > w * 1.001) {
      while (s.length > 1 && measure(`${s}…`, false) * small > w) s = s.slice(0, -1);
      s = `${s.trimEnd()}…`;
    }
    return { text: s, size: small, bold: false, muted: true };
  };
  return [...choice.names.map(([text, bold]) => ({ text, size, bold, muted: false })), ...choice.life.map(life)];
}

/** Décalage de la ligne de base de chaque ligne, le bloc centré sur 0. */
function baselines(lines: Line[]): number[] {
  const total = lines.reduce((n, l) => n + l.size * LEADING, 0);
  let y = -total / 2;
  return lines.map((l) => {
    y += l.size * LEADING;
    return y - l.size * (LEADING - 0.92);
  });
}

/** Un nœud de l'arbre à placer : ancêtre ou descendant. */
interface Node {
  id: string;
  sosa: bigint | null;
  g: number;
  pos: number;
  /** Place libre autour de lui dans sa génération, en rangs : la case peut s'étaler d'autant. */
  room: number;
  next: Node[];
  spouses: string[];
}
/** Place les nœuds : une feuille de l'arbre par rang, un parent au milieu des siens. Renvoie le nombre de rangs. */
function rank(root: Node): number {
  let used = 0;
  const walk = (n: Node) => {
    n.next.forEach(walk);
    n.pos = n.next.length ? (n.next[0]!.pos + n.next.at(-1)!.pos) / 2 : used++ + 0.5;
  };
  walk(root);
  const rows = new Map<number, Node[]>();
  for (const n of nodesOf(root)) {
    const row = rows.get(n.g);
    if (row) row.push(n);
    else rows.set(n.g, [n]);
  }
  for (const row of rows.values())
    row.forEach((n, i) => {
      const [before, after] = [row[i - 1], row[i + 1]];
      n.room = Math.min(before ? n.pos - before.pos : 2 * n.pos, after ? after.pos - n.pos : 2 * (used - n.pos));
    });
  return used;
}
const nodesOf = (n: Node): Node[] => [n, ...n.next.flatMap(nodesOf)];

function ancestors(tree: TreeData, id: string, sosa: bigint, up: number, g = 0): Node {
  const c = g < up ? tree.parents[id] : undefined;
  return {
    id, sosa, g, pos: 0, room: 1, spouses: [],
    next: [
      ...(c?.fatherId ? [ancestors(tree, c.fatherId, sosa * 2n, up, g + 1)] : []),
      ...(c?.motherId ? [ancestors(tree, c.motherId, sosa * 2n + 1n, up, g + 1)] : []),
    ],
  };
}
function descendants(tree: TreeData, id: string, down: number, seen: Set<string>, g = 0): Node {
  seen.add(id);
  const unions: TreeUnion[] = g === 0 ? tree.unions : (tree.descendants?.[id] ?? []);
  const children = g < down ? [...new Set(unions.flatMap((u) => u.children))].filter((c) => !seen.has(c)) : [];
  children.forEach((c) => seen.add(c));
  return { id, sosa: null, g, pos: 0, room: 1, spouses: unions.flatMap((u) => (u.partnerId ? [u.partnerId] : [])), next: children.map((c) => descendants(tree, c, down, seen, g + 1)) };
}

const generationOf = (sosa: bigint) => sosa.toString(2).length - 1;
/** Lignée d'après le numéro Sosa : les quatre grands-parents ; un parent prend celle de son père. */
export function lineageOf(sosa: bigint): number | null {
  const g = generationOf(sosa);
  if (g === 0) return null;
  return g === 1 ? Number(sosa - 2n) * 2 : Number((sosa >> BigInt(g - 2)) - 4n);
}

/** Une branche à dessiner : la première part de la personne choisie. */
interface Unit {
  id: string;
  sosa: bigint;
  /** Branche d'où elle est la suite. */
  from: Unit | null;
  up: number;
  /** Ancêtres du bord dont la suite est sur une autre feuille. */
  edges: Set<string>;
  /** Combien de dessins comme elle tiennent sur une feuille : 1, 2, 4 ou 6. */
  share: number;
}
interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Drawn {
  shapes: Shape[];
  /** En millimètres. */
  min: number;
  people: number;
}
const SHARES = [6, 4, 2];

/** Dimensions d'une feuille, et ses emplacements pour `count` dessins. */
function pageOf(o: PrintOptions, count: number) {
  const [short, long] = PAPERS[o.paper];
  const [width, height] = o.landscape ? [long, short] : [short, long];
  const u = short / 210;
  const margin = 10 * Math.sqrt(u);
  const share = [1, 2, 4, 6].find((n) => n >= count) ?? 6;
  const [many, few] = share === 6 ? [3, 2] : share === 4 ? [2, 2] : share === 2 ? [2, 1] : [1, 1];
  const [cols, rows] = o.landscape ? [many, few] : [few, many];
  const gap = 8 * u;
  const w = (width - 2 * margin - (cols - 1) * gap) / cols;
  const h = (height - 2 * margin - 8 * u - (rows - 1) * gap) / rows;
  const regions: Region[] = Array.from({ length: share }, (_, i) => ({ x: margin + (i % cols) * (w + gap), y: margin + Math.floor(i / cols) * (h + gap), w, h }));
  return { width, height, regions };
}

/** Dessine une branche dans son emplacement ; `sheetOf` : la feuille où continue un ancêtre du bord. */
function drawUnit(tree: PrintData, o: PrintOptions, x: PrintTexts, unit: Unit, region: Region, heading: string, sheetOf: (id: string) => number): Drawn | null {
  const { up } = unit;
  const first = unit.from === null;
  /** Échelle du titre et de la plus grande écriture : 1 pour une feuille A4 entière. */
  const u = Math.min(region.w, region.h) / 180;
  const margin = region.x;
  const top = region.y + (heading ? 13 * u : 0);
  const [aw, ah] = [region.w, region.h - (heading ? 13 * u : 0)];
  const shapes: Shape[] = [];
  let min = Infinity;
  let people = 0;
  const fill = (sosa: bigint | null) => {
    const l = sosa === null || !o.colours ? null : lineageOf(sosa);
    return l === null ? "#ffffff" : LINEAGE_FILLS[l]!;
  };
  const line = Math.max(0.2, 0.25 * u);
  const path = (d: string, colour = "none") => shapes.push({ kind: "path", d, fill: colour, stroke: INK, width: line });
  const textOf = (id: string, sosa: bigint | null, g: number, spouses: string[] = []): PersonText => {
    people++;
    const p = x.person(id);
    const link = sosa !== null && g === up && unit.edges.has(id) ? sheetOf(id) : undefined;
    const arrow = link ? ` →${link}` : "";
    const surname = `${o.sosa && sosa !== null ? `${sosa} · ` : ""}${p.surname}`.trim();
    return {
      surname: p.given ? surname : `${surname}${arrow}`,
      given: p.given ? `${p.given}${arrow}` : "",
      life: [...p.life, ...spouses.map((s) => `× ${nameOf(x.person(s))}`)],
    };
  };
  const block = (lines: Line[], cx: number, cy: number, rotate: number) => {
    const angle = (rotate * Math.PI) / 180;
    const offsets = baselines(lines);
    lines.forEach((l, i) => {
      min = Math.min(min, l.size);
      const dy = offsets[i]!;
      shapes.push({ kind: "text", ...l, x: cx - dy * Math.sin(angle), y: cy + dy * Math.cos(angle), rotate, anchor: "middle" });
    });
  };
  const box = (n: Node, left: number, topY: number, w: number, h: number) => {
    path(`M${left} ${topY}h${w}v${h}h${-w}Z`, fill(n.sosa));
    const p = textOf(n.id, n.sosa, n.g, n.spouses);
    const flat = fitBlock(p, w * 0.93, h * 0.92, 6 * u, x.measure);
    // Case haute et étroite : le texte se couche s'il y gagne.
    const turned = w < h ? fitBlock(p, h * 0.93, w * 0.92, 6 * u, x.measure) : null;
    if (turned && turned[0]!.size > flat[0]!.size * 1.1) block(turned, left + w / 2, topY + h / 2, -90);
    else block(flat, left + w / 2, topY + h / 2, 0);
  };

  if (o.drawing === "fan") {
    const fan = fanLayout({ ...tree, rootId: unit.id }, up, o.span, false)!;
    const k = Math.min(aw / (fan.width - 48), ah / (fan.height - 48));
    const cx = margin + (aw - (fan.width - 48) * k) / 2 + (fan.cx - 24) * k;
    const cy = top + (ah - (fan.height - 48) * k) / 2 + (fan.cy - 24) * k;
    for (const s of fan.sectors) {
      const [r0, r1] = [s.r0 * k, s.r1 * k];
      const sosa = (unit.sosa << BigInt(s.generation)) + BigInt(s.sosa - 2 ** s.generation);
      const p = (r: number, a: number) => {
        const q = polar(cx, cy, r, a);
        return `${q.x} ${q.y}`;
      };
      const large = s.a1 - s.a0 > 180 ? 1 : 0;
      path(`M${p(r1, s.a0)}A${r1} ${r1} 0 ${large} 1 ${p(r1, s.a1)}L${p(r0, s.a1)}A${r0} ${r0} 0 ${large} 0 ${p(r0, s.a0)}Z`, fill(sosa));
      const who = textOf(s.personId!, sosa, s.generation);
      const mid = (s.a0 + s.a1) / 2;
      const angle = ((s.a1 - s.a0) * Math.PI) / 180;
      if (s.generation < RADIAL_FROM) {
        const lines = fitBlock(who, angle * (r0 + (r1 - r0) * 0.25) * 0.94, (r1 - r0) * 0.9, 11 * k, x.measure);
        const below = Math.sin((mid * Math.PI) / 180) > 0.05;
        const rMid = (r0 + r1) / 2;
        const offsets = baselines(lines);
        lines.forEach((l, i) => {
          min = Math.min(min, l.size);
          shapes.push({ kind: "arc", ...l, d: arcPath(cx, cy, rMid + (below ? offsets[i]! : -offsets[i]!), s.a0, s.a1, below) });
        });
      } else {
        const lines = fitBlock(who, (r1 - r0) * 0.94, angle * r0 * 0.94, 11 * k, x.measure);
        const c = polar(cx, cy, (r0 + r1) / 2, mid);
        block(lines, c.x, c.y, Math.cos((mid * Math.PI) / 180) < 0 ? mid + 180 : mid);
      }
    }
    const R = fan.rootR * k;
    path(`M${cx - R} ${cy}a${R} ${R} 0 1 1 ${2 * R} 0a${R} ${R} 0 1 1 ${-2 * R} 0Z`, "#ffffff");
    block(fitBlock(textOf(unit.id, unit.sosa, 0), R * 1.6, R * 1.1, 12 * k, x.measure), cx, cy, 0);
  } else if (o.drawing === "cards") {
    const root = ancestors(tree, unit.id, unit.sosa, up);
    const slot = ah / rank(root);
    const col = aw / (up + 1);
    for (const n of nodesOf(root)) {
      const left = margin + n.g * col;
      const h = Math.min(slot * n.room * 0.86, 22 * u);
      const y = top + n.pos * slot;
      if (n.next.length) {
        const [x0, x1, x2] = [left + col * 0.9, left + col * 0.95, left + col];
        for (const parent of n.next) path(`M${x0} ${y}H${x1}V${top + parent.pos * slot}H${x2}`);
      }
      box(n, left, y - h / 2, col * 0.9, h);
    }
  } else {
    const above = ancestors(tree, unit.id, unit.sosa, up);
    const below = first ? descendants(tree, unit.id, o.down, new Set()) : null;
    const under = below ? nodesOf(below).slice(1) : [];
    if (under.length > MAX_BOXES) return null;
    above.spouses = below?.spouses ?? [];
    const rows = up + 1 + Math.max(0, ...under.map((n) => n.g));
    const row = ah / rows;
    const h = row * 0.72;
    const gap = row * 0.14;
    const slotUp = aw / rank(above);
    const rootX = margin + above.pos * slotUp;
    const place = (n: Node, slot: number, x0: number, y: number) => {
      const w = Math.min(slot * n.room * 0.92, 58 * u);
      box(n, x0 - w / 2, y, w, h);
    };
    for (const n of nodesOf(above)) {
      const x0 = margin + n.pos * slotUp;
      const y = top + (up - n.g) * row;
      for (const parent of n.next) path(`M${x0} ${y}v${-gap}H${margin + parent.pos * slotUp}v${-gap}`);
      place(n, slotUp, x0, y);
    }
    if (below && under.length) {
      const slot = aw / rank(below);
      const at = (n: Node) => (n === below ? rootX : margin + n.pos * slot);
      for (const n of [below, ...under]) for (const child of n.next) path(`M${at(n)} ${top + (up + n.g) * row + h}v${gap}H${at(child)}v${gap}`);
      for (const n of under) place(n, slot, at(n), top + (up + n.g) * row);
    }
  }

  if (heading) shapes.push({ kind: "text", text: heading, size: Math.min(7 * u, aw / Math.max(1, x.measure(heading, true))), bold: true, muted: false, x: region.x + aw / 2, y: region.y + 6.5 * u, rotate: 0, anchor: "middle" });
  return { shapes, min, people };
}

const nameOf = (p: PersonText) => `${p.surname} ${p.given}`.trim();

/** Pied de feuille : couleurs, renvois, numéro de feuille, date. Écrit à la fin, quand on sait combien il y a de feuilles. */
function footer(sheet: Sheet, o: PrintOptions, x: PrintTexts, total: number) {
  const u = Math.min(sheet.width, sheet.height) / 210;
  const margin = 10 * Math.sqrt(u);
  const y = sheet.height - margin;
  const right = [total > 1 ? x.sheet(sheet.number, total) : "", o.legend ? x.footer : ""].filter(Boolean).join(" · ");
  const left: { text: string; fill?: string }[] = o.legend ? [...(o.colours ? x.lineages.map((text, i) => ({ text, fill: LINEAGE_FILLS[i]! })) : []), ...(total > 1 ? [{ text: x.arrow }] : [])] : [];
  const gap = 1.6;
  const width = left.reduce((n, l) => n + x.measure(l.text, false) + (l.fill ? 1.4 : 0) + gap, 0) + x.measure(right, false);
  const size = Math.min(3 * u, (sheet.width - 2 * margin) / Math.max(1, width));
  let at = margin;
  for (const l of left) {
    if (l.fill) {
      sheet.shapes.push({ kind: "path", d: `M${at} ${y - size}h${size}v${size}h${-size}Z`, fill: l.fill, stroke: INK, width: 0.15 * u });
      at += size * 1.4;
    }
    sheet.shapes.push({ kind: "text", text: l.text, size, bold: false, muted: true, x: at, y: y - size * 0.12, rotate: 0, anchor: "start" });
    at += (x.measure(l.text, false) + gap) * size;
  }
  if (right) sheet.shapes.push({ kind: "text", text: right, size, bold: false, muted: true, x: sheet.width - margin, y: y - size * 0.12, rotate: 0, anchor: "end" });
}

const knownParents = (tree: TreeData, id: string) => Boolean(tree.parents[id]?.fatherId || tree.parents[id]?.motherId);

/** Au moins trois générations d'ancêtres par feuille : en dessous, la découpe n'aide plus. */
export const MIN_PER_SHEET = 3;

/**
 * Les feuilles à imprimer ; null si une feuille aurait trop de cases pour être dessinée.
 * Sans choix (perSheet = 0), chaque feuille prend le plus de générations qui y restent
 * lisibles : une branche étroite remonte d'un coup jusqu'au bout.
 */
export function planPrint(tree: PrintData, o: PrintOptions, x: PrintTexts): Plan | null {
  if (!tree.rootId) return null;
  const whole = pageOf(o, 1).regions[0]!;
  const units: Unit[] = [{ id: tree.rootId, sosa: 1n, from: null, up: 0, edges: new Set(), share: 1 }];
  const known = new Map<string, Unit>();
  /** Le titre d'une branche ; `from` : la feuille dont elle est la suite. */
  const headingOf = (unit: Unit, from: number, alone: boolean) =>
    [alone ? o.title.trim() : "", unit.from ? `${x.branch(nameOf(x.person(unit.id)), String(unit.sosa))}, ${x.from(from)}` : ""].filter(Boolean).join(" · ");
  // Le vrai numéro de feuille n'est connu qu'à la fin : on mesure avec un numéro aussi large.
  const trial = (unit: Unit, region: Region, alone: boolean) => drawUnit(tree, o, x, unit, region, headingOf(unit, 888, alone), () => 888);
  const readable = (d: Drawn | null) => d !== null && d.min / MM_PER_PT >= READABLE_PT;

  // D'abord les branches, et ce que chacune montre.
  for (let i = 0; i < units.length; i++) {
    const unit = units[i]!;
    const left = o.total - generationOf(unit.sosa);
    const most = Math.min(left, knownDepth(tree, unit.id));
    const upTo = (up: number): Unit | null => {
      if (countBoxes(tree, unit.id, up) > MAX_BOXES) return null;
      const edges = o.split && up > 0 && left > up ? nodesOf(ancestors(tree, unit.id, unit.sosa, up)).filter((n) => n.g === up && knownParents(tree, n.id)) : [];
      return { ...unit, up, edges: new Set(edges.map((n) => n.id)) };
    };
    const auto = o.split && o.perSheet === 0;
    let best = upTo(auto ? Math.min(MIN_PER_SHEET, most) : o.split ? Math.min(o.perSheet, most) : most);
    for (let up = MIN_PER_SHEET + 1; auto && best && up <= most; up++) {
      const next = upTo(up);
      if (!next || !readable(trial(next, whole, true))) break;
      best = next;
    }
    if (!best) return null;
    // Une branche qui s'arrête là peut partager sa feuille.
    if (unit.from && best.edges.size === 0) best.share = SHARES.find((n) => readable(trial(best, pageOf(o, n).regions[0]!, false))) ?? 1;
    Object.assign(unit, best);
    if (unit.edges.size)
      for (const n of nodesOf(ancestors(tree, unit.id, unit.sosa, unit.up)))
        if (n.g === unit.up && unit.edges.has(n.id) && !known.has(n.id)) {
          const more: Unit = { id: n.id, sosa: n.sosa!, from: unit, up: 0, edges: new Set(), share: 1 };
          known.set(n.id, more);
          units.push(more);
        }
  }

  // Puis les feuilles : chaque petite branche rejoint la dernière feuille ouverte pour sa taille.
  const pages: Unit[][] = [];
  const open = new Map<number, Unit[]>();
  const pageNumber = new Map<Unit, number>();
  for (const unit of units) {
    let page = open.get(unit.share);
    if (!page || page.length >= unit.share) {
      page = [];
      pages.push(page);
      if (unit.share > 1) open.set(unit.share, page);
    }
    page.push(unit);
    pageNumber.set(unit, pages.indexOf(page) + 1);
  }
  const sheets: Sheet[] = [];
  for (const page of pages) {
    const { width, height, regions } = pageOf(o, page.length);
    const sheet: Sheet = { number: sheets.length + 1, roots: page.map(({ id, sosa }) => ({ id, sosa })), width, height, shapes: [], minPt: Infinity, people: 0 };
    for (const [n, unit] of page.entries()) {
      const drawn = drawUnit(tree, o, x, unit, regions[n]!, headingOf(unit, unit.from ? pageNumber.get(unit.from)! : 0, page.length === 1), (id) => pageNumber.get(known.get(id)!)!);
      if (!drawn) return null;
      for (const shape of drawn.shapes) sheet.shapes.push(shape);
      sheet.minPt = Math.min(sheet.minPt, drawn.min / MM_PER_PT);
      sheet.people += drawn.people;
    }
    footer(sheet, o, x, pages.length);
    sheets.push(sheet);
  }
  return { sheets, minPt: Math.min(...sheets.map((s) => s.minPt)) };
}

export interface Tile {
  x: number;
  y: number;
}
/** Ce que deux feuilles A4 voisines montrent toutes les deux, pour les coller. */
export const OVERLAP = 8;
/** Découpe d'une grande feuille en A4 : dans le sens qui en demande le moins, avec 10 mm de marge. */
export function tilesOf(width: number, height: number): { landscape: boolean; w: number; h: number; tiles: Tile[]; cols: number; rows: number } {
  const cut = (landscape: boolean) => {
    const [w, h] = landscape ? [277, 190] : [190, 277];
    const count = (size: number, tile: number) => Math.max(1, Math.ceil((size - OVERLAP) / (tile - OVERLAP)));
    const [cols, rows] = [count(width, w), count(height, h)];
    const tiles = Array.from({ length: cols * rows }, (_, i) => ({ x: (i % cols) * (w - OVERLAP), y: Math.floor(i / cols) * (h - OVERLAP) }));
    return { landscape, w, h, tiles, cols, rows };
  };
  const [a, b] = [cut(true), cut(false)];
  return a.tiles.length <= b.tiles.length ? a : b;
}
