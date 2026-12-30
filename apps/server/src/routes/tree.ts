/**
 * Arbre autour d'une personne, pour l'écran « Arbre » :
 *
 *   GET /api/tree?id=…&up=3
 *
 * Renvoie la personne centrale, ses ancêtres sur `up` générations (1 à 15),
 * ses frères et sœurs, ses unions avec le conjoint, la date du mariage et les
 * enfants. Sans `id`, l'arbre part de la personne de référence (Sosa 1), sinon de la première personne
 * de la liste ; `{ rootId: null }` si l'arbre est vide.
 *
 *   GET /api/tree/print?id=…&down=1
 *
 * Le même arbre pour l'imprimer : tous les ancêtres connus, dates et lieux
 * de naissance et de décès, et qui est vivant ou privé, pour pouvoir le masquer.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { longDate, placeShortLabel, shortYear } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { BIRTH, DEATH, UNION } from "../persons/record.ts";
import { ancestorsOfThePast, livingPersonIds } from "../privacy/living.ts";
import { readPreferences } from "./preferences.ts";

export interface TreePerson {
  id: string;
  surname: string;
  given: string;
  sex: string;
  /** Date de naissance (ou de baptême) écrite en entier : « 12 mars 1825 ». */
  birth: string | null;
  death: string | null;
  /** Années seules, pour les petites cartes et l'éventail (« 1793 » pour « 13 frimaire an II »). */
  birthYear: string | null;
  deathYear: string | null;
  portraitId: string | null;
  /** Ses parents sont connus : l'arbre peut monter plus haut. */
  hasParents: boolean;
}

export interface TreeCouple {
  familyId: string;
  fatherId: string | null;
  motherId: string | null;
  /** « 12 mai 1850 · Villeneuve-Exemple », ou null. */
  marriage: string | null;
}

export interface TreeUnion {
  familyId: string;
  partnerId: string | null;
  marriage: string | null;
  children: string[];
}

export interface Tree {
  rootId: string | null;
  /** L'individu principal (Sosa 1) choisi dans les préférences, s'il existe encore. */
  mainId: string | null;
  people: Record<string, TreePerson>;
  /** Le couple des parents de chaque personne affichée qui en a. */
  parents: Record<string, TreeCouple>;
  siblings: string[];
  unions: TreeUnion[];
  /**
   * Autres unions des ancêtres (premier ou second mariage, en dehors du couple
   * qui mène à la personne centrale), dans l'ordre des mariages.
   */
  otherUnions: Record<string, { familyId: string; partnerId: string; marriage: string | null }[]>;
  /** Unions des descendants (enfants, petits-enfants…), quand on demande plus d'une génération vers le bas. */
  descendants: Record<string, TreeUnion[]>;
}

type Row = Record<string, unknown>;
/** Générations d'ancêtres au plus. */
export const MAX_UP = 15;
/** À l'impression, l'arbre se découpe par branche : on remonte aussi loin que connu. */
const PRINT_UP = 100;
/** Générations de descendants au plus, et nombre de personnes au plus dans la descendance. */
export const MAX_DOWN = 10;
const MAX_DESCENDANTS = 3000;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Première date trouvée parmi les types donnés, dans l'ordre (naissance avant baptême) ; écrite en entier, ou l'année seule. */
function mainDate(db: DatabaseSync, personId: string, types: string[], year = false): string | null {
  const rows = db
    .prepare(`SELECT type, date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL AND date_gedcom IS NOT NULL AND type IN (${types.map(() => "?").join(",")})`)
    .all(personId, ...types) as Row[];
  for (const type of types) {
    const e = rows.find((r) => r.type === type);
    if (e) return year ? shortYear(String(e.date_gedcom)) : longDate(String(e.date_gedcom), false);
  }
  return null;
}

