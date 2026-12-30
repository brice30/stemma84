/**
 * Fusion de deux personnes (un doublon), à la façon d'Heredis : la personne 2
 * est réunie dans la personne 1, qui garde son identifiant.
 *
 * 1. compareForMerge montre, détail par détail, ce que chacune a : sexe,
 *    prénoms, nom, qualité, étiquettes… et les événements uniques (naissance,
 *    baptême, décès, inhumation). Quand les deux diffèrent, on choisit :
 *    garder celui de la personne 1, celui de la personne 2, ou (pour un
 *    événement) les deux.
 * 2. mergePersons applique ces choix, dans une seule révision (que l'Historique
 *    sait annuler) :
 *    - les champs choisis de la personne 2 passent à la personne 1 ;
 *    - le nom principal écarté, s'il diffère, devient un autre nom de la personne 1 ;
 *    - tout le reste de la personne 2 passe à la personne 1 : noms, événements,
 *      notes, citations, médias, recherches, corrections, témoins, unions, filiations ;
 *    - deux événements identiques (même type, date, lieu) n'en font plus qu'un ;
 *      un événement écarté donne ses sources, médias et témoins à celui qu'on garde,
 *      qui reçoit aussi ce qui lui manque (date, lieu…). Les détails, notes et causes qui
 *      diffèrent sont mis bout à bout, et l'événement reste privé si l'un des deux l'était ;
 *    - deux unions avec le même conjoint n'en font plus qu'une (enfants, événements,
 *      notes et sources réunis), de même qu'un enfant compté deux fois ;
 *    - la personne 2 est supprimée.
 *
 * On ne fusionne pas une personne avec son conjoint, son parent ou son enfant.
 */
import type { DatabaseSync } from "node:sqlite";
import { currentRevisionId, deleteRow, insertRow, updateRow, type Values } from "../tree/write.ts";
import { moveAccess, type Move } from "./moves.ts";
import { Invalid } from "../routes/edit.ts";
import { repointBirths } from "./births.ts";

type Row = Record<string, unknown>;
export type Side = "a" | "b" | "both";

/** Colonnes de la fiche comparées une à une. */
const PERSON_FIELDS = [
  "sex",
  "title",
  "suffix",
  "signature",
  "personal_number",
  "tags",
  "portrait_media_id",
  "sosa",
  "is_private",
  "died_for_france",
  "father_unfindable",
  "mother_unfindable",
  "no_descendants",
  "no_union",
  "is_secondary",
  "is_marked",
  "is_complete",
] as const;
const NAME_FIELDS = ["given", "surname", "nickname"] as const;
/** Événements qu'une personne n'a qu'une fois. */
const SINGLE_EVENTS = ["BIRT", "CHR", "BAPM", "DEAT", "BURI", "CREM"];

export interface EventSummary {
  id: string;
  type: string;
  label: string | null;
  date: string | null;
  place: string | null;
  placeDetail: string | null;
  sources: number;
}
export interface MergeDetail {
  /** field:sex, name:given, event:BIRT */
  key: string;
  kind: "field" | "name" | "event";
  /** Colonne ou type d'événement. */
  name: string;
  a: string | null;
  b: string | null;
  /** Pour un événement : son résumé de chaque côté. */
  eventA?: EventSummary;
  eventB?: EventSummary;
  /** Identiques (ou l'un vide) : pas de choix à faire. */
  same: boolean;
  /** Choix proposé : la valeur remplie, la personne 1 à défaut. */
  suggested: Side;
}
export interface MergeComparison {
  a: { id: string; name: string };
  b: { id: string; name: string };
  details: MergeDetail[];
  /** Ce qui passe de la personne 2 à la personne 1 sans choix à faire. */
  moved: { events: number; notes: number; names: number; families: number; parents: number; citations: number; media: number; research: number };
}

const person = (db: DatabaseSync, id: string) =>
  db.prepare("SELECT * FROM persons WHERE id = ? AND deleted_at IS NULL").get(id) as Row | undefined;
const mainName = (db: DatabaseSync, id: string) =>
  db.prepare("SELECT * FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position, created_at LIMIT 1").get(id) as Row | undefined;
const fullName = (n: Row | undefined) => [n?.given, n?.surname].filter((x) => typeof x === "string" && x.trim()).join(" ") || "?";
const value = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v));
/** Valeur « vide » : rien, ou une case non cochée, ou le sexe ou la signature inconnus. */
const blank = (name: string, v: string | null) => v === null || v === "0" || (name === "sex" && v === "U") || (name === "signature" && v === "unknown");

