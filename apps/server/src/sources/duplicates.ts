/**
 * Actes en double : la même source créée deux fois (par un import et par une
 * proposition, par exemple), l'une étant restée vide.
 *
 * L'IA peut proposer de supprimer la source vide (delete_source, routes/proposals.ts).
 * Rien ne doit se perdre : la suppression est refusée tant qu'il lui reste une
 * image, une citation, une transcription, des notes, une recherche ou un foyer
 * recensé (à supprimer d'abord, census/delete.ts). Le contrôle
 * est fait quand la proposition arrive, puis au moment de supprimer.
 */
import type { DatabaseSync } from "node:sqlite";
import { fold, longDate } from "@stemma84/core";
import { exists } from "../tree/write.ts";
import { mentionsOfSource } from "../persons/mentions.ts";
import { actType, citationSubjects } from "./titles.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v));
const countOf = (db: DatabaseSync, sql: string, id: string) => Number((db.prepare(sql).get(id) as Row).n);

export interface Remaining {
  images: number;
  citations: number;
  transcription: boolean;
  notes: boolean;
  research: number;
  /** Conclusions dont il est une preuve. */
  conclusions: number;
  /** Foyers recensés saisis d'après lui. */
  households: number;
  /** Acte notarié détaillé. */
  deeds: number;
}

/** Ce qui se perdrait en supprimant cette source. */
export function remainingIn(db: DatabaseSync, id: string): Remaining {
  const s = db.prepare("SELECT transcription, notes FROM sources WHERE id = ?").get(id) as Row | undefined;
  return {
    images: countOf(db, "SELECT COUNT(*) AS n FROM media WHERE source_id = ? AND deleted_at IS NULL", id),
    citations: countOf(db, "SELECT COUNT(*) AS n FROM citations WHERE source_id = ? AND deleted_at IS NULL", id),
    transcription: str(s?.transcription) !== null,
    notes: str(s?.notes) !== null,
    research: countOf(db, "SELECT COUNT(*) AS n FROM research_tasks WHERE result_source_id = ? AND deleted_at IS NULL", id),
    conclusions: countOf(db, "SELECT COUNT(*) AS n FROM conclusions k, json_each(k.evidence) j WHERE k.deleted_at IS NULL AND json_extract(j.value, '$.sourceId') = ?", id),
    households: countOf(db, "SELECT COUNT(*) AS n FROM census_households WHERE source_id = ? AND deleted_at IS NULL", id),
    deeds: countOf(db, "SELECT COUNT(*) AS n FROM deeds WHERE source_id = ? AND deleted_at IS NULL", id),
  };
}

/** Pourquoi cette source ne peut pas être supprimée comme doublon de l'autre ; null si elle le peut. */
export function duplicateRefusal(db: DatabaseSync, id: string, keepId: unknown): { error: string; remaining?: Remaining; householdIds?: string[] } | null {
  if (!exists(db, "sources", id)) return { error: "source_not_found" };
  if (typeof keepId !== "string" || !exists(db, "sources", keepId)) return { error: "keep_source_not_found" };
  if (id === keepId) return { error: "same_source" };
  const remaining = remainingIn(db, id);
  if (!Object.values(remaining).some(Boolean)) return null;
  // Les foyers à supprimer d'abord (delete_household).
  const householdIds = (db.prepare("SELECT id FROM census_households WHERE source_id = ? AND deleted_at IS NULL").all(id) as Row[]).map((h) => String(h.id));
  return { error: "source_not_empty", remaining, ...(householdIds.length ? { householdIds } : {}) };
}

export type SourceOrigin = "app" | "proposal" | "sync";

/**
 * D'où vient une source, d'après l'historique : enregistrée dans l'application,
 * proposition de l'IA, ou application Windows. null quand rien ne le dit (import
 * GEDCOM, création d'avant l'historique) : on ne devine pas.
 */
export function originOf(db: DatabaseSync, id: string): SourceOrigin | null {
  const first = db
    .prepare(
      `SELECT r.kind, c.payload, c.previous, r.created_at AS at, s.created_at FROM change_log c
       JOIN sources s ON s.id = c.row_id LEFT JOIN revisions r ON r.id = c.revision_id
       WHERE c.table_name = 'sources' AND c.row_id = ? ORDER BY c.seq LIMIT 1`,
    )
    .get(id) as Row | undefined;
  if (!first?.kind || first.payload === null || first.previous !== null) return null;
  if (first.kind === "sync") return "sync";
  // Première modification connue, mais bien après la création : elle ne dit rien de l'origine.
  if (Math.abs(Date.parse(String(first.at)) - Date.parse(String(first.created_at))) > 60_000) return null;
  return first.kind === "proposal" ? "proposal" : first.kind === "edit" ? "app" : null;
}

