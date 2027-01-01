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
 * attach_media, fetch_media et reuse_image. Leur aperçu dit seulement où l'image serait
 * rangée ; l'image elle-même se voit sur la carte de la proposition.
 */
import type { DatabaseSync } from "node:sqlite";

/** Une personne, un lieu, une source… désigné par son nom ; un événement, par son type et sa personne. */
export interface Ref {
  name: string;
  eventType?: string;
  eventLabel?: string | null;
  /** La personne ou l'union à qui est un événement ou un nom. */
  ownerId?: string;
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
  kind: "create" | "update" | "delete" | "restore";
  subject: Ref;
  fields: FieldChange[];
}

/** Colonnes techniques, jamais montrées. */
const HIDDEN = new Set(["id", "created_at", "updated_at", "version", "deleted_at", "date_sort", "document_date_sort", "sha256", "size_bytes", "title_original", "folded", "annotations", "member_ids", "story_settings", "story_content", "status_by", "status_at"]);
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
  household_id: "census_households",
  previous_id: "census_households",
  deed_id: "deeds",
  previous_event_id: "events",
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
  // Une personne supprimée garde son nom dans l'historique : à défaut d'un nom en vigueur, le dernier supprimé.
  const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? ORDER BY deleted_at IS NOT NULL, deleted_at DESC, position LIMIT 1").get(String(id)) as Row | undefined;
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
      return { name: `${str(r.given)} ${str(r.surname)}`.trim() || personName(db, r.person_id), ownerId: str(r.person_id) };
    case "families":
      return { name: familyName(db, id) };
    case "family_children":
      return { name: `${personName(db, r.child_id)} (${familyName(db, r.family_id)})` };
    case "events":
      return { name: r.person_id ? personName(db, r.person_id) : familyName(db, r.family_id), eventType: str(r.type), eventLabel: (r.label as string | null) ?? null, ownerId: str(r.person_id ?? r.family_id) };
    case "multiple_births":
      return { name: (JSON.parse(str(r.member_ids)) as string[]).map((m) => personName(db, m)).join(", ") };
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
    case "media_links": {
      const place = r.place_id ? describe(db, "places", str(r.place_id)).name : "";
      return { name: [short(r.title) || describe(db, "media", str(r.media_id)).name, place].filter(Boolean).join(", ") };
    }
    case "research_tasks":
      return {
        name: r.person_id ? personName(db, r.person_id) : r.family_id ? familyName(db, r.family_id) : "?",
        ...(r.event_type ? { eventType: str(r.event_type) } : {}),
      };
    case "conclusions":
      return { name: `${personName(db, str(r.person_id))} : ${short(r.question, 60)}` };
    case "census_lines":
      return { name: `${str(r.given)} ${str(r.surname)}`.trim() || "?", ...(r.person_id ? { ownerId: str(r.person_id) } : {}) };
    case "census_households": {
      const head = db.prepare("SELECT given, surname FROM census_lines WHERE household_id = ? ORDER BY deleted_at IS NOT NULL, position LIMIT 1").get(id) as Row | undefined;
      return { name: [`${str(head?.given)} ${str(head?.surname)}`.trim(), str(r.date_sort).slice(0, 4)].filter(Boolean).join(", ") };
    }
    case "deeds":
      return describe(db, "sources", str(r.source_id));
    case "deed_people":
      return { name: str(r.name) || personName(db, r.person_id), ...(r.person_id ? { ownerId: str(r.person_id) } : {}) };
    case "deed_assets":
      return { name: short(r.description, 60) || str(r.amount) };
    case "stories":
    case "local_facts":
      return { name: short(r.title, 60) };
    case "surname_links":
      return { name: `${str(r.name_a)} / ${str(r.name_b)}` };
    case "search_log":
      return { name: `${str(r.commune)} ${str(r.year_from)}-${str(r.year_to)}` };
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

/** Une ligne du journal des changements (change_log). */
export interface LogEntry {
  seq: number;
  table_name: string;
  row_id: string;
  payload: string | null;
  previous: string | null;
}

/**
 * Ce qu'un groupe de lignes du journal a changé (une révision de l'historique),
 * avec les valeurs d'avant gardées dans le journal. Les lignes sont désignées
 * d'après leur état actuel. Une ligne est une création quand le journal n'a rien
 * sur elle avant ce groupe.
 */
export function describeLog(db: DatabaseSync, entries: LogEntry[]): RowChange[] {
  const firstSeq = new Map<string, number>();
  const groups = new Map<string, { table: string; id: string; entries: LogEntry[] }>();
  for (const e of entries) {
    if (HIDDEN_TABLES.has(e.table_name)) continue;
    const key = `${e.table_name}/${e.row_id}`;
    if (!groups.has(key)) {
      groups.set(key, { table: e.table_name, id: e.row_id, entries: [] });
      firstSeq.set(key, e.seq);
    }
    groups.get(key)!.entries.push(e);
  }
  const earlier = db.prepare("SELECT 1 FROM change_log WHERE table_name = ? AND row_id = ? AND seq < ? LIMIT 1");
  const ref = (column: string, value: unknown): Ref | null => (value && REFS[column] ? describe(db, REFS[column]!, String(value)) : null);
  const out: RowChange[] = [];
  for (const [key, g] of groups) {
    const created = !earlier.get(g.table, g.id, firstSeq.get(key)!);
    const deleted = g.entries.some((e) => e.payload === null);
    if (deleted && !created) {
      out.push({ table: g.table, id: g.id, kind: "delete", subject: describe(db, g.table, g.id), fields: [] });
      continue;
    }
    if (deleted && created) continue;
    // Avant : la première valeur d'avant connue de chaque colonne ; après : la dernière valeur écrite.
    const before: Row = {};
    const after: Row = {};
    for (const e of g.entries) {
      const prev = e.previous ? (JSON.parse(e.previous) as Row) : {};
      const next = JSON.parse(e.payload!) as Row;
      for (const [c, v] of Object.entries(next)) {
        if (!(c in before)) before[c] = c in prev ? prev[c] : null;
        after[c] = v;
      }
    }
    // Suppression faite sur un portable : écrite comme un champ (sync/hub.ts).
    if (after.deleted_at) {
      if (!created) out.push({ table: g.table, id: g.id, kind: "delete", subject: describe(db, g.table, g.id), fields: [] });
      continue;
    }
    const restored = "deleted_at" in after && after.deleted_at === null && before.deleted_at;
    if (restored) {
      out.push({ table: g.table, id: g.id, kind: "restore", subject: describe(db, g.table, g.id), fields: [] });
      continue;
    }
    const fields: FieldChange[] = [];
    for (const column of Object.keys(after)) {
      if (HIDDEN.has(column)) continue;
      const b = created ? null : before[column];
      const a = after[column];
      if (created ? a === null || a === "" || a === undefined : same(a, b)) continue;
      const field: FieldChange = { column, before: b ?? null, after: a ?? null };
      if (REFS[column]) {
        field.beforeRef = created ? null : ref(column, b);
        field.afterRef = ref(column, a);
      }
      fields.push(field);
    }
    if (!created && fields.length === 0) continue;
    out.push({ table: g.table, id: g.id, kind: created ? "create" : "update", subject: describe(db, g.table, g.id), fields });
  }
  return out;
}
