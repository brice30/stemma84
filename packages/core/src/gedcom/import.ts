/**
 * Turns a parsed GEDCOM file into Stemma84 records, ready to be stored.
 *
 * The result is a set of rows per table, with the column names of the
 * database (snake_case, see apps/server/src/db/migrations/001_initial.sql),
 * so that the server only has to insert them. Nothing here touches a
 * database: the same code can analyse a file in the browser before import.
 *
 * GEDCOM 7.0 files are first brought back to the 5.5.1 shape (v7-read.ts), so
 * that this file reads a single form.
 *
 * Heredis specifics handled (proprietary tags, starting with "_"):
 *   _FNA                state of the research on an event (YES, IN_PROGRESS, NO)
 *   _QUAL._EVID         direct (D) or indirect (I) evidence of a citation
 *   _RECH               research notes, on a person or on an event: they stay
 *                       notes (kind "research"); only a _RECH written by
 *                       Stemma84's export (_STEMMA TASK) becomes a research task
 *   _UST                status of a union (MARRIED, COMMON_LAW...)
 *   _FIL                filiation (LEGITIMATE_CHILD, RELATIONSHIP_UNKNOW...)
 *   _CREA               creation date of a record
 *   _CLS, _ULS          "sans descendance", "sans union" (YES)
 *   _ETI                free label of a person or an event
 *   PLAC._SUBMAP        coordinates of the subdivision (hamlet, street)
 *   SOUR.EMAIL          e-mail address of the archives, moved to the repository
 * Stemma84's own tag, written by export.ts:
 *   _STEMMA             labels, finished record and Sosa of a person; kind,
 *                       view, record number, nature and class of a source
 * Everything else that is not understood is kept as found in the
 * `gedcom_extras` table, so that it can be written back on export.
 */
import { departmentCodeInText } from "../departments.ts";
import { dateSortKey, parseGedcomDate } from "../dates.ts";
import { child, childValue, parseGedcom, pointer, toGedcomText, type GedcomNode } from "./parse.ts";
import { STEMMA_LABELS } from "./export.ts";
import { fromGedcom7, inlineMedia, isGedcom7 } from "./v7-read.ts";
import { DATE_PHRASE, DECLARANT, ROLE_WORDS } from "./v7-common.ts";
import { MILITARY_NOTE } from "../military.ts";
import { DOCUMENT_WORDS } from "../source-title.ts";
import { PRESS_GENRES } from "../model.ts";
import { splitOccupations } from "../occupations.ts";

export type Row = Record<string, string | number | null>;

/** One import problem: `code` names the text, `values` fill it (line number, tag…). */
export interface ImportNotice {
  code: "unreadable_line" | "bad_level" | "unknwithNamessource" | "unreadable_date" | "no_name" | "missing_person" | "missing_child" | "charset" | "unsupported_record";
  values: Record<string, string | number>;
}

/** Ajoute un problème au rapport, en phrase française et en code. */
function warn(ctx: { report: ImportReport }, code: ImportNotice["code"], values: ImportNotice["values"], text: string): void {
  ctx.report.warnings.push(text);
  ctx.report.notices.push({ code, values });
}

export interface ImportReport {
  /** GEDCOM version the file claims ("5.5.1", "7.0"), if stated. */
  gedcomVersion: string | null;
  /** Software that produced the file ("Heredis PC"), if stated. */
  sourceSoftware: string | null;
  counts: Record<string, number>;
  /** Problems worth showing to the user, in French. */
  warnings: string[];
  /** The same problems as codes and values, so the interface can word them in its language. */
  notices: ImportNotice[];
  /** Tags kept as found, with how often they appear ("INDI._CLS": 4). */
  keptAsFound: Record<string, number>;
  /** Dates that could not be read (kept as written, but not sorted). */
  unreadableDates: number;
  /** Images cited by the file and not found with it (only when the images came along, see `hasFile`). */
  missingMedia: number;
}

/** What the image of a place says about it (record _LOC of a Stemma84 file). */
export interface ImportPlaceImage {
  place_id: string;
  kind: string | null;
  title: string | null;
  /** GEDCOM date. */
  date: string | null;
  provenance: string | null;
  detail: string | null;
  is_private: 0 | 1;
}

/** An image that came with the file, and what it shows: a source, the portrait of a person, or a place. */
export interface ImportMedia {
  /** Path as written in the GEDCOM file. */
  path: string;
  title: string | null;
  source_id: string | null;
  person_id: string | null;
  place?: ImportPlaceImage;
}

export interface ImportResult {
  rows: Record<TableName, Row[]>;
  /** Images to store with the tree: empty unless `hasFile` was given. */
  media: ImportMedia[];
  report: ImportReport;
}

export const IMPORT_TABLES = [
  "places",
  "repositories",
  "sources",
  "persons",
  "person_names",
  "families",
  "family_children",
  "events",
  "event_participants",
  "citations",
  "notes",
  "research_tasks",
  "gedcom_extras",
] as const;
export type TableName = (typeof IMPORT_TABLES)[number];

/** Événements de personne : balise GEDCOM -> gardée comme événement. Chaque OCCU (profession) en est un, daté ou non. */
const PERSON_EVENTS = new Set([
  "BIRT", "CHR", "BAPM", "DEAT", "BURI", "CREM", "ADOP", "BARM", "BASM", "BLES", "CHRA", "CONF", "FCOM",
  "ORDN", "NATU", "EMIG", "IMMI", "CENS", "PROB", "WILL", "GRAD", "RETI", "EVEN", "FACT", "RESI", "EDUC",
  "OCCU", "RELI", "NATI", "PROP", "DSCR", "SSN", "NCHI", "NMR", "CAST", "IDNO",
]);
/** Event types of Stemma84 that GEDCOM does not have: written as EVEN, with their type under _STEMMA. */
export const OWN_EVENTS: Record<string, string> = { MILI: MILITARY_NOTE.fr };
const FAMILY_EVENTS = new Set(["MARR", "MARB", "MARC", "MARL", "MARS", "ENGA", "DIV", "DIVF", "ANUL", "EVEN", "CENS", "RESI"]);