/** Date (GEDCOM) et commune (« La Cluse (05) ») trouvées parmi les types donnés, dans l'ordre. */
function dateAndPlace(db: DatabaseSync, personId: string, types: string[]): { date: string | null; place: string | null } {
  const rows = db
    .prepare(
      `SELECT e.type, e.date_gedcom, p.name, p.department_code, p.country FROM events e LEFT JOIN places p ON p.id = e.place_id
       WHERE e.person_id = ? AND e.deleted_at IS NULL AND e.type IN (${types.map(() => "?").join(",")})`,
    )
    .all(personId, ...types) as Row[];
  const first = (column: string) => types.flatMap((type) => rows.filter((r) => r.type === type && r[column])).at(0);
  const at = first("name");
  return {
    date: str(first("date_gedcom")?.date_gedcom),
    place: at ? placeShortLabel({ name: String(at.name), departmentCode: str(at.department_code) ?? undefined, country: str(at.country) ?? undefined }) : null,
  };
}

/** La famille où la personne est enfant : de préférence la filiation biologique. */
export function parentFamily(db: DatabaseSync, childId: string): string | null {
  const row = db
    .prepare(
      `SELECT fc.family_id FROM family_children fc JOIN families f ON f.id = fc.family_id AND f.deleted_at IS NULL
       WHERE fc.child_id = ? AND fc.deleted_at IS NULL
       ORDER BY CASE fc.relation WHEN 'biological' THEN 0 WHEN 'unknown' THEN 1 ELSE 2 END, fc.created_at LIMIT 1`,
    )
    .get(childId) as Row | undefined;
  return row ? String(row.family_id) : null;
}

function marriageOf(db: DatabaseSync, familyId: string): { text: string | null; sort: string } {
  const rows = db
    .prepare(
      `SELECT e.type, e.date_gedcom, e.date_sort, p.name FROM events e LEFT JOIN places p ON p.id = e.place_id
       WHERE e.family_id = ? AND e.deleted_at IS NULL AND e.type IN (${UNION.map(() => "?").join(",")})`,
    )
    .all(familyId, ...UNION) as Row[];
  for (const type of UNION) {
    const e = rows.find((r) => r.type === type);
    if (e) {
      const text = [longDate(str(e.date_gedcom), false), str(e.name)].filter(Boolean).join(" · ");
      return { text: text || null, sort: str(e.date_sort) ?? "9999" };
    }
  }
  return { text: null, sort: "9999" };
}

/** Le père et la mère d'un couple, d'après le sexe des deux membres (sinon dans l'ordre enregistré). */
export function couple(db: DatabaseSync, familyId: string): TreeCouple {
  const f = db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ?").get(familyId) as Row;
  const ids = [str(f.partner1_id), str(f.partner2_id)].filter((id): id is string => Boolean(id) && alive(db, id!));
  const sexes = ids.map((id) => String((db.prepare("SELECT sex FROM persons WHERE id = ?").get(id) as Row).sex));
  let fatherId: string | null = null;
  let motherId: string | null = null;
  ids.forEach((id, i) => {
    if (sexes[i] === "F" && !motherId) motherId = id;
    else if (sexes[i] === "M" && !fatherId) fatherId = id;
  });
  for (const id of ids) {
    if (id === fatherId || id === motherId) continue;
    if (!fatherId) fatherId = id;
    else if (!motherId) motherId = id;
  }
  return { familyId, fatherId, motherId, marriage: marriageOf(db, familyId).text };
}

function alive(db: DatabaseSync, personId: string): boolean {
  return Boolean(db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(personId));
}

function birthSort(db: DatabaseSync, personId: string): string {
  const row = db
    .prepare(`SELECT MIN(date_sort) AS d FROM events WHERE person_id = ? AND deleted_at IS NULL AND type IN (${BIRTH.map(() => "?").join(",")})`)
    .get(personId, ...BIRTH) as Row;
  return str(row.d) ?? "9999";
}

export function treePerson(db: DatabaseSync, id: string): TreePerson {
  const p = db
    .prepare(
      `SELECT p.id, p.sex, p.portrait_media_id, n.surname, n.given FROM persons p
       LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL WHERE p.id = ?`,
    )
    .get(id) as Row;
  return {
    id,
    surname: str(p.surname) ?? "",
    given: str(p.given) ?? "",
    sex: String(p.sex),
    birth: mainDate(db, id, BIRTH),
    death: mainDate(db, id, DEATH),
    birthYear: mainDate(db, id, BIRTH, true),
    deathYear: mainDate(db, id, DEATH, true),
    portraitId: str(p.portrait_media_id),
    hasParents: parentFamily(db, id) !== null,
  };
}

