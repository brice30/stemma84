/** Actes notariés détaillés : lecture, enregistrement, suppression (tables deeds, deed_people, deed_assets). */
import type { DatabaseSync } from "node:sqlite";
import { ASSET_KINDS, DEED_ROLES, DEED_TYPES, deedTotals, longDate, type DeedTotals } from "@stemma84/core";
import { deleteRow, exists, insertRow, updateRow, type Values } from "../tree/write.ts";
import { Invalid, text, type Body } from "../routes/edit.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

export interface DeedPerson {
  id: string;
  name: string | null;
  role: string;
  relation: string | null;
  share: string | null;
  person: { id: string; surname: string; given: string } | null;
}
export interface DeedAsset {
  id: string;
  kind: string;
  description: string | null;
  location: string | null;
  amount: string | null;
  party: string | null;
}
export interface Deed {
  type: string;
  notary: string | null;
  notaryPlace: string | null;
  registered: string | null;
  notes: string | null;
  people: DeedPerson[];
  assets: DeedAsset[];
  totals: DeedTotals;
  /** Enfants que l'arbre donne au défunt, et que l'acte ne nomme pas parmi les héritiers reliés. */
  childrenNotNamed: { id: string; surname: string; given: string }[];
}

const named = (db: DatabaseSync, id: unknown) => {
  if (!id) return null;
  const p = db.prepare("SELECT n.surname, n.given FROM persons p LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL WHERE p.id = ? AND p.deleted_at IS NULL").get(String(id)) as Row | undefined;
  return p ? { id: String(id), surname: str(p.surname) ?? "", given: str(p.given) ?? "" } : null;
};
const HEIRS = ["heir", "legatee", "donee"];

/**
 * Seulement quand un défunt (ou testateur) est relié et que des héritiers sont nommés. Un enfant
 * mort avant l'acte n'y figure pas : il n'est pas signalé.
 */
function childrenNotNamed(db: DatabaseSync, sourceId: string, people: DeedPerson[]) {
  const dead = people.filter((p) => ["deceased", "testator"].includes(p.role) && p.person).map((p) => p.person!.id);
  if (!dead.length || !people.some((p) => HEIRS.includes(p.role))) return [];
  const when = str(db.prepare("SELECT document_date_sort FROM sources WHERE id = ?").get(sourceId)?.document_date_sort);
  const there = new Set(people.map((p) => p.person?.id));
  const died = db.prepare("SELECT MIN(date_sort) AS d FROM events WHERE person_id = ? AND type IN ('DEAT', 'BURI', 'CREM') AND deleted_at IS NULL AND date_sort IS NOT NULL");
  const children = dead.flatMap(
    (id) =>
      db
        .prepare("SELECT c.child_id AS id FROM family_children c JOIN families f ON f.id = c.family_id AND f.deleted_at IS NULL WHERE (f.partner1_id = ?1 OR f.partner2_id = ?1) AND c.deleted_at IS NULL ORDER BY c.position")
        .all(id) as { id: string }[],
  );
  return [...new Set(children.map((c) => c.id))]
    .filter((id) => {
      if (there.has(id)) return false;
      const d = str(died.get(id)?.d);
      return !(d && when && d < when);
    })
    .flatMap((id) => named(db, id) ?? []);
}

const rowOf = (db: DatabaseSync, sourceId: string) => db.prepare("SELECT * FROM deeds WHERE source_id = ? AND deleted_at IS NULL ORDER BY created_at LIMIT 1").get(sourceId) as Row | undefined;
export const hasDeed = (db: DatabaseSync, sourceId: string) => rowOf(db, sourceId) !== undefined;

export function deedOf(db: DatabaseSync, sourceId: string): Deed | null {
  const d = rowOf(db, sourceId);
  if (!d) return null;
  const lines = (table: string) => db.prepare(`SELECT * FROM ${table} WHERE deed_id = ? AND deleted_at IS NULL ORDER BY position`).all(String(d.id)) as Row[];
  const people = lines("deed_people").map((p) => ({ id: String(p.id), name: str(p.name), role: String(p.deed_role), relation: str(p.relation), share: str(p.share), person: named(db, p.person_id) }));
  const assets = lines("deed_assets").map((a) => ({ id: String(a.id), kind: String(a.asset_kind), description: str(a.description), location: str(a.location), amount: str(a.amount), party: str(a.party) }));
  return {
    type: String(d.deed_type),
    notary: str(d.notary),
    notaryPlace: str(d.notary_place),
    registered: str(d.registered),
    notes: str(d.notes),
    people,
    assets,
    totals: deedTotals(assets),
    childrenNotNamed: childrenNotNamed(db, sourceId, people),
  };
}

