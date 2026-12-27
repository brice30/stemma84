/**
 * Couples apparentés (implexe), consanguinité, et croisements entre les branches
 * de l'individu principal, calculés sur tout l'arbre d'un coup.
 *
 * Couples apparentés : pour chaque union, tous les chemins indépendants qui mènent
 * les deux conjoints à un ancêtre commun. Deux chemins sont indépendants quand ils
 * n'ont que cet ancêtre en commun : les ancêtres des ancêtres communs ne sont donc
 * pas recomptés. Le coefficient de consanguinité des enfants est la somme, par
 * ancêtre commun et par paire de chemins, de (1/2)^(up + down + 1) × (1 + F de
 * l'ancêtre) ; il est calculé par la récurrence équivalente du coefficient de
 * parenté, qui reste exacte même quand les chemins sont trop nombreux à énumérer.
 *
 * Croisements : une union entre deux personnes toutes deux apparentées par le sang à
 * l'individu principal, mais pas entre elles (un oncle paternel et une cousine de la
 * branche maternelle). Les couples de ses propres ancêtres n'en sont pas.
 *
 * Seule la filiation par le sang compte : les enfants adoptés ou recueillis n'ont pas
 * d'ancêtres par ce lien. Une boucle de filiation (une personne ancêtre d'elle-même,
 * par erreur de saisie) est coupée au lieu de bloquer le calcul.
 *
 * Cache : un état par base ouverte (la vraie, et chaque copie d'un lecteur : rien ne
 * passe de l'une à l'autre). Après une modification, l'arbre est relu et comparé ;
 * seules les personnes dont la filiation a changé, et leurs descendants, sont
 * recalculées (de même pour les fratries dont une date a changé, voir births.ts).
 */
import type { DatabaseSync } from "node:sqlite";
import { parseGedcomDate } from "@stemma84/core";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
/** Chemins énumérés au plus depuis un conjoint, et liens gardés au plus par couple. */
const MAX_PATHS = 20_000;
const MAX_LINKS = 60;

export interface GraphPerson {
  given: string;
  surname: string;
  sex: string;
  /** Jour de naissance (jours depuis 1970) quand la date est complète et sûre. */
  birthDay: number | null;
}
export interface Graph {
  persons: Map<string, GraphPerson>;
  families: Map<string, { p1: string | null; p2: string | null }>;
  /** Parents par le sang (boucles coupées), et la famille dont ils viennent. */
  parents: Map<string, string[]>;
  parentFamily: Map<string, string>;
  /** Enfants par le sang de chaque famille. */
  children: Map<string, string[]>;
  /** Rang : plus grand que celui de tous les ancêtres. */
  rank: Map<string, number>;
  /** Personnes dont un lien de parenté a été coupé parce qu'il faisait une boucle. */
  loops: string[];
}

/** Un lien indépendant : un ancêtre commun ou un couple d'ancêtres, et les deux chemins qui en descendent. */
export interface BloodLink {
  up: number;
  down: number;
  half: boolean;
  ancestors: string[];
  /** De l'ancêtre (exclu) au conjoint (inclus), du haut vers le bas. */
  pathA: string[];
  pathB: string[];
  /** Part de ce lien dans le coefficient. */
  share: number;
}
export interface RelatedCouple {
  familyId: string;
  a: string;
  b: string;
  /** Du plus proche au plus lointain ; le premier donne le nom du lien et les degrés. */
  links: BloodLink[];
  /** Trop de liens : seuls les plus proches sont donnés (le coefficient reste juste). */
  truncated: boolean;
  /** Coefficient de consanguinité des enfants du couple. */
  coefficient: number;
}