/** Tags read from an event; others are kept as found. */
const EVENT_TAGS = new Set(["DATE", "PLAC", "TYPE", "CAUS", "AGE", "NOTE", "SOUR", "RESN", "_FNA", "_RECH", "HUSB", "WIFE", "ADDR", "_ETI", "ASSO", "_ASSO", "_STEMMA"]);

/** Étiquettes libres (_ETI) d'un enregistrement, séparées par des virgules. */
function tagsOf(node: GedcomNode): string | null {
  const tags = node.children.filter((c) => c.tag === "_ETI").map((c) => c.value.trim().replace(/,/g, " ")).filter(Boolean);
  return tags.length ? [...new Set(tags)].join(", ") : null;
}

const RESEARCH_STATES: Record<string, string> = { YES: "to_do", IN_PROGRESS: "in_progress", NO: "done" };

/** Default order of the parts of a place in a Heredis export. */
const DEFAULT_PLACE_FORM = ["town", "area code", "county", "region", "country", "subdivision"];

interface Context {
  now: string;
  clock: () => string;
  rows: Record<TableName, Row[]>;
  report: ImportReport;
  personIds: Map<string, string>;
  familyIds: Map<string, string>;
  sourceIds: Map<string, string>;
  repositoryIds: Map<string, string>;
  noteTexts: Map<string, string>;
  placeIds: Map<string, string>;
  placeForm: string[];
  /** Database id of every record by its identifier in the file, to keep pointers valid in what is kept as found. */
  recordIds: Map<string, string>;
  /** Sex of the persons ("M", "F"), by identifier in the file. */
  sexes: Map<string, string>;
  hasFile?: (path: string) => boolean;
  media: ImportMedia[];
  /** Persons who already have their portrait. */
  portraits: Set<string>;
}