/** L'individu principal (Sosa 1) choisi dans les préférences, sinon la première personne de la liste. */
export function defaultRoot(db: DatabaseSync, rootPersonId: string | null): string | null {
  if (rootPersonId && alive(db, rootPersonId)) return rootPersonId;
  const row = (db.prepare("SELECT id FROM persons WHERE sosa = 1 AND deleted_at IS NULL LIMIT 1").get() ??
    db
      .prepare(
        `SELECT p.id FROM persons p LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
         WHERE p.deleted_at IS NULL ORDER BY n.surname COLLATE NOCASE, n.given COLLATE NOCASE LIMIT 1`,
      )
      .get()) as Row | undefined;
  return row ? String(row.id) : null;
}

/** Unions d'une personne : conjoint, mariage, enfants (par date de naissance) ; dans l'ordre des mariages. */
function unionsOf(db: DatabaseSync, personId: string): TreeUnion[] {
  const families = db
    .prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL AND (partner1_id = ? OR partner2_id = ?)")
    .all(personId, personId) as Row[];
  return families
    .map((f) => {
      const familyId = String(f.id);
      const other = str(f.partner1_id) === personId ? str(f.partner2_id) : str(f.partner1_id);
      const partnerId = other && alive(db, other) ? other : null;
      const marriage = marriageOf(db, familyId);
      const children = (
        db
          .prepare(
            `SELECT fc.child_id FROM family_children fc JOIN persons p ON p.id = fc.child_id AND p.deleted_at IS NULL
             WHERE fc.family_id = ? AND fc.deleted_at IS NULL`,
          )
          .all(familyId) as Row[]
      )
        .map((r) => String(r.child_id))
        .sort((a, b) => birthSort(db, a).localeCompare(birthSort(db, b)));
      return { familyId, partnerId, marriage: marriage.text, children, sort: marriage.sort };
    })
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .map(({ sort: _sort, ...u }) => u);
}