/** Une source en résumé, pour la comparer à une autre avant de supprimer un doublon. */
export function sourceSummary(db: DatabaseSync, id: string) {
  const s = db
    .prepare("SELECT s.*, r.name AS repository FROM sources s LEFT JOIN repositories r ON r.id = s.repository_id WHERE s.id = ? AND s.deleted_at IS NULL")
    .get(id) as Row | undefined;
  if (!s) return null;
  const images = db.prepare("SELECT id, mime_type FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position, created_at, rowid").all(id) as Row[];
  return {
    id,
    title: String(s.title),
    kind: String(s.kind),
    actType: actType(db, id, String(s.kind)),
    documentDate: longDate(str(s.document_date_gedcom)),
    repository: str(s.repository),
    callNumber: str(s.call_number),
    view: str(s.view),
    recordNumber: str(s.record_number),
    url: str(s.url),
    images: images.length,
    firstImageId: str(images.find((m) => m.mime_type !== "application/pdf" && m.mime_type !== "image/tiff")?.id),
    citations: citationSubjects(db, id).map((c) => ({ eventType: c.eventType, people: c.people.map((p) => [p.surname, p.given].filter(Boolean).join(" ")) })),
    mentions: [...new Set(mentionsOfSource(db, id).map((m) => [m.person.surname, m.person.given].filter(Boolean).join(" ")))],
    hasTranscription: str(s.transcription) !== null,
    hasNotes: str(s.notes) !== null,
    createdAt: String(s.created_at),
    origin: originOf(db, id),
  };
}

export interface DuplicateSources {
  sources: { id: string; title: string }[];
  callNumber: string;
  view: string;
  personIds: string[];
}

/**
 * Sources peut-être en double : même dépôt, même cote, même vue, type d'acte
 * compatible, et l'une n'est citée nulle part, ou les deux prouvent le même
 * événement. Une page porte souvent plusieurs actes : deux actes cités par des
 * événements différents, de numéros ou de dates différents, ne sont pas signalés.
 */
export function duplicateSources(db: DatabaseSync): DuplicateSources[] {
  const rows = db
    .prepare(
      `SELECT id, title, kind, repository_id, call_number, view, record_number, document_date_gedcom FROM sources
       WHERE deleted_at IS NULL AND trim(COALESCE(call_number, '')) <> '' AND trim(COALESCE(view, '')) <> '' ORDER BY created_at, rowid`,
    )
    .all() as Row[];
  const pages = new Map<string, Row[]>();
  for (const s of rows) {
    const key = [s.repository_id ?? "", fold(String(s.call_number)).trim(), fold(String(s.view)).trim()].join("|");
    pages.set(key, [...(pages.get(key) ?? []), s]);
  }
  const eventsOf = db.prepare(
    "SELECT DISTINCT c.event_id FROM citations c JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL WHERE c.source_id = ? AND c.deleted_at IS NULL AND c.evidence = 'direct'",
  );
  const out: DuplicateSources[] = [];
  for (const page of pages.values()) {
    if (page.length < 2) continue;
    const acts = page.map((s) => ({
      row: s,
      id: String(s.id),
      type: actType(db, String(s.id), String(s.kind)),
      cited: countOf(db, "SELECT COUNT(*) AS n FROM citations WHERE source_id = ? AND deleted_at IS NULL", String(s.id)) > 0,
      events: new Set((eventsOf.all(String(s.id)) as Row[]).map((e) => String(e.event_id))),
    }));
    const compatible = (a: unknown, b: unknown) => str(a) === null || str(b) === null || fold(String(a)) === fold(String(b));
    const reported = new Set<string>();
    for (const a of acts) {
      if (reported.has(a.id)) continue;
      const same = acts.filter(
        (b) =>
          b !== a && !reported.has(b.id) && compatible(a.type, b.type) && compatible(a.row.record_number, b.row.record_number) &&
          compatible(a.row.document_date_gedcom, b.row.document_date_gedcom) &&
          (!a.cited || [...a.events].some((e) => b.events.has(e))),
      );
      if (!same.length) continue;
      const group = [a, ...same];
      // Les sources déjà signalées ne le sont pas deux fois ; un acte cité peut en revanche avoir plusieurs doublons vides.
      for (const x of group) if (!x.cited || a.cited) reported.add(x.id);
      out.push({
        sources: group.slice(0, 8).map((x) => ({ id: x.id, title: String(x.row.title) })),
        callNumber: String(a.row.call_number).trim(),
        view: String(a.row.view).trim(),
        personIds: [...new Set(group.flatMap((x) => citationSubjects(db, x.id).flatMap((c) => c.personIds ?? [])))].slice(0, 12),
      });
    }
  }
  return out;
}