function uuid(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Version stamps of imported rows: the import time followed by a counter, so
 * that they sort after each other and before any later change.
 */
function importClock(node: string, now: string): () => string {
  let n = 0;
  return () => `${now}-${String(n++).padStart(8, "0")}-${node}`;
}

function meta(ctx: Context, record?: GedcomNode): Row {
  const created = gedcomTimestamp(child(record, "_CREA")) ?? ctx.now;
  const updated = gedcomTimestamp(child(record, "CHAN")) ?? created;
  return { created_at: created, updated_at: updated, version: ctx.clock(), deleted_at: null };
}

/** "_CREA" or "CHAN" node with DATE and TIME -> ISO timestamp. */
function gedcomTimestamp(node: GedcomNode | undefined): string | null {
  const date = child(node, "DATE");
  const key = dateSortKey(date?.value);
  if (!key || key.includes("-00")) return null;
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(childValue(date, "TIME") ?? "");
  const hh = time ? time[1]!.padStart(2, "0") : "00";
  return `${key}T${hh}:${time?.[2] ?? "00"}:${time?.[3] ?? "00"}.000Z`;
}

/**
 * "@I12@" becomes "@<database id>@" in what is kept as found: the export numbers
 * the records again, and "I12" would then be somebody else.
 */
function stablePointers(ctx: Context, node: GedcomNode): GedcomNode {
  const id = ctx.recordIds.get(pointer(node.value) ?? "");
  return { ...node, value: id ? `@${id}@` : node.value, children: node.children.map((c) => stablePointers(ctx, c)) };
}

function keepAsFound(ctx: Context, table: TableName, ownerId: string, found: GedcomNode[], path: string): void {
  // Submitters are not kept: a link to one would point to nothing.
  const nodes = found.filter((n) => !["SUBM", "ANCI", "DESI"].includes(n.tag));
  if (nodes.length === 0) return;
  for (const n of nodes) {
    const key = `${path}.${n.tag}`;
    ctx.report.keptAsFound[key] = (ctx.report.keptAsFound[key] ?? 0) + 1;
  }
  ctx.rows.gedcom_extras.push({
    id: uuid(),
    owner_table: table,
    owner_id: ownerId,
    gedcom: nodes.map((n) => toGedcomText(stablePointers(ctx, n), 1)).join("\n"),
    ...meta(ctx),
  });
}

/** Text of NOTE children, following pointers to NOTE records. */
function notesOf(ctx: Context, node: GedcomNode): string | null {
  const texts = node.children
    .filter((c) => c.tag === "NOTE")
    .map((c) => {
      const ref = pointer(c.value);
      return ref ? (ctx.noteTexts.get(ref) ?? "") : c.value;
    })
    .filter((t) => t.trim() !== "");
  return texts.length ? texts.join("\n\n") : null;
}

const isPrivate = (node: GedcomNode) => {
  const resn = childValue(node, "RESN")?.toLowerCase();
  return resn === "privacy" || resn === "confidential" ? 1 : 0;
};

/** "N43.9000" -> 43.9, "W1.5" -> -1.5. */
function coordinate(value: string | undefined): number | null {
  const m = value ? /^([NSEW])?\s*(-?\d+(?:\.\d+)?)$/i.exec(value.trim()) : null;
  if (!m) return null;
  const n = Number(m[2]);
  return m[1] && /[SW]/i.test(m[1]) ? -n : n;
}

/** Finds or creates the place of a PLAC node; returns its id and the subdivision (hamlet, street...). */
function place(ctx: Context, plac: GedcomNode | undefined): { id: string | null; detail: string | null } {
  if (!plac || plac.value.trim() === "") return { id: null, detail: null };
  const parts = plac.value.split(",").map((p) => p.trim());
  const part = (name: string) => {
    const i = ctx.placeForm.indexOf(name);
    return i >= 0 ? parts[i] || null : null;
  };
  // Older files without a FORM: "Town, ..., Country" read from both ends.
  const town = part("town") ?? parts[0] ?? "";
  const detail = part("subdivision");
  const key = parts.filter((_, i) => ctx.placeForm[i] !== "subdivision").join(",").toLowerCase();
  const known = ctx.placeIds.get(key);
  if (known) return { id: known, detail };
  if (!town) return { id: null, detail };
  const id = uuid();
  ctx.placeIds.set(key, id);
  const map = child(plac, "MAP");
  const code = part("area code");
  ctx.rows.places.push({
    id,
    name: town,
    postal_code: code,
    department_code: null,
    department_name: part("county"),
    region_name: part("region"),
    insee_code: null,
    country: part("country") ?? "France",
    latitude: coordinate(childValue(map, "LATI")),
    longitude: coordinate(childValue(map, "LONG")),
    merged_into_id: null,
    keep_case: 0,
    ...meta(ctx),
  });
  return { id, detail };
}

type CitationOwner = { event_id?: string; person_id?: string; family_id?: string };

function citationRow(ctx: Context, sourceId: string, owner: CitationOwner, values: { quality: number; evidence: string; note: string | null }): Row {
  return {
    id: uuid(),
    source_id: sourceId,
    event_id: owner.event_id ?? null,
    person_id: owner.person_id ?? null,
    family_id: owner.family_id ?? null,
    ...values,
    ...meta(ctx),
  };
}

const PORTRAIT = /\.(jpe?g|png|webp)$/i;

/**
 * Images (OBJE) of a record, when their files came with the GEDCOM. Those of a
 * source go to it; the first one of a person is the portrait; any other needs a
 * source to be seen in Stemma84: the first one cited there, else a new one named
 * after the image. Returns the OBJE nodes left to keep as found.
 */
function mediaOf(ctx: Context, node: GedcomNode, owner: { source_id?: string } & CitationOwner): GedcomNode[] {
  const nodes = node.children.filter((c) => c.tag === "OBJE");
  if (!ctx.hasFile) return nodes;
  const fileOf = (n: GedcomNode) => childValue(n, "FILE");
  const found = nodes.filter((n) => fileOf(n) !== undefined && ctx.hasFile!(fileOf(n)!));
  const main = owner.person_id && !owner.event_id ? (found.find((n) => childValue(n, "_PRIM") === "Y") ?? found.find((n) => childValue(n, "_PRIM") !== "N")) : undefined;
  for (const n of found) {
    const path = fileOf(n)!;
    const title = childValue(n, "TITL") ?? null;
    if (n === main && PORTRAIT.test(path) && !ctx.portraits.has(owner.person_id!)) {
      ctx.portraits.add(owner.person_id!);
      ctx.media.push({ path, title, source_id: null, person_id: owner.person_id! });
      continue;
    }
    let sourceId = owner.source_id;
    if (!sourceId) {
      const same = (c: Row) => (owner.event_id ? c.event_id === owner.event_id : owner.person_id ? c.person_id === owner.person_id : c.family_id === owner.family_id);
      sourceId = ctx.rows.citations.find(same)?.source_id as string | undefined;
    }
    if (!sourceId) {
      sourceId = uuid();
      const name = title ?? path.split(/[\\/]/).pop()!;
      ctx.rows.sources.push(sourceRow(ctx, sourceId, name, { level: 0, tag: "SOUR", value: "", children: [], line: n.line }));
      ctx.rows.citations.push(citationRow(ctx, sourceId, owner, { quality: 2, evidence: "unknown", note: null }));
    }
    if (!ctx.media.some((m) => m.path === path && m.source_id === sourceId)) ctx.media.push({ path, title, source_id: sourceId, person_id: null });
  }
  const left = nodes.filter((n) => !found.includes(n));
  ctx.report.missingMedia += left.length;
  return left;
}

/**
 * Images of a place record (_LOC, an extension several programs share). Without the
 * files there is nothing to keep: places come from the events. Returns false when
 * the record says nothing Stemma84 can use.
 */
function placeRecord(ctx: Context, node: GedcomNode): boolean {
  const nodes = node.children.filter((c) => c.tag === "OBJE");
  if (!ctx.hasFile || nodes.length === 0) return false;
  const found = nodes.filter((n) => ctx.hasFile!(childValue(n, "FILE") ?? ""));
  ctx.report.missingMedia += nodes.length - found.length;
  // Without PLAC (other programs), the name alone would make another place of the same town.
  const id = found.length ? place(ctx, child(node, "PLAC")).id : null;
  if (!id) return false;
  for (const n of found) {
    const own = child(n, "_STEMMA");
    const title = childValue(n, "TITL") ?? null;
    const path = childValue(n, "FILE")!;
    ctx.media.push({
      path,
      title,
      source_id: null,
      person_id: null,
      place: {
        place_id: id,
        kind: childValue(own, "KIND") || null,
        title: own ? childValue(own, "CAPT") || null : title,
        date: childValue(own, "DAY") || null,
        provenance: childValue(own, "PROV") || null,
        detail: childValue(own, "SUBD") || null,
        is_private: childValue(own, "PRIV") ? 1 : 0,
      },
    });
  }
  return true;
}

/** Role of an associated person, from GEDCOM 7 (ROLE) or 5.5.1 (RELA, free text). */
function participantRole(node: GedcomNode, sex: string): { role: string; note: string | null } {
  const code = childValue(node, "ROLE")?.toUpperCase();
  const phrase = childValue(child(node, "ROLE"), "PHRASE") ?? childValue(child(node, "ROLE"), "_PHRASE") ?? childValue(node, "RELA") ?? null;
  const godparent = sex === "F" ? "godmother" : "godfather";
  if (code === "WITN") return { role: "witness", note: phrase };
  if (code === "GODP") return { role: godparent, note: phrase };
  if (code === "OFFICIATOR" || code === "CLERGY") return { role: "officiant", note: phrase };
  const text = (phrase ?? "").toLowerCase();
  if (/t[ée]moin|witness/.test(text)) return { role: "witness", note: null };
  if (/marraine|godmother/.test(text)) return { role: "godmother", note: null };
  if (/parrain|godfather/.test(text)) return { role: "godfather", note: null };
  if (/godparent/.test(text)) return { role: godparent, note: null };
  if (text === DECLARANT.toLowerCase() || /^d[ée]clarant|informant/.test(text)) return { role: "declarant", note: null };
  if (/officiant|officiator|clergy|c[ée]l[ée]brant/.test(text)) return { role: "officiant", note: null };
  return { role: "other", note: phrase ?? (code ? (ROLE_WORDS[code] ?? null) : null) };
}

/** Persons associated with an event (witness, godparent…). Returns the nodes that name nobody of the tree. */
function participants(ctx: Context, node: GedcomNode, eventId: string): GedcomNode[] {
  const left: GedcomNode[] = [];
  for (const asso of node.children.filter((c) => c.tag === "ASSO" || c.tag === "_ASSO")) {
    const ref = pointer(asso.value);
    const personId = ref ? ctx.personIds.get(ref) : undefined;
    if (!personId) {
      left.push(asso);
      continue;
    }
    const { role, note } = participantRole(asso, ctx.sexes.get(ref!) ?? "");
    const text = [note, childValue(asso, "PHRASE") ?? childValue(asso, "_PHRASE"), notesOf(ctx, asso)].filter(Boolean).join("\n");
    ctx.rows.event_participants.push({ id: uuid(), event_id: eventId, person_id: personId, role, note: text || null, signed: null, ...meta(ctx) });
  }
  return left;
}

function citation(ctx: Context, sour: GedcomNode, owner: CitationOwner): void {
  let sourceId = ctx.sourceIds.get(pointer(sour.value) ?? "");
  if (!sourceId) {
    // Source written in place ("2 SOUR Registre de ..."): becomes a source of its own.
    if (pointer(sour.value) || sour.value.trim() === "") {
      warn(ctx, "unknwithNamessource", { line: sour.line, ref: sour.value }, `Ligne ${sour.line} : source inconnue ${sour.value}, citation ignorée.`);
      return;
    }
    sourceId = uuid();
    ctx.rows.sources.push(sourceRow(ctx, sourceId, sour.value.trim(), sour));
  }
  const quality = Number(childValue(sour, "QUAY"));
  const evid = childValue(child(sour, "_QUAL"), "_EVID");
  const page = childValue(sour, "PAGE");
  const note = [page, notesOf(ctx, sour)].filter(Boolean).join("\n") || null;
  ctx.rows.citations.push(
    citationRow(ctx, sourceId, owner, {
      quality: childValue(sour, "QUAY") && Number.isInteger(quality) && quality >= 0 && quality <= 3 ? quality : 2,
      evidence: evid === "D" ? "direct" : evid === "I" ? "indirect" : "unknown",
      note,
    }),
  );
  mediaOf(ctx, sour, { source_id: sourceId });
}

const SOURCE_KINDS = ["civil", "parish", "military", "notarial", "census", "press", "other"];
const SOURCE_NATURES = ["original", "copy", "index", "transcription", "other"];
/** Une valeur de la liste permise, sinon la valeur par défaut. */
const oneOf = (value: string | undefined, allowed: string[], fallback: string) => (value && allowed.includes(value) ? value : fallback);

function sourceRow(ctx: Context, id: string, title: string, node: GedcomNode): Row {
  const repo = child(node, "REPO");
  const certainty = Number(childValue(node, "QUAY"));
  const date = childValue(node, "DATE");
  // Ce que Stemma84 a écrit lui-même à l'export (voir export.ts).
  const own = child(node, "_STEMMA");
  return {
    id,
    kind: oneOf(childValue(own, "KIND"), SOURCE_KINDS, "other"),
    title,
    repository_id: ctx.repositoryIds.get(pointer(repo?.value) ?? "") ?? null,
    call_number: childValue(repo, "CALN") ?? null,
    view: childValue(own, "VIEW") ?? null,
    record_number: childValue(own, "NUMB") ?? null,
    document_date_gedcom: date ?? null,
    document_date_sort: dateSortKey(date),
    url: childValue(node, "WWW") ?? null,
    transcription: childValue(child(node, "DATA"), "TEXT") ?? childValue(node, "TEXT") ?? null,
    certainty: Number.isInteger(certainty) && certainty >= 0 && certainty <= 3 ? certainty : 3,
    nature: oneOf(childValue(own, "NATURE"), SOURCE_NATURES, "original"),
    document: childValue(node, "TYPE") ?? null,
    author: childValue(node, "AUTH") ?? null,
    classification: childValue(own, "CLAS") ?? null,
    page: childValue(own, "PAGE") ?? null,
    press_column: childValue(own, "COLN") ?? null,
    article_genre: (PRESS_GENRES as readonly string[]).includes(childValue(own, "GENRE") ?? "") ? childValue(own, "GENRE")! : null,
    is_private: isPrivate(node),
    notes: notesOf(ctx, node),
    ...meta(ctx, node),
  };
}

/**
 * A _RECH, on a person, a couple or an event. Heredis's research notes stay
 * notes of kind "research": they are the user's own notes, never turned into
 * research tasks. Only a task exported by Stemma84 (marked _STEMMA TASK)
 * comes back as a task.
 */
function research(ctx: Context, rech: GedcomNode, owner: { person_id?: string; family_id?: string; event_type?: string }): void {
  const lines = [
    ["Projet", childValue(rech, "_PROJ")],
    ["Type", childValue(rech, "TYPE")],
    ["Référence", childValue(rech, "REFN")],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `${k} : ${v}`);
  const note = notesOf(ctx, rech);
  if (childValue(rech, "_STEMMA") !== "TASK") {
    // Note de recherche : la date, le lieu et le site notés dans Heredis restent lisibles dans le texte.
    const where = [
      ["Date", childValue(rech, "DATE")],
      ["Lieu", childValue(rech, "PLAC")],
      ["Site", childValue(rech, "WWW")],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => `${k} : ${v}`);
    const text = [...lines, ...where, note].filter(Boolean).join("\n");
    if (!text) return;
    ctx.rows.notes.push({
      id: uuid(),
      kind: "research",
      person_id: owner.person_id ?? null,
      family_id: owner.family_id ?? null,
      // Une note posée sur un acte garde le nom de l'acte en titre.
      title: owner.event_type ? (DOCUMENT_WORDS[owner.event_type] ?? owner.event_type) : null,
      text,
      is_private: 0,
      ...meta(ctx),
    });
    return;
  }
  ctx.rows.research_tasks.push({
    id: uuid(),
    priority: 3,
    person_id: owner.person_id ?? null,
    family_id: owner.family_id ?? null,
    event_type: owner.event_type ?? null,
    expected_date: childValue(rech, "DATE") ?? null,
    place_id: null,
    department_code: null,
    where_to_search: childValue(rech, "PLAC") ?? null,
    register: null,
    estimated_view: null,
    register_reliability: null,
    landmark: null,
    url: childValue(rech, "WWW") ?? null,
    to_compare: null,
    origin: "Import GEDCOM",
    status: "todo",
    found_call_number: null,
    result_source_id: null,
    notes: [...lines, note].filter(Boolean).join("\n") || null,
    ...meta(ctx),
  });
}

/**
 * Cause écrite dans le fichier. « Y » seul n'en est pas une : des logiciels
 * (MyHeritage, Family Tree) l'écrivent pour dire que l'événement a eu lieu.
 */
function causeOf(node: GedcomNode): string | null {
  const cause = childValue(node, "CAUS")?.trim();
  return cause && cause.toUpperCase() !== "Y" ? cause : null;
}

/** Events whose meaning is in TYPE; their value then says more about them. */
const TYPED = new Set(["EVEN", "FACT"]);

function event(ctx: Context, node: GedcomNode, owner: { person_id?: string; family_id?: string }, path: string): void {
  const id = uuid();
  const date = child(node, "DATE");
  // GEDCOM 7: the date as the record words it ("le jour de la Saint-Jean").
  const datePhrase = childValue(date, "_PHRASE");
  if (date && date.value && !parseGedcomDate(date.value)) {
    ctx.report.unreadableDates++;
    warn(ctx, "unreadable_date", { line: date.line, date: date.value }, `Ligne ${date.line} : date « ${date.value} » non comprise, gardée telle quelle.`);
  }
  const plac = place(ctx, child(node, "PLAC"));
  // Coordonnées de la précision du lieu (hameau, rue), écrites par Heredis sous PLAC._SUBMAP.
  const submap = child(child(node, "PLAC"), "_SUBMAP");
  // "Service militaire", which GEDCOM has no tag for (see OWN_EVENTS).
  const kind = childValue(child(node, "_STEMMA"), "KIND");
  const own = node.tag === "EVEN" && kind && OWN_EVENTS[kind] ? kind : null;
  const details = [
    node.value && node.value !== "Y" && node.tag !== "OCCU" && (!TYPED.has(node.tag) || own || (childValue(node, "TYPE") && childValue(node, "TYPE") !== node.value)) ? node.value : null,
    causeOf(node) ? `Cause : ${causeOf(node)}` : null,
    childValue(node, "ADDR") ? `Adresse : ${childValue(node, "ADDR")}` : null,
    datePhrase ? `${DATE_PHRASE} ${datePhrase}` : null,
  ].filter(Boolean);
  // EVEN and FACT carry their meaning in TYPE; for other events TYPE refines (religious marriage...).
  const written = childValue(node, "TYPE");
  const type = own && written === OWN_EVENTS[own] ? undefined : written;
  // Pour une profession, le libellé est le métier lui-même (« Laboureur ») ; les suivants sont ajoutés plus bas.
  const jobs = node.tag === "OCCU" ? splitOccupations(node.value.trim() || type) : [];
  const row: Row = {
    id,
    type: own ?? node.tag,
    label: node.tag === "OCCU" ? (jobs[0] ?? null) : (type ?? (TYPED.has(node.tag) && !own ? node.value || null : null)),
    person_id: owner.person_id ?? null,
    family_id: owner.family_id ?? null,
    date_gedcom: date?.value || null,
    date_sort: dateSortKey(date?.value),
    time: childValue(date, "TIME") ?? null,
    place_id: plac.id,
    place_detail: plac.detail,
    place_detail_latitude: coordinate(childValue(submap, "LATI")),
    place_detail_longitude: coordinate(childValue(submap, "LONG")),
    tags: tagsOf(node),
    details: details.length ? details.join("\n") : null,
    // Âge déclaré dans l'acte, gardé tel que le fichier l'écrit (« 35y », « 35 ans »…).
    age: childValue(node, "AGE")?.trim() || null,
    husband_age: childValue(child(node, "HUSB"), "AGE")?.trim() || null,
    wife_age: childValue(child(node, "WIFE"), "AGE")?.trim() || null,
    is_private: isPrivate(node),
    research_state: RESEARCH_STATES[childValue(node, "_FNA") ?? ""] ?? "done",
    notes: notesOf(ctx, node),
    ...meta(ctx),
  };
  ctx.rows.events.push(row);
  for (const sour of node.children.filter((c) => c.tag === "SOUR")) citation(ctx, sour, { event_id: id });
  for (const rech of node.children.filter((c) => c.tag === "_RECH")) {
    research(ctx, rech, { ...owner, event_type: node.tag });
  }
  const kept = [...node.children.filter((c) => !EVENT_TAGS.has(c.tag) && c.tag !== "OBJE"), ...participants(ctx, node, id), ...mediaOf(ctx, node, { event_id: id })];
  // Places: MAP and _SUBMAP are read; others are kept.
  const placeExtras = (child(node, "PLAC")?.children ?? []).filter((c) => c.tag !== "MAP" && c.tag !== "_SUBMAP");
  if (placeExtras.length) kept.push({ ...child(node, "PLAC")!, children: placeExtras });
  keepAsFound(ctx, "events", id, kept, `${path}.${node.tag}`);
  // « Menuisier, Cultivateur » : un événement par métier, avec la même date, le même lieu et les mêmes sources.
  const cited = jobs.length > 1 ? ctx.rows.citations.filter((c) => c.event_id === id) : [];
  for (const label of jobs.slice(1)) {
    const copy = uuid();
    ctx.rows.events.push({ ...row, id: copy, label, details: null, notes: null });
    for (const c of cited) ctx.rows.citations.push({ ...c, id: uuid(), event_id: copy });
  }
}

/** "Jean Pierre /DUPONT/" and its GIVN / SURN parts. */
function nameRow(ctx: Context, personId: string, node: GedcomNode, position: number): Row {
  const m = /^([^/]*)\/([^/]*)\/?(.*)$/.exec(node.value);
  const given = childValue(node, "GIVN") ?? (m ? m[1]!.trim() : node.value.trim());
  const surname = childValue(node, "SURN") ?? (m ? m[2]!.trim() : "");
  const type = childValue(node, "TYPE")?.toLowerCase();
  return {
    id: uuid(),
    person_id: personId,
    position,
    given,
    surname,
    nickname: childValue(node, "NICK") ?? null,
    kind: position === 0 ? "birth" : type === "married" ? "married" : type === "aka" ? "alias" : "other",
    ...meta(ctx),
  };
}

const PERSON_TAGS = new Set(["NAME", "SEX", "FAMS", "FAMC", "NOTE", "SOUR", "RESN", "REFN", "_RECH", "_FIL", "_CREA", "CHAN", "_STEMMA", "_CLS", "_ULS", "_ETI"]);

function person(ctx: Context, node: GedcomNode): void {
  const id = ctx.personIds.get(node.xref!)!;
  const names = node.children.filter((c) => c.tag === "NAME");
  const sex = childValue(node, "SEX")?.toUpperCase();
  // Étiquettes, fiche terminée et Sosa écrits par l'export de Stemma84.
  const own = child(node, "_STEMMA");
  const labels = new Set((childValue(own, "LABEL") ?? "").split(",").map((l) => l.trim()));
  // Cases de Heredis : _CLS « sans descendance », _ULS « sans union ».
  const heredis: Record<string, string> = { no_descendants: "_CLS", no_union: "_ULS" };
  const flag = (column: string) =>
    labels.has(STEMMA_LABELS[column]!) || (heredis[column] && childValue(node, heredis[column]!)?.toUpperCase() === "YES") ? 1 : 0;
  const sosa = Number(childValue(own, "SOSA"));
  ctx.rows.persons.push({
    id,
    sex: sex === "M" || sex === "F" ? sex : "U",
    occupation: null,
    title: names.map((n) => childValue(n, "NPFX")).find(Boolean) ?? null,
    signature: "unknown",
    suffix: names.map((n) => childValue(n, "NSFX")).find(Boolean) ?? null,
    personal_number: childValue(node, "REFN") ?? null,
    father_unfindable: flag("father_unfindable"),
    mother_unfindable: flag("mother_unfindable"),
    no_descendants: flag("no_descendants"),
    no_union: flag("no_union"),
    is_secondary: flag("is_secondary"),
    is_marked: flag("is_marked"),
    died_for_france: flag("died_for_france"),
    is_private: isPrivate(node),
    is_complete: childValue(own, "COMPLETE") === "Y" ? 1 : 0,
    sosa: Number.isInteger(sosa) && sosa > 0 ? sosa : null,
    tags: tagsOf(node),
    ...meta(ctx, node),
  });
  names.forEach((n, i) => ctx.rows.person_names.push(nameRow(ctx, id, n, i)));
  if (names.length === 0) warn(ctx, "no_name", { line: node.line }, `Ligne ${node.line} : personne sans nom.`);

  for (const c of node.children) {
    if (PERSON_EVENTS.has(c.tag) || OWN_EVENTS[c.tag]) event(ctx, c, { person_id: id }, "INDI");
  }
  // The sources and notes of a name are those of the person: Stemma84 has none on names.
  const withNames = [node, ...names];
  for (const sour of withNames.flatMap((n) => n.children.filter((c) => c.tag === "SOUR"))) citation(ctx, sour, { person_id: id });
  const text = withNames.map((n) => notesOf(ctx, n)).filter(Boolean).join("\n\n");
  if (text) ctx.rows.notes.push({ id: uuid(), kind: "general", person_id: id, family_id: null, title: null, text, is_private: 0, ...meta(ctx) });
  for (const rech of node.children.filter((c) => c.tag === "_RECH")) research(ctx, rech, { person_id: id });

  const nameExtras = names.flatMap((n) => n.children.filter((c) => !["GIVN", "SURN", "NICK", "NPFX", "NSFX", "TYPE", "SOUR", "NOTE"].includes(c.tag)));
  const kept = node.children.filter((c) => !PERSON_TAGS.has(c.tag) && !PERSON_EVENTS.has(c.tag) && !OWN_EVENTS[c.tag] && c.tag !== "OBJE");
  keepAsFound(ctx, "persons", id, [...kept, ...mediaOf(ctx, node, { person_id: id }), ...nameExtras], "INDI");
}

const FAMILY_TAGS = new Set(["HUSB", "WIFE", "CHIL", "NOTE", "SOUR", "RESN", "_UST", "_RECH", "_CREA", "CHAN", "NCHI"]);

function family(ctx: Context, node: GedcomNode, filiation: Map<string, string>): void {
  const id = ctx.familyIds.get(node.xref!)!;
  const partner = (tag: string) => {
    const ref = pointer(childValue(node, tag));
    if (ref && !ctx.personIds.has(ref)) warn(ctx, "missing_person", { line: node.line, ref: `@${ref}@` }, `Ligne ${node.line} : personne @${ref}@ introuvable.`);
    return ref ? (ctx.personIds.get(ref) ?? null) : null;
  };
  const status = childValue(node, "_UST");
  const married = status === "MARRIED" || node.children.some((c) => c.tag === "MARR" || c.tag === "MARB");
  ctx.rows.families.push({
    id,
    partner1_id: partner("HUSB"),
    partner2_id: partner("WIFE"),
    kind: married ? "married" : status === "COMMON_LAW" ? "unmarried" : "unknown",
    ...meta(ctx, node),
  });
  node.children
    .filter((c) => c.tag === "CHIL")
    .forEach((c, position) => {
      const ref = pointer(c.value);
      const childId = ref ? ctx.personIds.get(ref) : undefined;
      if (!childId) {
        warn(ctx, "missing_child", { line: c.line, ref: c.value }, `Ligne ${c.line} : enfant ${c.value} introuvable.`);
        return;
      }
      ctx.rows.family_children.push({
        id: uuid(),
        family_id: id,
        child_id: childId,
        relation: filiation.get(`${ref}|${node.xref}`) ?? "biological",
        position,
        ...meta(ctx),
      });
    });
  for (const c of node.children) if (FAMILY_EVENTS.has(c.tag)) event(ctx, c, { family_id: id }, "FAM");
  for (const sour of node.children.filter((c) => c.tag === "SOUR")) citation(ctx, sour, { family_id: id });
  const text = notesOf(ctx, node);
  if (text) ctx.rows.notes.push({ id: uuid(), kind: "general", person_id: null, family_id: id, title: null, text, is_private: 0, ...meta(ctx) });
  for (const rech of node.children.filter((c) => c.tag === "_RECH")) research(ctx, rech, { family_id: id });
  const kept = node.children.filter((c) => !FAMILY_TAGS.has(c.tag) && !FAMILY_EVENTS.has(c.tag) && c.tag !== "OBJE");
  const statusKept = status && status !== "MARRIED" && status !== "COMMON_LAW" ? node.children.filter((c) => c.tag === "_UST") : [];
  keepAsFound(ctx, "families", id, [...kept, ...mediaOf(ctx, node, { family_id: id }), ...statusKept], "FAM");
}

/** How each child is attached to each family: FAMC.PEDI, and Heredis' _FIL. */
function filiations(records: GedcomNode[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const indi of records.filter((r) => r.tag === "INDI" && r.xref)) {
    const fil = childValue(indi, "_FIL");
    for (const famc of indi.children.filter((c) => c.tag === "FAMC")) {
      const fam = pointer(famc.value);
      if (!fam) continue;
      const pedi = childValue(famc, "PEDI")?.toLowerCase();
      const relation =
        pedi === "adopted" ? "adopted" : pedi === "foster" ? "foster" : pedi === "birth" ? "biological"
        : fil === "RELATIONSHIP_UNKNOW" || fil === "RELATIONSHIP_UNKNOWN" ? "unknown"
        : fil === "LEGITIMIZED_CHILD" || fil === "LEGITIMATED_CHILD" ? "legitimated"
        : fil === "ADOPTED_CHILD" ? "adopted"
        : "biological";
      out.set(`${indi.xref}|${fam}`, relation);
    }
  }
  return out;
}

function repositoryKind(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("archives départementales") || /\bad\s?\d/.test(n)) return "AD";
  if (n.includes("archives municipales") || n.includes("archives communales")) return "AM";
  if (n.includes("archives nationales")) return "AN";
  if (n.includes("service historique de la défense")) return "SHD";
  return "other";
}