function personEvents(db: DatabaseSync, id: string): Row[] {
  return db
    .prepare(
      `SELECT e.*, p.name AS place_name, p.department_code AS place_dep, p.country AS place_country,
              (SELECT count(*) FROM citations c WHERE c.event_id = e.id AND c.deleted_at IS NULL) AS sources
       FROM events e LEFT JOIN places p ON p.id = e.place_id
       WHERE e.person_id = ? AND e.deleted_at IS NULL ORDER BY e.date_sort, e.created_at`,
    )
    .all(id) as Row[];
}
function summary(e: Row): EventSummary {
  const place = e.place_name
    ? `${e.place_name}${e.place_dep ? ` (${e.place_dep})` : e.place_country && e.place_country !== "France" ? ` (${e.place_country})` : ""}`
    : null;
  return { id: String(e.id), type: String(e.type), label: value(e.label), date: value(e.date_gedcom), place, placeDetail: value(e.place_detail), sources: Number(e.sources) };
}
const emptyEvent = (e: Row) => !e.date_gedcom && !e.place_id && !e.place_detail && !e.details && !e.notes && Number(e.sources ?? 0) === 0;
/** Deux événements qui disent la même chose (type, libellé, date, lieu). */
const sameEvent = (x: Row, y: Row) =>
  x.type === y.type &&
  (value(x.label) ?? "").toLowerCase() === (value(y.label) ?? "").toLowerCase() &&
  value(x.date_gedcom) === value(y.date_gedcom) &&
  value(x.place_id) === value(y.place_id) &&
  (value(x.place_detail) ?? "").toLowerCase() === (value(y.place_detail) ?? "").toLowerCase();

/** Refuse ce qui ne peut pas être fusionné : même personne, inconnue, ou parente proche. */
function check(db: DatabaseSync, a: string, b: string) {
  if (a === b) throw new Invalid("same_person");
  if (!person(db, a) || !person(db, b)) throw new Invalid("not_found");
  const couple = db
    .prepare(
      `SELECT 1 FROM families WHERE deleted_at IS NULL AND ((partner1_id = ? AND partner2_id = ?) OR (partner1_id = ? AND partner2_id = ?)) LIMIT 1`,
    )
    .get(a, b, b, a);
  const parent = db
    .prepare(
      `SELECT 1 FROM family_children fc JOIN families f ON f.id = fc.family_id
       WHERE fc.deleted_at IS NULL AND f.deleted_at IS NULL
         AND ((fc.child_id = ? AND ? IN (f.partner1_id, f.partner2_id)) OR (fc.child_id = ? AND ? IN (f.partner1_id, f.partner2_id))) LIMIT 1`,
    )
    .get(a, b, b, a);
  if (couple || parent) throw new Invalid("merge_relatives");
}