/** Les actes détaillés où cette personne est nommée, par date, pour sa fiche. */
export function deedsOfPerson(db: DatabaseSync, personId: string) {
  const rows = db
    .prepare(
      `SELECT s.id, s.title, s.document_date_gedcom, d.deed_type, d.notary, p.deed_role, p.relation, p.share FROM deed_people p
       JOIN deeds d ON d.id = p.deed_id AND d.deleted_at IS NULL JOIN sources s ON s.id = d.source_id AND s.deleted_at IS NULL
       WHERE p.person_id = ? AND p.deleted_at IS NULL ORDER BY s.document_date_sort IS NULL, s.document_date_sort, s.title, p.position`,
    )
    .all(personId) as Row[];
  return rows.map((r) => ({ sourceId: String(r.id), title: String(r.title), type: String(r.deed_type), date: longDate(str(r.document_date_gedcom)), notary: str(r.notary), role: String(r.deed_role), relation: str(r.relation), share: str(r.share) }));
}

export interface DeedEntry {
  values: Values;
  people: { id: string | null; values: Values }[];
  assets: { id: string | null; values: Values }[];
}
const oneOf = (v: unknown, list: readonly string[]) => {
  if (typeof v !== "string" || !list.includes(v)) throw new Invalid();
  return v;
};
const linesOf = (v: unknown): Body[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 200 || !v.every((x) => x && typeof x === "object" && !Array.isArray(x))) throw new Invalid();
  return v as Body[];
};
/** Champs d'une ligne ; `id` revient de l'écran, pour garder la ligne dans l'historique. */
const PERSON_FIELDS = ["id", "personId", "name", "role", "relation", "share"];
const ASSET_FIELDS = ["id", "kind", "description", "location", "amount", "party"];
const known = (line: Body, fields: string[]) => {
  if (Object.keys(line).some((k) => !fields.includes(k))) throw new Invalid("deed_line_fields");
};

/** Relit une saisie, sans rien écrire. */
export function readDeed(db: DatabaseSync, body: Body): DeedEntry {
  const people = linesOf(body.people).flatMap((p) => {
    known(p, PERSON_FIELDS);
    const personId = text(p.personId, 100);
    if (personId && !exists(db, "persons", personId)) throw new Invalid("person_not_found");
    const name = text(p.name, 300);
    if (!name && !personId) return [];
    return [{ id: text(p.id, 100), values: { person_id: personId, name, deed_role: oneOf(p.role, DEED_ROLES), relation: text(p.relation, 300), share: text(p.share, 300) } }];
  });
  const assets = linesOf(body.assets).flatMap((a) => {
    known(a, ASSET_FIELDS);
    const values = { description: text(a.description, 4000), location: text(a.location, 300), amount: text(a.amount, 200), party: text(a.party, 300) };
    return Object.values(values).some(Boolean) ? [{ id: text(a.id, 100), values: { asset_kind: oneOf(a.kind, ASSET_KINDS), ...values } }] : [];
  });
  return {
    values: { deed_type: oneOf(body.type, DEED_TYPES), notary: text(body.notary, 300), notary_place: text(body.notaryPlace, 300), registered: text(body.registered, 500), notes: text(body.notes, 20000) },
    people,
    assets,
  };
}

export function saveDeed(db: DatabaseSync, sourceId: string, entry: DeedEntry): string {
  const row = rowOf(db, sourceId);
  const id = row ? String(row.id) : insertRow(db, "deeds", { source_id: sourceId, ...entry.values });
  if (row) updateRow(db, "deeds", id, entry.values);
  for (const [table, lines] of [["deed_people", entry.people], ["deed_assets", entry.assets]] as const) {
    const left = new Set((db.prepare(`SELECT id FROM ${table} WHERE deed_id = ? AND deleted_at IS NULL`).all(id) as { id: string }[]).map((l) => l.id));
    lines.forEach((l, position) => {
      if (l.id && left.delete(l.id)) updateRow(db, table, l.id, { ...l.values, position });
      else insertRow(db, table, { deed_id: id, ...l.values, position });
    });
    for (const gone of left) deleteRow(db, table, gone);
  }
  return id;
}

export function deleteDeed(db: DatabaseSync, sourceId: string): boolean {
  const row = rowOf(db, sourceId);
  if (!row) return false;
  for (const table of ["deed_people", "deed_assets"])
    for (const l of db.prepare(`SELECT id FROM ${table} WHERE deed_id = ? AND deleted_at IS NULL`).all(String(row.id))) deleteRow(db, table, String(l.id));
  return deleteRow(db, "deeds", String(row.id));
}

/** Une fiche supprimée : l'acte garde le nom, sans fiche. */
export function forgetInDeeds(db: DatabaseSync, personId: string): void {
  const p = named(db, personId);
  for (const l of db.prepare("SELECT id, name FROM deed_people WHERE person_id = ? AND deleted_at IS NULL").all(personId) as Row[])
    updateRow(db, "deed_people", String(l.id), { person_id: null, name: str(l.name) ?? ([p?.given, p?.surname].filter(Boolean).join(" ") || "?") });
}
