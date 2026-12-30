/**
 * Lien de parenté entre deux personnes et frise chronologique d'une personne,
 * pour les vues « Parenté » et « Frise » de l'écran Arbre :
 *
 *   GET /api/tree/kinship?a=…&b=…
 *   GET /api/tree/timeline?id=…&history=1
 *
 * Parenté : on cherche l'ancêtre commun le plus proche (en remontant par la
 * filiation de préférence biologique). Le client nomme le lien d'après le
 * nombre de générations de chaque côté (père, oncle, cousin germain…) et le
 * degré civil (somme des deux). Sans ancêtre commun, on cherche un chemin
 * par les unions (lien par alliance : beau-frère, belle-mère…).
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { factDuring, longDate, type HistoryFact } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { historyOf, localFacts, peopleArea } from "../persons/history.ts";
import { BIRTH, DEATH } from "../persons/record.ts";
import { couple, parentFamily, treePerson, type TreePerson } from "./tree.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
/** Générations remontées au plus pour chercher un ancêtre commun. */
const MAX_DEPTH = 40;
/** Pas au plus d'un chemin par alliance. */
const MAX_STEPS = 12;

export type Link = "parent" | "child" | "spouse";

export interface Kinship {
  kind: "same" | "blood" | "spouse" | "alliance" | "none";
  /** Générations de A jusqu'à l'ancêtre commun, et de B jusqu'à lui. */
  up: number;
  down: number;
  /** Frères et sœurs, oncles… par un seul des deux parents. */
  half: boolean;
  /** Ancêtre(s) commun(s) : un seul, ou le couple. */
  ancestors: string[];
  /** De A jusqu'à l'ancêtre commun (exclu), et de B jusqu'à lui (exclu). */
  pathA: string[];
  pathB: string[];
  /** Lien par alliance : chaque pas depuis A, jusqu'à B. */
  chain: { id: string; link: Link | null }[];
  people: Record<string, TreePerson>;
}

interface Up {
  d: number;
  /** La personne juste en dessous sur le chemin, et la famille par laquelle on est monté. */
  below: string | null;
  familyId: string | null;
}

function parentsOf(db: DatabaseSync, id: string): { familyId: string; ids: string[] } | null {
  const familyId = parentFamily(db, id);
  if (!familyId) return null;
  const c = couple(db, familyId);
  return { familyId, ids: [c.fatherId, c.motherId].filter((x): x is string => Boolean(x)) };
}

function ancestors(db: DatabaseSync, start: string): Map<string, Up> {
  const seen = new Map<string, Up>([[start, { d: 0, below: null, familyId: null }]]);
  let level = [start];
  for (let d = 1; d <= MAX_DEPTH && level.length > 0; d++) {
    const next: string[] = [];
    for (const id of level) {
      const p = parentsOf(db, id);
      if (!p) continue;
      for (const pid of p.ids) {
        if (seen.has(pid)) continue;
        seen.set(pid, { d, below: id, familyId: p.familyId });
        next.push(pid);
      }
    }
    level = next;
  }
  return seen;
}

/** De l'ancêtre (exclu) jusqu'à la personne de départ (incluse), du haut vers le bas. */
function pathDown(map: Map<string, Up>, ancestor: string): string[] {
  const path: string[] = [];
  let cursor = map.get(ancestor)?.below ?? null;
  while (cursor) {
    path.push(cursor);
    cursor = map.get(cursor)?.below ?? null;
  }
  return path;
}

/** Voisins d'une personne : parents, enfants, conjoints. */
function neighbours(db: DatabaseSync, id: string): { id: string; link: Link }[] {
  const out: { id: string; link: Link }[] = [];
  const p = parentsOf(db, id);
  p?.ids.forEach((x) => out.push({ id: x, link: "parent" }));
  const families = db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL AND (partner1_id = ? OR partner2_id = ?)").all(id, id) as Row[];
  for (const f of families) {
    const other = str(f.partner1_id) === id ? str(f.partner2_id) : str(f.partner1_id);
    if (other) out.push({ id: other, link: "spouse" });
    const children = db
      .prepare("SELECT child_id FROM family_children WHERE family_id = ? AND deleted_at IS NULL")
      .all(String(f.id)) as Row[];
    children.forEach((c) => out.push({ id: String(c.child_id), link: "child" }));
  }
  const alive = db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL");
  return out.filter((n) => alive.get(n.id));
}