export function compareForMerge(db: DatabaseSync, a: string, b: string): MergeComparison {
  check(db, a, b);
  const pa = person(db, a)!;
  const pb = person(db, b)!;
  const na = mainName(db, a);
  const nb = mainName(db, b);
  const details: MergeDetail[] = [];
  const choice = (kind: MergeDetail["kind"], name: string, va: string | null, vb: string | null, same: boolean, extra: Partial<MergeDetail> = {}) =>
    details.push({
      key: `${kind}:${name}`,
      kind,
      name,
      a: va,
      b: vb,
      same,
      suggested: !same && blank(name, va) && !blank(name, vb) ? "b" : "a",
      ...extra,
    });
  for (const f of NAME_FIELDS) {
    const va = value(na?.[f]);
    const vb = value(nb?.[f]);
    choice("name", f, va, vb, (va ?? "").trim().toLowerCase() === (vb ?? "").trim().toLowerCase() || vb === null);
  }
  for (const f of PERSON_FIELDS) {
    const va = value(pa[f]);
    const vb = value(pb[f]);
    choice("field", f, va, vb, va === vb || blank(f, vb));
  }
  const ea = personEvents(db, a);
  const eb = personEvents(db, b);
  for (const type of SINGLE_EVENTS) {
    const x = ea.find((e) => e.type === type);
    const y = eb.find((e) => e.type === type);
    if (!x || !y) continue;
    const same = sameEvent(x, y) || emptyEvent(y);
    details.push({
      key: `event:${type}`,
      kind: "event",
      name: type,
      a: x.id as string,
      b: y.id as string,
      eventA: summary(x),
      eventB: summary(y),
      same,
      suggested: !same && emptyEvent(x) ? "b" : "a",
    });
  }
  const count = (sql: string) => Number((db.prepare(sql).get(b) as Row).n);
  return {
    a: { id: a, name: fullName(na) },
    b: { id: b, name: fullName(nb) },
    details,
    moved: {
      events: eb.length,
      notes: count("SELECT count(*) AS n FROM notes WHERE person_id = ? AND deleted_at IS NULL"),
      names: count("SELECT count(*) AS n FROM person_names WHERE person_id = ? AND deleted_at IS NULL") - (nb ? 1 : 0),
      families: count("SELECT count(*) AS n FROM families WHERE ? IN (partner1_id, partner2_id) AND deleted_at IS NULL"),
      parents: count("SELECT count(*) AS n FROM family_children WHERE child_id = ? AND deleted_at IS NULL"),
      citations: count("SELECT count(*) AS n FROM citations WHERE person_id = ? AND deleted_at IS NULL"),
      media: count("SELECT count(*) AS n FROM media_links WHERE person_id = ? AND deleted_at IS NULL"),
      research: count("SELECT count(*) AS n FROM research_tasks WHERE person_id = ? AND deleted_at IS NULL"),
    },
  };
}

/** Change une colonne de toutes les lignes d'une table (versionnées). */
function repoint(db: DatabaseSync, table: string, column: string, from: string, to: string): number {
  const rows = db.prepare(`SELECT id FROM ${table} WHERE ${column} = ? AND deleted_at IS NULL`).all(from) as Row[];
  for (const r of rows) updateRow(db, table, String(r.id), { [column]: to });
  return rows.length;
}

/** Deux textes en un : le second à la suite, s'il dit autre chose. */
function joined(kept: unknown, dropped: unknown, separator = "\n\n"): string | null {
  const [k, d] = [(value(kept) ?? "").trim(), (value(dropped) ?? "").trim()];
  if (!d || k.toLowerCase().includes(d.toLowerCase())) return null;
  return k ? `${k}${separator}${d}` : d;
}

/** Une citation en double disparaît ; sa note passe à celle qu'on garde. */
function dropCitation(db: DatabaseSync, id: string, owner: "event_id" | "person_id", to: string) {
  const c = db.prepare("SELECT source_id, note FROM citations WHERE id = ?").get(id) as Row;
  const kept = db.prepare(`SELECT id, note FROM citations WHERE ${owner} = ? AND source_id = ? AND deleted_at IS NULL AND id <> ? LIMIT 1`).get(to, String(c.source_id), id) as Row | undefined;
  const note = kept && joined(kept.note, c.note);
  if (kept && note) updateRow(db, "citations", String(kept.id), { note });
  deleteRow(db, "citations", id);
}

/** Les liens d'un événement (sources, médias, témoins, corrections) passent à un autre. */
function moveEventLinks(db: DatabaseSync, from: string, to: string) {
  repoint(db, "census_lines", "event_id", from, to);
  repoint(db, "census_households", "previous_event_id", from, to);
  const sources = new Set(
    (db.prepare("SELECT source_id FROM citations WHERE event_id = ? AND deleted_at IS NULL").all(to) as Row[]).map((r) => String(r.source_id)),
  );
  for (const c of db.prepare("SELECT id, source_id FROM citations WHERE event_id = ? AND deleted_at IS NULL").all(from) as Row[]) {
    if (sources.has(String(c.source_id))) dropCitation(db, String(c.id), "event_id", to);
    else updateRow(db, "citations", String(c.id), { event_id: to });
  }
  const media = new Set(
    (db.prepare("SELECT media_id FROM media_links WHERE event_id = ? AND deleted_at IS NULL").all(to) as Row[]).map((r) => String(r.media_id)),
  );
  for (const m of db.prepare("SELECT id, media_id FROM media_links WHERE event_id = ? AND deleted_at IS NULL").all(from) as Row[]) {
    if (media.has(String(m.media_id))) deleteRow(db, "media_links", String(m.id));
    else updateRow(db, "media_links", String(m.id), { event_id: to });
  }
  repoint(db, "event_participants", "event_id", from, to);
  repoint(db, "corrections", "event_id", from, to);
  repoint(db, "research_tasks", "event_id", from, to);
}