/** Converts the text of a GEDCOM file. Throws only if it is not a GEDCOM file at all. */
export function importGedcom(text: string, options: { now?: string; node?: string; hasFile?: (path: string) => boolean } = {}): ImportResult {
  const version7 = isGedcom7(text);
  const read = parseGedcom(text, { version7 });
  const parsed = { problems: read.problems, records: inlineMedia(version7 ? fromGedcom7(read.records) : read.records) };
  if (!parsed.records.some((r) => r.tag === "HEAD") && !parsed.records.some((r) => r.tag === "INDI")) {
    throw new Error("Ce fichier n'est pas un fichier GEDCOM.");
  }
  const now = options.now ?? new Date().toISOString();
  const rows = Object.fromEntries(IMPORT_TABLES.map((t) => [t, [] as Row[]])) as Record<TableName, Row[]>;
  const head = parsed.records.find((r) => r.tag === "HEAD");
  const form = childValue(child(head, "PLAC"), "FORM");
  const ctx: Context = {
    now,
    clock: importClock(options.node ?? "import", now),
    rows,
    report: {
      gedcomVersion: childValue(child(head, "GEDC"), "VERS") ?? null,
      sourceSoftware: childValue(child(head, "SOUR"), "NAME") ?? childValue(head, "SOUR") ?? null,
      counts: {},
      warnings: parsed.problems.map((p) => `Ligne ${p.line} : ${p.message}.`),
      notices: parsed.problems.map((p) => ({ code: p.code, values: { line: p.line } })),
      keptAsFound: {},
      unreadableDates: 0,
      missingMedia: 0,
    },
    personIds: new Map(),
    familyIds: new Map(),
    sourceIds: new Map(),
    repositoryIds: new Map(),
    noteTexts: new Map(),
    placeIds: new Map(),
    placeForm: form ? form.split(",").map((p) => p.trim().toLowerCase()) : DEFAULT_PLACE_FORM,
    recordIds: new Map(),
    sexes: new Map(),
    hasFile: options.hasFile,
    media: [],
    portraits: new Set(),
  };
  const charset = childValue(head, "CHAR");
  if (charset && !/^UTF-?8$/i.test(charset)) {
    warn(ctx, "charset", { charset }, `Le fichier annonce le jeu de caractères ${charset} : les accents peuvent être abîmés. Réexportez-le en UTF-8.`);
  }

  // Identifiers first, so that records can point to records further down.
  for (const r of parsed.records) {
    if (!r.xref) continue;
    if (r.tag === "INDI") ctx.personIds.set(r.xref, uuid());
    else if (r.tag === "FAM") ctx.familyIds.set(r.xref, uuid());
    else if (r.tag === "NOTE") ctx.noteTexts.set(r.xref, r.value);
    if (r.tag === "INDI") ctx.sexes.set(r.xref, childValue(r, "SEX")?.toUpperCase() ?? "");
  }
  for (const ids of [ctx.personIds, ctx.familyIds]) for (const [ref, id] of ids) ctx.recordIds.set(ref, id);
  for (const r of parsed.records) {
    if (!r.xref) continue;
    if (r.tag === "REPO") ctx.repositoryIds.set(r.xref, uuid());
    else if (r.tag === "SOUR") ctx.sourceIds.set(r.xref, uuid());
  }
  for (const ids of [ctx.repositoryIds, ctx.sourceIds]) for (const [ref, id] of ids) ctx.recordIds.set(ref, id);
  for (const r of parsed.records.filter((r) => r.tag === "REPO" && r.xref)) {
    const id = ctx.repositoryIds.get(r.xref!)!;
    const name = childValue(r, "NAME") ?? "Dépôt sans nom";
    rows.repositories.push({
      id,
      name,
      kind: repositoryKind(name),
      // Le GEDCOM ne donne pas le département : lu dans le nom (« Archives départementales du Gard »).
      department_code: repositoryKind(name) === "AD" ? departmentCodeInText(name) : null,
      website: childValue(r, "WWW") ?? null,
      email: childValue(r, "EMAIL") ?? null,
      ...meta(ctx, r),
    });
    keepAsFound(ctx, "repositories", id, r.children.filter((c) => !["NAME", "WWW", "EMAIL", "_CREA", "CHAN"].includes(c.tag)), "REPO");
  }
  for (const r of parsed.records.filter((r) => r.tag === "SOUR" && r.xref)) {
    const id = ctx.sourceIds.get(r.xref!)!;
    const title = childValue(r, "TITL") ?? childValue(r, "ABBR") ?? "Source sans titre";
    const source = sourceRow(ctx, id, title, r);
    rows.sources.push(source);
    // Heredis range l'e-mail des archives dans la source : il va au dépôt (s'il n'en a pas), sinon en note.
    const email = childValue(r, "EMAIL")?.trim();
    if (email) {
      const repository = rows.repositories.find((x) => x.id === source.repository_id);
      if (repository && (!repository.email || repository.email === email)) repository.email = email;
      else source.notes = [source.notes, `E-mail : ${email}`].filter(Boolean).join("\n");
    }
    const known = ["OBJE", "TITL", "ABBR", "REPO", "QUAY", "DATE", "WWW", "EMAIL", "DATA", "TEXT", "TYPE", "AUTH", "NOTE", "RESN", "_CREA", "CHAN", "_STEMMA"];
    const kept = r.children.filter((c) => !known.includes(c.tag));
    kept.push(...mediaOf(ctx, r, { source_id: id }));
    // What DATA says beyond the transcription (events covered, agency) is kept.
    const data = child(r, "DATA");
    const dataExtras = (data?.children ?? []).filter((c) => c.tag !== "TEXT");
    if (dataExtras.length) kept.push({ ...data!, value: "", children: dataExtras });
    // The short title is kept when a full title exists, so that nothing is lost.
    if (childValue(r, "TITL") && childValue(r, "ABBR")) kept.push(child(r, "ABBR")!);
    const repo = child(r, "REPO");
    const repoExtras = (repo?.children ?? []).filter((c) => c.tag !== "CALN" || c.children.length > 0);
    if (repoExtras.length) kept.push({ ...repo!, children: repoExtras });
    keepAsFound(ctx, "sources", id, kept, "SOUR");
  }

  const fil = filiations(parsed.records);
  for (const r of parsed.records) {
    if (r.tag === "INDI" && r.xref) person(ctx, r);
  }
  for (const r of parsed.records) {
    if (r.tag === "FAM" && r.xref) family(ctx, r, fil);
  }
  const known = new Set(["HEAD", "TRLR", "INDI", "FAM", "SOUR", "REPO", "NOTE", "SUBM"]);
  for (const r of parsed.records.filter((r) => !known.has(r.tag))) {
    if (r.tag === "_LOC" && placeRecord(ctx, r)) continue;
    warn(ctx, "unsupported_record", { line: r.line, tag: r.tag }, `Ligne ${r.line} : enregistrement ${r.tag} non pris en charge, ignoré.`);
  }

  for (const t of IMPORT_TABLES) ctx.report.counts[t] = rows[t].length;
  ctx.report.counts.media = ctx.media.length;
  return { rows, media: ctx.media, report: ctx.report };
}
