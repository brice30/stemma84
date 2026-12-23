/**
 * Aperçu d'une proposition de l'IA : ce que l'accepter changerait dans l'arbre,
 * sans rien enregistrer.
 *
 * La proposition est jouée « à blanc » : le même appel de l'API que
 * l'acceptation, avec la session de la personne qui regarde, mais sur une copie
 * de la base en mémoire (memoryCopy). Les lignes que l'appel a écrites dans le
 * journal des changements de la copie disent exactement ce qui changerait,
 * changements automatiques compris (titre d'une source recalculé, lieu créé…).
 * Chacune est comparée à la vraie base : avant, après. La copie est ensuite
 * jetée ; la vraie base et les fichiers ne sont pas touchés (le renommage des
 * images est sauté pendant l'essai, voir app.ts).
 *
 * Deux opérations écrivent un fichier d'image et ne sont pas jouées à blanc :
 * attach_media et reuse_image. Leur aperçu dit seulement où l'image serait
 * rangée ; l'image elle-même se voit sur la carte de la proposition.
 */
import type { DatabaseSync } from "node:sqlite";

/** Une personne, un lieu, une source… désigné par son nom ; un événement, par son type et sa personne. */
export interface Ref {
  name: string;
  eventType?: string;
  eventLabel?: string | null;
}

export interface FieldChange {
  column: string;
  before: unknown;
  after: unknown;
  /** Pour une colonne qui désigne une autre ligne (person_id, place_id…). */
  beforeRef?: Ref | null;
  afterRef?: Ref | null;
}

export interface RowChange {
  table: string;
  id: string;
  kind: "create" | "update" | "delete";
  subject: Ref;
  fields: FieldChange[];
}

/** Colonnes techniques, jamais montrées. */
const HIDDEN = new Set(["id", "created_at", "updated_at", "version", "deleted_at", "date_sort", "document_date_sort", "sha256", "size_bytes", "title_original", "folded", "annotations"]);
/** Tables de cuisine interne (dictionnaire des prénoms et métiers…), jamais montrées. */
const HIDDEN_TABLES = new Set(["dictionary_entries", "gedcom_extras"]);
/** Colonnes qui désignent une autre ligne, et la table de cette ligne. */
const REFS: Record<string, string> = {
  person_id: "persons",
  partner1_id: "persons",
  partner2_id: "persons",
  child_id: "persons",
  family_id: "families",
  event_id: "events",
  place_id: "places",
  merged_into_id: "places",
  source_id: "sources",
  result_source_id: "sources",
  repository_id: "repositories",
  media_id: "media",
  portrait_media_id: "media",
};

type Row = Record<string, unknown>;
const get = (db: DatabaseSync, table: string, id: string): Row | undefined => db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as Row | undefined;
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const short = (v: unknown, n = 80) => {
  const s = str(v).replace(/\s+/g, " ").trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};

function personName(db: DatabaseSync, id: unknown): string {
  if (!id) return "";
  const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position LIMIT 1").get(String(id)) as Row | undefined;
  return n ? `${str(n.given)} ${str(n.surname)}`.trim() || "?" : "?";
}

function familyName(db: DatabaseSync, id: unknown): string {
  const f = id ? get(db, "families", String(id)) : undefined;
  if (!f) return "?";
  return [f.partner1_id, f.partner2_id].filter(Boolean).map((p) => personName(db, p)).join(" & ") || "?";
}

/** Comment désigner la ligne `id` de `table` (lue dans `db`). */
export function describe(db: DatabaseSync, table: string, id: string): Ref {
  const r = get(db, table, id);
  if (!r) return { name: "?" };
  switch (table) {
    case "persons":
      return { name: personName(db, id) };
    case "person_names":
      return { name: `${str(r.given)} ${str(r.surname)}`.trim() || personName(db, r.person_id) };
    case "families":
      return { name: familyName(db, id) };
    case "family_children":
      return { name: `${personName(db, r.child_id)} (${familyName(db, r.family_id)})` };
    case "events":
      return { name: r.person_id ? personName(db, r.person_id) : familyName(db, r.family_id), eventType: str(r.type), eventLabel: (r.label as string | null) ?? null };
    case "event_participants":
      return { name: personName(db, r.person_id) };
    case "citations": {
      const source = r.source_id ? get(db, "sources", String(r.source_id)) : undefined;
      return { name: short(source?.title) || "?" };
    }
    case "sources":
      return { name: short(r.title) || "?" };
    case "notes":
      return { name: short(r.title) || short(r.text, 60) || "?" };
    case "places": {
      const dep = str(r.department_code);
      return { name: dep ? `${str(r.name)} (${dep})` : str(r.name) };
    }
    case "repositories":
      return { name: str(r.name) };
    case "media":
      return { name: str(r.original_name) || str(r.path) };
    case "research_tasks":
      return { name: r.person_id ? personName(db, r.person_id) : r.family_id ? familyName(db, r.family_id) : "?" };
    case "corrections":
      return { name: short(r.problem, 60) };
    default:
      return { name: id };
  }
}

const same = (a: unknown, b: unknown) => str(a) === str(b);

/**
 * Ce qui a changé dans `copy` depuis la ligne `since` du journal, comparé à `real`.
 * Une ligne créée puis modifiée pendant l'essai ne compte qu'une fois.
 */
export function describeChanges(real: DatabaseSync, copy: DatabaseSync, since: number): RowChange[] {
  const entries = copy.prepare("SELECT table_name, row_id, payload FROM change_log WHERE seq > ? ORDER BY seq").all(since) as { table_name: string; row_id: string; payload: string | null }[];
  const order: string[] = [];
  const merged = new Map<string, { table: string; id: string; deleted: boolean; columns: Set<string> }>();
  for (const e of entries) {
    if (HIDDEN_TABLES.has(e.table_name)) continue;
    const key = `${e.table_name}/${e.row_id}`;
    let m = merged.get(key);
    if (!m) {
      m = { table: e.table_name, id: e.row_id, deleted: false, columns: new Set() };
      merged.set(key, m);
      order.push(key);
    }
    if (e.payload === null) m.deleted = true;
    else for (const c of Object.keys(JSON.parse(e.payload) as Row)) m.columns.add(c);
  }
  const ref = (db: DatabaseSync, column: string, value: unknown): Ref | null => (value && REFS[column] ? describe(db, REFS[column]!, String(value)) : null);

  const out: RowChange[] = [];
  for (const key of order) {
    const m = merged.get(key)!;
    const before = get(real, m.table, m.id);
    const existed = before !== undefined && before.deleted_at === null;
    const after = get(copy, m.table, m.id);
    if (m.deleted) {
      if (existed) out.push({ table: m.table, id: m.id, kind: "delete", subject: describe(real, m.table, m.id), fields: [] });
      continue;
    }
    if (!after) continue;
    const fields: FieldChange[] = [];
    for (const column of m.columns) {
      if (HIDDEN.has(column)) continue;
      const b = existed ? before![column] : null;
      const a = after[column];
      if (existed ? same(a, b) : a === null || a === "" || a === undefined) continue;
      const field: FieldChange = { column, before: b ?? null, after: a ?? null };
      if (REFS[column]) {
        field.beforeRef = existed ? ref(real, column, b) : null;
        field.afterRef = ref(copy, column, a);
      }
      fields.push(field);
    }
    if (existed && fields.length === 0) continue;
    out.push({ table: m.table, id: m.id, kind: existed ? "update" : "create", subject: describe(copy, m.table, m.id), fields });
  }
  return out;
}