/** Colonnes d'un événement qu'on complète, si elles sont vides, avec celles de l'événement écarté. */
const FILLABLE = ["label", "date_gedcom", "date_sort", "time", "place_id", "place_detail", "place_detail_latitude", "place_detail_longitude", "age", "husband_age", "wife_age"];
/** Textes réunis, jamais écartés sans rien dire. */
const JOINED: Record<string, string> = { details: "\n", notes: "\n\n", cause: " ; " };

/** L'événement « drop » est réuni dans « keep » : liens, puis ce qui manque, puis suppression. */
export function fuseEvents(db: DatabaseSync, keep: string, drop: string, swapped = false) {
  moveEventLinks(db, drop, keep);
  const k = db.prepare("SELECT * FROM events WHERE id = ?").get(keep) as Row;
  const d = { ...(db.prepare("SELECT * FROM events WHERE id = ?").get(drop) as Row) };
  // Le couple écarté était noté dans l'autre sens : les deux âges aussi.
  if (swapped) [d.husband_age, d.wife_age] = [d.wife_age, d.husband_age];
  // Un autre lieu ou une autre date : la rue de l'un ou l'heure de l'autre n'iraient pas ensemble.
  if (value(k.place_id) && value(d.place_id) && k.place_id !== d.place_id) d.place_detail = d.place_detail_latitude = d.place_detail_longitude = null;
  if (value(k.date_gedcom) && value(d.date_gedcom) && k.date_gedcom !== d.date_gedcom) d.time = null;
  const fill: Values = {};
  for (const c of FILLABLE) if (c in k && (k[c] === null || k[c] === "") && d[c] !== null && d[c] !== "") fill[c] = d[c] as Values[string];
  for (const [c, separator] of Object.entries(JOINED)) {
    const text = joined(k[c], d[c], separator);
    if (text) fill[c] = text;
  }
  const labels = (v: unknown) => (v ? (JSON.parse(String(v)) as string[]) : []);
  const tags = [...new Set([...labels(k.tags), ...labels(d.tags)])];
  if (tags.length > labels(k.tags).length) fill.tags = JSON.stringify(tags);
  if (d.is_private && !k.is_private) fill.is_private = 1;
  if (d.research_state === "done" && k.research_state !== "done") fill.research_state = "done";
  // Une date ne se complète qu'avec sa clé de tri.
  if ("date_gedcom" in fill && !("date_sort" in fill)) delete fill.date_gedcom;
  if (Object.keys(fill).length) updateRow(db, "events", keep, fill);
  deleteRow(db, "events", drop);
}

/** L'autre couple formé des deux mêmes personnes que celui-ci, s'il y en a un. */
export function sameCouple(db: DatabaseSync, familyId: string): string | null {
  const row = db
    .prepare(
      `SELECT o.id FROM families f JOIN families o ON o.id <> f.id AND o.deleted_at IS NULL
         AND ((o.partner1_id = f.partner1_id AND o.partner2_id = f.partner2_id) OR (o.partner1_id = f.partner2_id AND o.partner2_id = f.partner1_id))
       WHERE f.id = ? AND f.deleted_at IS NULL ORDER BY o.created_at`,
    )
    .get(familyId) as Row | undefined;
  return row ? String(row.id) : null;
}