export function loadGraph(db: DatabaseSync): Graph {
  const persons: Graph["persons"] = new Map();
  for (const p of db
    .prepare(
      `SELECT p.id, p.sex, n.surname, n.given FROM persons p
       LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL WHERE p.deleted_at IS NULL ORDER BY p.id`,
    )
    .all() as Row[])
    persons.set(String(p.id), { given: str(p.given) ?? "", surname: str(p.surname) ?? "", sex: String(p.sex), birthDay: null });
  for (const e of db.prepare("SELECT person_id, date_gedcom FROM events WHERE type = 'BIRT' AND person_id IS NOT NULL AND date_gedcom IS NOT NULL AND deleted_at IS NULL").all() as Row[]) {
    const p = persons.get(String(e.person_id));
    const d = p && p.birthDay === null ? parseGedcomDate(String(e.date_gedcom)) : null;
    if (d?.qualifier === "exact" && d.precision === "day") p!.birthDay = d.earliest;
  }
  const families: Graph["families"] = new Map();
  const known = (v: unknown) => (v !== null && persons.has(String(v)) ? String(v) : null);
  for (const f of db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL ORDER BY id").all() as Row[])
    families.set(String(f.id), { p1: known(f.partner1_id), p2: known(f.partner2_id) });

  const parentFamily: Graph["parentFamily"] = new Map();
  const children: Graph["children"] = new Map();
  for (const c of db
    .prepare(
      `SELECT family_id, child_id FROM family_children WHERE deleted_at IS NULL AND relation NOT IN ('adopted', 'foster')
       ORDER BY CASE relation WHEN 'biological' THEN 0 WHEN 'unknown' THEN 1 ELSE 2 END, created_at, id`,
    )
    .all() as Row[]) {
    const [f, child] = [String(c.family_id), String(c.child_id)];
    if (!families.has(f) || !persons.has(child) || parentFamily.has(child)) continue;
    parentFamily.set(child, f);
    children.set(f, [...(children.get(f) ?? []), child]);
  }

  // Parcours vers les ancêtres, sans récursion : donne les rangs et coupe les boucles.
  const parents: Graph["parents"] = new Map();
  const rank: Graph["rank"] = new Map();
  const loops: string[] = [];
  const open = new Set<string>();
  for (const start of persons.keys()) {
    const stack = [start];
    while (stack.length) {
      const id = stack[stack.length - 1]!;
      if (rank.has(id)) {
        stack.pop();
        continue;
      }
      if (!open.has(id)) {
        open.add(id);
        const f = families.get(parentFamily.get(id) ?? "");
        const both = [...new Set([f?.p1, f?.p2].filter((x): x is string => Boolean(x)))];
        const safe = both.filter((x) => !open.has(x));
        if (safe.length < both.length) loops.push(id);
        parents.set(id, safe);
        stack.push(...safe.filter((x) => !rank.has(x)));
      } else {
        // Les ancêtres sont faits. Un parent encore ouvert ferait une boucle : il a été empilé avant d'être atteint par un autre chemin.
        const done = parents.get(id)!.filter((x) => rank.has(x));
        if (done.length < parents.get(id)!.length) {
          loops.push(id);
          parents.set(id, done);
        }
        rank.set(id, 1 + Math.max(0, ...done.map((x) => rank.get(x)!)));
        open.delete(id);
        stack.pop();
      }
    }
  }
  return { persons, families, parents, parentFamily, children, rank, loops: [...new Set(loops)] };
}

/** Distance de la personne à chacun de ses ancêtres (elle comprise, à 0). */
export function ancestorDistances(graph: Graph, id: string): Map<string, number> {
  const out = new Map([[id, 0]]);
  // Map garde l'ordre d'insertion : la boucle parcourt aussi ce qu'on y ajoute, niveau par niveau.
  for (const [x, d] of out) for (const p of graph.parents.get(x) ?? []) if (!out.has(p)) out.set(p, d + 1);
  return out;
}

/** Coefficient de parenté φ(a, b), avec mémoire. F d'une personne = φ de ses parents. */
export class Kinships {
  readonly memo = new Map<string, number>();
  graph: Graph;
  constructor(graph: Graph) {
    this.graph = graph;
  }
  phi(a: string, b: string): number {
    if (a === b) return (1 + this.inbreeding(a)) / 2;
    const { rank, parents } = this.graph;
    // On remonte par celui dont le rang est le plus grand : l'autre ne peut pas être son descendant.
    const [x, y] = rank.get(a)! > rank.get(b)! || (rank.get(a) === rank.get(b) && a > b) ? [a, b] : [b, a];
    const key = `${x} ${y}`;
    const seen = this.memo.get(key);
    if (seen !== undefined) return seen;
    let sum = 0;
    for (const p of parents.get(x)!) sum += this.phi(p, y);
    this.memo.set(key, sum / 2);
    return sum / 2;
  }
  inbreeding(id: string): number {
    const [f, m] = this.graph.parents.get(id) ?? [];
    return f && m ? this.phi(f, m) : 0;
  }
}

/** Chemins de la personne jusqu'aux ancêtres voulus (du bas vers le haut, l'ancêtre en dernier). */
function pathsUp(graph: Graph, from: string, targets: Set<string>): { paths: Map<string, string[][]>; truncated: boolean } {
  const paths = new Map<string, string[][]>();
  let count = 0;
  const walk = (path: string[]) => {
    if (count >= MAX_PATHS) return;
    const id = path[path.length - 1]!;
    count++;
    if (targets.has(id)) paths.set(id, [...(paths.get(id) ?? []), path]);
    for (const p of graph.parents.get(id) ?? []) walk([...path, p]);
  };
  walk([from]);
  return { paths, truncated: count >= MAX_PATHS };
}

/** Tous les liens de sang indépendants entre deux personnes ; null si elles n'ont aucun ancêtre commun connu. */
export function bloodLinks(kin: Kinships, a: string, b: string): { links: BloodLink[]; truncated: boolean } | null {
  const { graph } = kin;
  const ofA = ancestorDistances(graph, a);
  const ofB = ancestorDistances(graph, b);
  const common = new Set([...ofA.keys()].filter((id) => ofB.has(id)));
  if (common.size === 0) return null;
  const fromA = pathsUp(graph, a, common);
  const fromB = pathsUp(graph, b, common);
  const links = new Map<string, BloodLink>();
  let truncated = fromA.truncated || fromB.truncated;
  for (const ancestor of common) {
    const f = 1 + kin.inbreeding(ancestor);
    for (const pa of fromA.paths.get(ancestor) ?? []) {
      const own = new Set(pa.slice(0, -1));
      for (const pb of fromB.paths.get(ancestor) ?? []) {
        if (pb.slice(0, -1).some((x) => own.has(x))) continue;
        const [up, down] = [pa.length - 1, pb.length - 1];
        const pathA = pa.slice(0, -1).reverse();
        const pathB = pb.slice(0, -1).reverse();
        const share = 0.5 ** (up + down + 1) * f;
        // Le même chemin par le père et par la mère : un seul lien, par le couple d'ancêtres.
        const key = `${pathA.join(" ")}|${pathB.join(" ")}|${up && down ? "" : ancestor}`;
        const same = links.get(key);
        if (same) {
          same.ancestors.push(ancestor);
          same.share += share;
        } else {
          const half = up > 0 && down > 0 && graph.parentFamily.get(pathA[0]!) !== graph.parentFamily.get(pathB[0]!);
          links.set(key, { up, down, half, ancestors: [ancestor], pathA, pathB, share });
        }
      }
    }
  }
  const sorted = [...links.values()].sort((x, y) => x.up + x.down - y.up - y.down || Math.max(x.up, x.down) - Math.max(y.up, y.down) || y.ancestors.length - x.ancestors.length);
  if (sorted.length > MAX_LINKS) truncated = true;
  for (const l of sorted) l.ancestors.sort((x, y) => Number(graph.persons.get(x)!.sex === "F") - Number(graph.persons.get(y)!.sex === "F"));
  return { links: sorted.slice(0, MAX_LINKS), truncated };
}

export type Branch = "father" | "mother" | "own";
/** Place d'une personne par rapport à l'individu principal. */
export interface RootKinship {
  up: number;
  down: number;
  half: boolean;
  /** Côté du père, de la mère, ou la famille proche (descendants, frères et sœurs et leurs enfants). */
  branch: Branch;
  /** Le grand-parent (ou le parent) par qui passe le lien. */
  via: string | null;
  /** L'ancêtre de l'individu principal de la même génération que la personne, s'il y en a un. */
  peer: string | null;
}
export interface Crossing {
  familyId: string;
  a: string;
  b: string;
  kinA: RootKinship;
  kinB: RootKinship;
}

/** Lien de sang le plus proche entre l'individu principal et une personne. */
export function rootKinship(graph: Graph, rootUp: Map<string, number>, rootId: string, id: string): RootKinship | null {
  let best: { c: string; up: number; down: number } | null = null;
  for (const [c, down] of ancestorDistances(graph, id)) {
    const up = rootUp.get(c);
    if (up !== undefined && (!best || up + down < best.up + best.down || (up + down === best.up + best.down && Math.abs(up - down) < Math.abs(best.up - best.down)))) best = { c, up, down };
  }
  if (!best) return null;
  const { c, up, down } = best;
  /** Du haut vers le bas, sans l'ancêtre. */
  const descend = (from: string): string[] => {
    const path: string[] = [];
    let level = ancestorDistances(graph, from).get(c)!;
    let cursor = from;
    while (level > 0) {
      path.push(cursor);
      level--;
      cursor = graph.parents.get(cursor)!.find((p) => ancestorDistances(graph, p).get(c) === level)!;
    }
    return path.reverse();
  };
  const half = up > 0 && down > 0 && graph.parentFamily.get(descend(rootId)[0]!) !== graph.parentFamily.get(descend(id)[0]!);
  // Le chemin de l'individu principal : lui, son parent, son grand-parent…
  const mine = [...descend(rootId).reverse(), c];
  const parent = mine[1];
  const own = up === 0 || (up === 1 && down > 0);
  const f = graph.families.get(graph.parentFamily.get(rootId) ?? "");
  const father = f && [f.p1, f.p2].find((p) => p && graph.persons.get(p)!.sex === "M");
  const isFather = father ? parent === father : parent === f?.p1;
  return { up, down, half, branch: own ? "own" : isFather ? "father" : "mother", via: own ? null : (mine[2] ?? parent ?? null), peer: up > down && down > 0 ? mine[up - down]! : null };
}

function findCrossings(graph: Graph, related: Map<string, RelatedCouple>, rootId: string): Crossing[] {
  if (!graph.persons.has(rootId)) return [];
  const rootUp = ancestorDistances(graph, rootId);
  const out: Crossing[] = [];
  for (const [familyId, f] of graph.families) {
    if (!f.p1 || !f.p2 || f.p1 === f.p2 || f.p1 === rootId || f.p2 === rootId || related.has(familyId)) continue;
    // Un couple dont descend l'individu principal n'est pas un croisement : c'est sa propre ascendance.
    if ((graph.children.get(familyId) ?? []).some((c) => rootUp.has(c))) continue;
    const kinA = rootKinship(graph, rootUp, rootId, f.p1);
    const kinB = kinA && rootKinship(graph, rootUp, rootId, f.p2);
    if (kinA && kinB) out.push({ familyId, a: f.p1, b: f.p2, kinA, kinB });
  }
  return out.sort((x, y) => x.kinA.up + x.kinA.down + x.kinB.up + x.kinB.down - (y.kinA.up + y.kinA.down + y.kinB.up + y.kinB.down));
}

/** Tout ce qui se déduit de la filiation, gardé d'une demande à l'autre. */
export class Relations {
  graph: Graph;
  kin: Kinships;
  /** Résultat par union (null : pas de lien connu), pour ne refaire que ce qui a changé. */
  #byFamily = new Map<string, RelatedCouple | null>();
  couples = new Map<string, RelatedCouple>();
  /** Unions examinées à la dernière mise à jour (pour les tests et le suivi). */
  recomputed = 0;
  /** Place pour les résultats tirés des naissances (births.ts), par couple de parents. */
  readonly births = new Map<string, { signature: string; groups: string[][] }>();
  #crossings = new Map<string, Crossing[]>();

  constructor(db: DatabaseSync) {
    this.graph = loadGraph(db);
    this.kin = new Kinships(this.graph);
    this.#compute(new Set(this.graph.persons.keys()), new Map());
  }

  refresh(db: DatabaseSync): void {
    const old = this.graph;
    const next = loadGraph(db);
    const changed = new Set<string>();
    for (const [id, list] of next.parents) {
      const before = old.parents.get(id);
      if (!before || before.join(" ") !== list.join(" ") || old.parentFamily.get(id) !== next.parentFamily.get(id)) changed.add(id);
    }
    for (const id of old.persons.keys()) if (!next.persons.has(id)) changed.add(id);
    // Les descendants, dans l'ancien arbre et dans le nouveau.
    const affected = new Set(changed);
    for (const graph of [old, next]) {
      const kids = new Map<string, string[]>();
      for (const [id, list] of graph.parents) for (const p of list) kids.set(p, [...(kids.get(p) ?? []), id]);
      for (const id of affected) for (const c of kids.get(id) ?? []) affected.add(c);
    }
    this.graph = next;
    this.kin.graph = next;
    if (affected.size) for (const key of this.kin.memo.keys()) if (key.split(" ").some((id) => affected.has(id))) this.kin.memo.delete(key);
    this.#compute(affected, old.families);
  }

  #compute(affected: Set<string>, before: Graph["families"]): void {
    this.recomputed = 0;
    this.#crossings.clear();
    for (const id of this.#byFamily.keys()) if (!this.graph.families.has(id)) this.#byFamily.delete(id);
    for (const [id, f] of this.graph.families) {
      const was = before.get(id);
      if (this.#byFamily.has(id) && was && was.p1 === f.p1 && was.p2 === f.p2 && !affected.has(f.p1 ?? "") && !affected.has(f.p2 ?? "")) continue;
      this.recomputed++;
      const found = f.p1 && f.p2 && f.p1 !== f.p2 ? bloodLinks(this.kin, f.p1, f.p2) : null;
      this.#byFamily.set(id, found && { familyId: id, a: f.p1!, b: f.p2!, ...found, coefficient: this.kin.phi(f.p1!, f.p2!) });
    }
    this.couples = new Map([...this.#byFamily].filter((e): e is [string, RelatedCouple] => e[1] !== null));
  }

  crossings(rootId: string): Crossing[] {
    let list = this.#crossings.get(rootId);
    if (!list) this.#crossings.set(rootId, (list = findCrossings(this.graph, this.couples, rootId)));
    return list;
  }
}

const cache = new WeakMap<DatabaseSync, { writes: number; relations: Relations }>();

/** Les liens de cette base, remis à jour si quelque chose y a été écrit depuis la dernière fois. */
export function relations(db: DatabaseSync): Relations {
  // Toutes les écritures passent par cette connexion : ce compteur suffit à savoir si l'arbre a pu changer.
  const writes = Number((db.prepare("SELECT total_changes() AS n").get() as Row).n);
  const known = cache.get(db);
  if (!known) {
    const fresh = new Relations(db);
    cache.set(db, { writes, relations: fresh });
    return fresh;
  }
  if (known.writes !== writes) {
    known.relations.refresh(db);
    known.writes = writes;
  }
  return known.relations;
}