export function kinship(db: DatabaseSync, a: string, b: string): Kinship {
  const result: Kinship = { kind: "none", up: 0, down: 0, half: false, ancestors: [], pathA: [], pathB: [], chain: [], people: {} };
  const add = (id: string) => {
    if (!result.people[id]) result.people[id] = treePerson(db, id);
  };
  add(a);
  add(b);
  if (a === b) return { ...result, kind: "same" };

  const fromA = ancestors(db, a);
  const fromB = ancestors(db, b);
  let best: { id: string; dA: number; dB: number } | null = null;
  for (const [id, ua] of fromA) {
    const ub = fromB.get(id);
    if (!ub) continue;
    const score = ua.d + ub.d;
    if (!best || score < best.dA + best.dB || (score === best.dA + best.dB && Math.abs(ua.d - ub.d) < Math.abs(best.dA - best.dB))) best = { id, dA: ua.d, dB: ub.d };
  }
  if (best) {
    // Les autres ancêtres communs au même niveau : en général le conjoint (le couple d'ancêtres).
    const ancestorsAtLevel = [...fromA].filter(([id, ua]) => ua.d === best!.dA && fromB.get(id)?.d === best!.dB).map(([id]) => id);
    const viaA = fromA.get(best.id)!;
    const viaB = fromB.get(best.id)!;
    result.kind = "blood";
    result.up = best.dA;
    result.down = best.dB;
    // Demi : chacun descend de l'ancêtre par une union différente.
    result.half = best.dA > 0 && best.dB > 0 && viaA.familyId !== viaB.familyId;
    result.ancestors = result.half ? [best.id] : ancestorsAtLevel.slice(0, 2);
    // Du haut vers le bas, sans l'ancêtre : pathA[0] est juste sous lui, le dernier est A.
    result.pathA = pathDown(fromA, best.id);
    result.pathB = pathDown(fromB, best.id);
    if (best.dA === 0) result.pathA = [];
    if (best.dB === 0) result.pathB = [];
    [...result.ancestors, ...result.pathA, ...result.pathB].forEach(add);
    return result;
  }

  // Sans ancêtre commun : chemin le plus court par les filiations et les unions.
  const previous = new Map<string, { from: string; link: Link } | null>([[a, null]]);
  let level = [a];
  for (let step = 0; step < MAX_STEPS && level.length > 0 && !previous.has(b); step++) {
    const next: string[] = [];
    for (const id of level) {
      for (const n of neighbours(db, id)) {
        if (previous.has(n.id)) continue;
        previous.set(n.id, { from: id, link: n.link });
        next.push(n.id);
      }
    }
    level = next;
  }
  if (!previous.has(b)) return result;
  const chain: Kinship["chain"] = [];
  let cursor: string | undefined = b;
  while (cursor) {
    const p = previous.get(cursor);
    chain.unshift({ id: cursor, link: p?.link ?? null });
    cursor = p?.from;
  }
  chain.forEach((c) => add(c.id));
  return { ...result, kind: chain.length === 2 && chain[1]!.link === "spouse" ? "spouse" : "alliance", chain };
}

// ---------------------------------------------------------------------------

export interface TimelineItem {
  id: string;
  type: string;
  label: string | null;
  date: string | null;
  dateText: string | null;
  sort: string | null;
  place: string | null;
  /** Qui : la personne elle-même ou un proche, et le lien. */
  personId: string;
  relation: "self" | "father" | "mother" | "spouse" | "child" | "sibling" | "couple";
}