/** Deux unions avec le même conjoint (ou deux fois la même filiation) n'en font plus qu'une. */
export function fuseFamilies(db: DatabaseSync, keep: string, drop: string) {
  const children = new Set((db.prepare("SELECT child_id FROM family_children WHERE family_id = ? AND deleted_at IS NULL").all(keep) as Row[]).map((r) => String(r.child_id)));
  for (const c of db.prepare("SELECT id, child_id FROM family_children WHERE family_id = ? AND deleted_at IS NULL").all(drop) as Row[]) {
    if (children.has(String(c.child_id))) deleteRow(db, "family_children", String(c.id));
    else updateRow(db, "family_children", String(c.id), { family_id: keep });
  }
  const partner = (id: string) => (db.prepare("SELECT partner1_id AS p FROM families WHERE id = ?").get(id) as Row).p;
  const swapped = partner(keep) !== partner(drop);
  const kept = db.prepare("SELECT * FROM events WHERE family_id = ? AND deleted_at IS NULL").all(keep) as Row[];
  for (const e of db.prepare("SELECT * FROM events WHERE family_id = ? AND deleted_at IS NULL").all(drop) as Row[]) {
    // Un mariage sans date ni lieu ne fait pas un second mariage à côté de celui qui en a.
    const twin =
      kept.find((k) => sameEvent(k, e)) ??
      (e.type === "MARR" ? kept.find((k) => k.type === "MARR" && value(k.label) === value(e.label) && (emptyEvent(k) || emptyEvent(e))) : undefined);
    if (twin) fuseEvents(db, String(twin.id), String(e.id), swapped);
    else updateRow(db, "events", String(e.id), swapped && (e.husband_age || e.wife_age) ? { family_id: keep, husband_age: e.wife_age as string | null, wife_age: e.husband_age as string | null } : { family_id: keep });
  }
  for (const table of ["notes", "citations", "research_tasks", "corrections"]) repoint(db, table, "family_id", drop, keep);
  for (const x of db.prepare("SELECT id FROM gedcom_extras WHERE owner_table = 'families' AND owner_id = ? AND deleted_at IS NULL").all(drop) as Row[])
    updateRow(db, "gedcom_extras", String(x.id), { owner_id: keep });
  const k = db.prepare("SELECT kind FROM families WHERE id = ?").get(keep) as Row;
  const d = db.prepare("SELECT kind FROM families WHERE id = ?").get(drop) as Row;
  if (k.kind === "unknown" && d.kind !== "unknown") updateRow(db, "families", keep, { kind: d.kind as string });
  deleteRow(db, "families", drop);
}