export function buildTree(db: DatabaseSync, rootId: string, up: number, down = 1): Tree {
  const people: Record<string, TreePerson> = {};
  const parents: Record<string, TreeCouple> = {};
  const add = (id: string | null) => {
    if (id && !people[id]) people[id] = treePerson(db, id);
  };
  add(rootId);

  // Ancêtres, génération par génération ; une personne déjà vue (implexe) n'est pas remontée deux fois.
  let generation = [rootId];
  for (let g = 0; g < up; g++) {
    const next: string[] = [];
    for (const id of generation) {
      if (parents[id]) continue;
      const familyId = parentFamily(db, id);
      if (!familyId) continue;
      const c = couple(db, familyId);
      parents[id] = c;
      for (const pid of [c.fatherId, c.motherId]) {
        if (pid) {
          add(pid);
          next.push(pid);
        }
      }
    }
    generation = next;
  }

  // Frères et sœurs : les autres enfants du couple des parents.
  const siblings: string[] = [];
  const rootParents = parents[rootId];
  if (rootParents) {
    const rows = db
      .prepare(
        `SELECT fc.child_id FROM family_children fc JOIN persons p ON p.id = fc.child_id AND p.deleted_at IS NULL
         WHERE fc.family_id = ? AND fc.deleted_at IS NULL AND fc.child_id <> ?`,
      )
      .all(rootParents.familyId, rootId) as Row[];
    for (const r of rows.map((x) => String(x.child_id)).sort((a, b) => birthSort(db, a).localeCompare(birthSort(db, b)))) {
      add(r);
      siblings.push(r);
    }
  }

  // Unions : conjoint, mariage, enfants ; dans l'ordre des mariages.
  const unions = unionsOf(db, rootId);
  unions.forEach((u) => {
    add(u.partnerId);
    u.children.forEach(add);
  });

  // Descendants : les unions des enfants, petits-enfants… sur `down` générations.
  const descendants: Tree["descendants"] = {};
  let level = unions.flatMap((u) => u.children);
  const seen = new Set([rootId, ...level]);
  for (let g = 1; g < down && level.length > 0 && seen.size < MAX_DESCENDANTS; g++) {
    const next: string[] = [];
    for (const id of level) {
      const list = unionsOf(db, id);
      if (list.length === 0) continue;
      descendants[id] = list;
      for (const u of list) {
        add(u.partnerId);
        for (const c of u.children) {
          add(c);
          // Un descendant déjà placé (mariage entre cousins) n'est pas redessiné une seconde fois.
          if (!seen.has(c)) next.push(c);
          seen.add(c);
        }
      }
    }
    level = next;
  }

  // Autres unions des ancêtres : le grand-père remarié, la première épouse…
  const otherUnions: Tree["otherUnions"] = {};
  const coupleFamilies = new Set(Object.values(parents).map((c) => c.familyId));
  const familiesOf = db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL AND (partner1_id = ? OR partner2_id = ?)");
  for (const c of Object.values(parents)) {
    for (const ancestor of [c.fatherId, c.motherId]) {
      if (!ancestor || otherUnions[ancestor]) continue;
      const list = (familiesOf.all(ancestor, ancestor) as Row[])
        .filter((f) => !coupleFamilies.has(String(f.id)))
        .map((f) => {
          const other = str(f.partner1_id) === ancestor ? str(f.partner2_id) : str(f.partner1_id);
          const marriage = marriageOf(db, String(f.id));
          return { familyId: String(f.id), partnerId: other && alive(db, other) ? other : null, marriage: marriage.text, sort: marriage.sort };
        })
        .filter((u): u is typeof u & { partnerId: string } => u.partnerId !== null)
        .sort((a, b) => a.sort.localeCompare(b.sort));
      if (list.length > 0) {
        list.forEach((u) => add(u.partnerId));
        otherUnions[ancestor] = list.map(({ sort: _sort, ...u }) => u);
      }
    }
  }

  return { rootId, mainId: null, people, parents, siblings, unions, otherUnions, descendants };
}

export const treeRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Querystring: { id?: string; up?: string; down?: string } }>("/", async (request, reply) => {
      const db = store.db;
      const up = Math.min(MAX_UP, Math.max(1, Number.parseInt(request.query.up ?? "3", 10) || 3));
      const down = Math.min(MAX_DOWN, Math.max(1, Number.parseInt(request.query.down ?? "1", 10) || 1));
      const main = readPreferences(store).general.rootPersonId;
      const mainId = main && alive(db, main) ? main : null;
      const rootId = request.query.id ?? defaultRoot(db, mainId);
      if (!rootId) return { rootId: null, mainId, people: {}, parents: {}, siblings: [], unions: [], otherUnions: {}, descendants: {} } satisfies Tree;
      if (!alive(db, rootId)) return reply.code(404).send({ error: "not_found" });
      return { ...buildTree(db, rootId, up, down), mainId };
    });

    app.get<{ Querystring: { id?: string; down?: string } }>("/print", async (request, reply) => {
      const db = store.db;
      const id = request.query.id;
      if (!id || !alive(db, id)) return reply.code(404).send({ error: "not_found" });
      const down = Math.min(MAX_DOWN, Math.max(1, Number.parseInt(request.query.down ?? "1", 10) || 1));
      const tree = buildTree(db, id, PRINT_UP, down);
      const living = livingPersonIds(db);
      for (const p of ancestorsOfThePast(db, tree.parents)) living.delete(p);
      const isPrivate = db.prepare("SELECT 1 FROM persons WHERE id = ? AND is_private = 1");
      const masked: Record<string, "living" | "private"> = {};
      const details: Record<string, { birth: { date: string | null; place: string | null }; death: { date: string | null; place: string | null } }> = {};
      for (const p of Object.keys(tree.people)) {
        if (living.has(p)) masked[p] = "living";
        else if (isPrivate.get(p)) masked[p] = "private";
        details[p] = { birth: dateAndPlace(db, p, BIRTH), death: dateAndPlace(db, p, DEATH) };
      }
      return { ...tree, mainId: null, masked, details };
    });
  };