export function timeline(db: DatabaseSync, id: string): { person: TreePerson; items: TimelineItem[]; people: Record<string, TreePerson> } {
  const people: Record<string, TreePerson> = {};
  const add = (pid: string) => {
    if (!people[pid]) people[pid] = treePerson(db, pid);
  };
  add(id);
  const items: TimelineItem[] = [];
  const eventsOf = (column: "person_id" | "family_id", owner: string, types: string[] | null, personId: string, relation: TimelineItem["relation"]) => {
    const rows = db
      .prepare(
        `SELECT e.id, e.type, e.label, e.date_gedcom, e.date_sort, pl.name FROM events e LEFT JOIN places pl ON pl.id = e.place_id
         WHERE e.${column} = ? AND e.deleted_at IS NULL ${types ? `AND e.type IN (${types.map(() => "?").join(",")})` : ""}`,
      )
      .all(owner, ...(types ?? [])) as Row[];
    for (const e of rows) {
      items.push({
        id: String(e.id),
        type: String(e.type),
        label: str(e.label),
        date: str(e.date_gedcom),
        dateText: e.date_gedcom ? longDate(String(e.date_gedcom), false) : null,
        sort: str(e.date_sort),
        place: str(e.name),
        personId,
        relation,
      });
    }
  };
  eventsOf("person_id", id, null, id, "self");
  const lifeOf = items.filter((i) => i.relation === "self");
  const birth = lifeOf.filter((i) => BIRTH.includes(i.type) && i.sort).map((i) => i.sort!).sort()[0] ?? null;
  const death = lifeOf.filter((i) => DEATH.includes(i.type) && i.sort).map((i) => i.sort!).sort()[0] ?? null;

  // Parents : leur décès ; frères et sœurs : leur naissance.
  const parentsFamily = parentFamily(db, id);
  if (parentsFamily) {
    const c = couple(db, parentsFamily);
    for (const [pid, relation] of [[c.fatherId, "father"], [c.motherId, "mother"]] as const) {
      if (!pid) continue;
      add(pid);
      eventsOf("person_id", pid, DEATH, pid, relation);
    }
    const siblings = db.prepare("SELECT child_id FROM family_children WHERE family_id = ? AND deleted_at IS NULL AND child_id <> ?").all(parentsFamily, id) as Row[];
    for (const s of siblings) {
      const sid = String(s.child_id);
      add(sid);
      eventsOf("person_id", sid, ["BIRT", "DEAT"], sid, "sibling");
    }
  }
  // Unions : événements du couple, décès du conjoint, naissance et décès des enfants.
  const families = db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL AND (partner1_id = ? OR partner2_id = ?)").all(id, id) as Row[];
  for (const f of families) {
    const familyId = String(f.id);
    const other = str(f.partner1_id) === id ? str(f.partner2_id) : str(f.partner1_id);
    eventsOf("family_id", familyId, null, other ?? id, "couple");
    if (other) {
      add(other);
      eventsOf("person_id", other, DEATH, other, "spouse");
    }
    const children = db.prepare("SELECT child_id FROM family_children WHERE family_id = ? AND deleted_at IS NULL").all(familyId) as Row[];
    for (const ch of children) {
      const cid = String(ch.child_id);
      add(cid);
      eventsOf("person_id", cid, ["BIRT", "BAPM", "DEAT"], cid, "child");
    }
  }
  // Les proches : seulement pendant la vie de la personne, quand on la connaît.
  const kept = items.filter(
    (i) => i.relation === "self" || i.relation === "couple" || !i.sort || ((!birth || i.sort >= birth) && (!death || i.sort <= death)),
  );
  kept.sort((x, y) => (x.sort ?? "9999").localeCompare(y.sort ?? "9999"));
  return { person: people[id]!, items: kept, people };
}

/**
 * Ce qui se passe pendant la vie de la personne, là où elle a vécu : de sa naissance à son décès,
 * à défaut de sa première trace à la dernière de la frise (la naissance d'un enfant, la mort du
 * conjoint), sans dépasser cent ans ; jusqu'à aujourd'hui pour qui est né il y a moins d'un siècle.
 */
function historyDuring(db: DatabaseSync, id: string, items: TimelineItem[]): HistoryFact[] {
  const own = items.filter((i) => i.sort && (i.relation === "self" || i.relation === "couple"));
  const dates = (types: string[]) => own.filter((i) => i.relation === "self" && types.includes(i.type)).map((i) => i.sort!).sort();
  const all = own.map((i) => i.sort!).sort();
  const from = dates(BIRTH)[0] ?? all[0];
  if (!from) return [];
  const limit = `${Number(from.slice(0, 4)) + 100}`;
  const today = new Date().toISOString().slice(0, 10);
  const last = items.map((i) => i.sort ?? "").filter((s) => s < limit).sort().at(-1);
  const to = dates(DEATH)[0] ?? (limit > today ? today : last && last > from ? last : from);
  return historyOf(peopleArea(db, [id]), localFacts(db)).filter((f) => factDuring(f, from, to));
}

export const kinshipRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const alive = (id: string) => Boolean(store.db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(id));
    app.get<{ Querystring: { a?: string; b?: string } }>("/kinship", async (request, reply) => {
      const { a, b } = request.query;
      if (!a || !b || !alive(a) || !alive(b)) return reply.code(404).send({ error: "not_found" });
      return kinship(store.db, a, b);
    });
    app.get<{ Querystring: { id?: string; history?: string } }>("/timeline", async (request, reply) => {
      const id = request.query.id;
      if (!id || !alive(id)) return reply.code(404).send({ error: "not_found" });
      const answer = timeline(store.db, id);
      return request.query.history === "1" ? { ...answer, history: historyDuring(store.db, id, answer.items) } : answer;
    });
  };