export function mergePersons(db: DatabaseSync, a: string, b: string, choices: Record<string, unknown>): { kept: string; removed: string } {
  const comparison = compareForMerge(db, a, b);
  const pick = (d: MergeDetail): Side => {
    const c = choices[d.key];
    if (d.same) return "a";
    if (c === "a" || c === "b" || (c === "both" && d.kind === "event")) return c;
    // Chaque différence doit avoir été tranchée.
    throw new Invalid("merge_choice_missing");
  };
  const pb = person(db, b)!;
  const na = mainName(db, a);
  const nb = mainName(db, b);

  // 1. La fiche et le nom principal.
  const fields: Values = {};
  const names: Values = {};
  let nameChanged = false;
  for (const d of comparison.details) {
    if (d.kind === "field" && pick(d) === "b") fields[d.name] = pb[d.name] as Values[string];
    if (d.kind === "name") {
      const side = d.same ? (d.a === null ? "b" : "a") : pick(d);
      if (side === "b" && d.b !== null && d.b !== d.a) {
        names[d.name] = d.b;
        if (!d.same) nameChanged = true;
      }
    }
  }
  if (Object.keys(fields).length) updateRow(db, "persons", a, fields);
  if (na && Object.keys(names).length) updateRow(db, "person_names", String(na.id), names);
  else if (!na && nb) updateRow(db, "person_names", String(nb.id), { person_id: a, position: 0 });
  // Le nom écarté reste comme autre nom, pour ne pas perdre une orthographe.
  const lostName = nameChanged ? na : nb;
  if (na && nb && lostName) {
    const kept = mainName(db, a)!;
    const differs = NAME_FIELDS.some((f) => (value(kept[f]) ?? "").toLowerCase() !== (value(lostName[f]) ?? "").toLowerCase());
    if (differs) {
      const position = Number((db.prepare("SELECT coalesce(max(position), 0) + 1 AS p FROM person_names WHERE person_id = ? AND deleted_at IS NULL").get(a) as Row).p);
      insertRow(db, "person_names", { person_id: a, position, given: value(lostName.given) ?? "", surname: value(lostName.surname) ?? "", nickname: value(lostName.nickname), kind: "other" });
    }
  }
  if (nb && na) deleteRow(db, "person_names", String(nb.id));
  repoint(db, "person_names", "person_id", b, a);

  // 2. Les événements uniques choisis, puis tous les autres.
  const handled = new Set<string>();
  for (const d of comparison.details) {
    if (d.kind !== "event") continue;
    const [x, y] = [String(d.a), String(d.b)];
    handled.add(y);
    const side = pick(d);
    if (side === "a") fuseEvents(db, x, y);
    else if (side === "b") {
      updateRow(db, "events", y, { person_id: a });
      fuseEvents(db, y, x);
    } else updateRow(db, "events", y, { person_id: a });
  }
  const mine = personEvents(db, a);
  for (const e of personEvents(db, b)) {
    if (handled.has(String(e.id))) continue;
    const twin = mine.find((m) => sameEvent(m, e));
    if (twin) fuseEvents(db, String(twin.id), String(e.id));
    else updateRow(db, "events", String(e.id), { person_id: a });
  }

  // 3. Ce qui appartient à la personne.
  for (const table of ["notes", "research_tasks", "corrections", "event_participants", "conclusions", "census_lines", "deed_people"]) repoint(db, table, "person_id", b, a);
  const sources = new Set((db.prepare("SELECT source_id FROM citations WHERE person_id = ? AND deleted_at IS NULL").all(a) as Row[]).map((r) => String(r.source_id)));
  for (const c of db.prepare("SELECT id, source_id FROM citations WHERE person_id = ? AND deleted_at IS NULL").all(b) as Row[]) {
    if (sources.has(String(c.source_id))) dropCitation(db, String(c.id), "person_id", a);
    else updateRow(db, "citations", String(c.id), { person_id: a });
  }
  const media = new Set((db.prepare("SELECT media_id FROM media_links WHERE person_id = ? AND deleted_at IS NULL").all(a) as Row[]).map((r) => String(r.media_id)));
  for (const m of db.prepare("SELECT id, media_id FROM media_links WHERE person_id = ? AND deleted_at IS NULL").all(b) as Row[]) {
    if (media.has(String(m.media_id))) deleteRow(db, "media_links", String(m.id));
    else updateRow(db, "media_links", String(m.id), { person_id: a });
  }
  for (const x of db.prepare("SELECT id FROM gedcom_extras WHERE owner_table = 'persons' AND owner_id = ? AND deleted_at IS NULL").all(b) as Row[])
    updateRow(db, "gedcom_extras", String(x.id), { owner_id: a });
  repointBirths(db, b, a);

  // 4. Unions et filiations, puis les doublons qu'elles font.
  repoint(db, "families", "partner1_id", b, a);
  repoint(db, "families", "partner2_id", b, a);
  repoint(db, "family_children", "child_id", b, a);
  const unions = db
    .prepare("SELECT id, partner1_id, partner2_id FROM families WHERE ? IN (partner1_id, partner2_id) AND deleted_at IS NULL ORDER BY created_at")
    .all(a) as Row[];
  const bySpouse = new Map<string, string>();
  for (const f of unions) {
    const spouse = f.partner1_id === a ? f.partner2_id : f.partner1_id;
    if (!spouse) continue;
    const first = bySpouse.get(String(spouse));
    if (first) fuseFamilies(db, first, String(f.id));
    else bySpouse.set(String(spouse), String(f.id));
  }
  const filiations = db.prepare("SELECT id, family_id FROM family_children WHERE child_id = ? AND deleted_at IS NULL ORDER BY created_at").all(a) as Row[];
  const seen = new Set<string>();
  for (const c of filiations) {
    if (seen.has(String(c.family_id))) deleteRow(db, "family_children", String(c.id));
    else seen.add(String(c.family_id));
  }

  deleteRow(db, "persons", b);

  // 5. Hors de l'arbre : l'individu principal, et les accès limités à la branche de la
  // personne retirée, partent de celle qu'on garde. Noté dans la révision, pour l'annulation.
  const root = db.prepare("SELECT json_extract(value, '$.general.rootPersonId') AS id FROM preferences WHERE id = 1").get() as Row | undefined;
  const moves: Move[] = (db.prepare("SELECT id FROM users WHERE branch_person_id = ?").all(b) as Row[]).map((u) => ({ kind: "branch", user: String(u.id), from: b, to: a }));
  for (const c of db.prepare("SELECT id FROM contributions WHERE person_id = ?").all(b) as Row[]) moves.push({ kind: "contribution", message: String(c.id), from: b, to: a });
  for (const s of db.prepare("SELECT id FROM ai_searches WHERE person_id = ?").all(b) as Row[]) moves.push({ kind: "search", search: String(s.id), from: b, to: a });
  if (root?.id === b) moves.push({ kind: "root", from: b, to: a });
  moveAccess(db, moves, currentRevisionId());
  return { kept: a, removed: b };
}
