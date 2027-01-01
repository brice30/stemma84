/**
 * Les recherches suivent les sources des actes.
 *
 * Une recherche « à faire » ou « en cours » vise un acte : celui d'une
 * personne ou d'un couple, d'un type donné (naissance, mariage…). Quand cet
 * acte reçoit une source citée, la recherche est trouvée : elle passe en
 * « found », avec la source (result_source_id) et ce qui la situe
 * (found_call_number : « cote 5 E 12, vue 71, acte n° 34 »), et l'état de
 * recherche de l'événement passe à « terminée ». Quand la dernière citation de
 * l'acte est retirée, la recherche fermée par cette source revient « à faire »,
 * et l'événement « à faire ».
 *
 * Quel acte ? Celui qu'elle désigne (event_id) quand elle en a un. Sinon, les
 * événements du même type de la même personne (ou du même couple) : un seul,
 * c'est lui, sauf si les dates se contredisent ; plusieurs (deux mariages), on
 * départage par la date attendue ; un doute, et rien n'est fermé. Les homonymes
 * ne se confondent pas : on compare des identifiants, jamais des noms.
 *
 * Appelé après chaque enregistrement qui touche une citation (edit.ts) : saisie
 * à la main, proposition acceptée, image rattachée, source supprimée.
 * `reconcile` applique la règle à toutes les recherches ouvertes, d'un coup
 * (Recherches → Rattraper), avec une liste à vérifier d'abord.
 * Aucune recherche n'est jamais supprimée ici.
 */
import type { DatabaseSync } from "node:sqlite";
import { dateSortKey } from "@stemma84/core";
import { updateRow } from "../tree/write.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const OPEN = ["todo", "in_progress"];

interface Task {
  id: string;
  person_id: string | null;
  family_id: string | null;
  event_type: string | null;
  event_id: string | null;
  expected_date: string | null;
  status: string;
  result_source_id: string | null;
}

/** Année et clé complète d'une date (« 1825-03-12 »), ou null. */
function dateOf(gedcom: string | null) {
  const key = dateSortKey(gedcom);
  if (!key) return null;
  return { key, year: key.slice(0, 4), precise: !key.endsWith("-00") };
}

/**
 * Deux dates compatibles ? Même jour si les deux sont précises ; même année
 * sinon. Une date absente ne contredit rien.
 */
function compatible(a: string | null, b: string | null): "same" | "unknown" | "different" {
  const x = dateOf(a);
  const y = dateOf(b);
  if (!x || !y) return "unknown";
  if (x.year !== y.year) return "different";
  if (x.precise && y.precise && x.key !== y.key) return "different";
  return "same";
}

const alive = (db: DatabaseSync, id: string) =>
  db.prepare("SELECT id, type, person_id, family_id, date_gedcom FROM events WHERE id = ? AND deleted_at IS NULL").get(id) as Row | undefined;

/**
 * L'événement que vise la recherche, ou null quand on ne peut pas le dire sans
 * doute. `reason` dit pourquoi (pour la liste du rattrapage).
 */
export function eventOfTask(db: DatabaseSync, task: Task): { eventId: string | null; reason: "linked" | "only" | "date" | "none" | "ambiguous" | "date_mismatch" } {
  if (task.event_id) {
    const e = alive(db, task.event_id);
    if (e) return { eventId: String(e.id), reason: "linked" };
  }
  if (!task.event_type || (!task.person_id && !task.family_id)) return { eventId: null, reason: "none" };
  let candidates = (
    task.person_id
      ? db.prepare("SELECT id, date_gedcom FROM events WHERE deleted_at IS NULL AND type = ? AND person_id = ?").all(task.event_type, task.person_id)
      : db.prepare("SELECT id, date_gedcom FROM events WHERE deleted_at IS NULL AND type = ? AND family_id = ?").all(task.event_type, task.family_id)
  ) as Row[];
  // Une recherche de mariage notée sur une personne : les actes de ses unions.
  if (candidates.length === 0 && task.person_id)
    candidates = db
      .prepare(
        `SELECT e.id, e.date_gedcom FROM events e JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL
         WHERE e.deleted_at IS NULL AND e.type = ? AND (f.partner1_id = ? OR f.partner2_id = ?)`,
      )
      .all(task.event_type, task.person_id, task.person_id) as Row[];
  if (candidates.length === 0) return { eventId: null, reason: "none" };
  if (candidates.length === 1) {
    const only = candidates[0]!;
    return compatible(task.expected_date, str(only.date_gedcom)) === "different" ? { eventId: null, reason: "date_mismatch" } : { eventId: String(only.id), reason: "only" };
  }
  // Plusieurs actes du même type (deux mariages) : la date attendue départage.
  const same = candidates.filter((c) => compatible(task.expected_date, str(c.date_gedcom)) === "same");
  return same.length === 1 ? { eventId: String(same[0]!.id), reason: "date" } : { eventId: null, reason: "ambiguous" };
}

/** La recherche porte-t-elle sur cet événement : même personne, même couple, ou un des époux ? */
function concerns(db: DatabaseSync, task: Task, event: Row): boolean {
  if (task.family_id) return task.family_id === str(event.family_id);
  if (!task.person_id) return false;
  if (task.person_id === str(event.person_id)) return true;
  const f = event.family_id ? (db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ?").get(String(event.family_id)) as Row | undefined) : undefined;
  return Boolean(f && (f.partner1_id === task.person_id || f.partner2_id === task.person_id));
}

/** Première source citée par l'événement (la plus ancienne citation). */
function sourceOfEvent(db: DatabaseSync, eventId: string): Row | undefined {
  return db
    .prepare(
      `SELECT s.id, s.call_number, s.view, s.record_number FROM citations c JOIN sources s ON s.id = c.source_id AND s.deleted_at IS NULL
       WHERE c.event_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at, c.rowid LIMIT 1`,
    )
    .get(eventId) as Row | undefined;
}

/** « cote 5 E 12, vue 71, acte n° 34 » : ce qui situe l'acte trouvé. */
export function foundReference(s: Row): string | null {
  const parts = [str(s.call_number) && `cote ${str(s.call_number)}`, str(s.view) && `vue ${str(s.view)}`, str(s.record_number) && `acte n° ${str(s.record_number)}`].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

const openTasks = (db: DatabaseSync) =>
  db
    .prepare(
      `SELECT id, person_id, family_id, event_type, event_id, expected_date, status, result_source_id FROM research_tasks
       WHERE deleted_at IS NULL AND status IN ('todo', 'in_progress')`,
    )
    .all() as unknown as Task[];

/** Ferme la recherche : trouvée, avec la source et sa référence ; l'événement est terminé. */
function close(db: DatabaseSync, task: Task, eventId: string, source: Row): void {
  updateRow(db, "research_tasks", task.id, {
    status: "found",
    event_id: eventId,
    result_source_id: String(source.id),
    found_call_number: foundReference(source),
  });
  const e = db.prepare("SELECT research_state FROM events WHERE id = ?").get(eventId) as Row | undefined;
  if (e && e.research_state !== "done") updateRow(db, "events", eventId, { research_state: "done" });
}

/**
 * Après l'ajout ou le retrait de citations sur ces événements : ferme les
 * recherches ouvertes de ceux qui ont une source, rouvre celles qu'une source
 * maintenant retirée avait fermées. Renvoie le nombre de recherches changées.
 */
export function followCitations(db: DatabaseSync, eventIds: Iterable<string>): number {
  let changed = 0;
  const ids = [...new Set(eventIds)];
  if (ids.length === 0) return 0;
  const tasks = openTasks(db);
  for (const eventId of ids) {
    const event = alive(db, eventId);
    if (!event) continue;
    const source = sourceOfEvent(db, eventId);
    if (source) {
      for (const task of tasks) {
        if (!OPEN.includes(task.status) || task.event_type !== String(event.type)) continue;
        if (!concerns(db, task, event)) continue;
        if (eventOfTask(db, task).eventId !== eventId) continue;
        close(db, task, eventId, source);
        task.status = "found";
        changed++;
      }
    } else {
      // Plus aucune source : la recherche fermée par une source de cet acte redevient à faire.
      const closed = db
        .prepare(
          `SELECT r.id FROM research_tasks r WHERE r.deleted_at IS NULL AND r.status = 'found' AND r.event_id = ?
             AND r.result_source_id IS NOT NULL
             AND EXISTS (SELECT 1 FROM citations c WHERE c.event_id = ? AND c.source_id = r.result_source_id AND c.deleted_at IS NOT NULL)`,
        )
        .all(eventId, eventId) as Row[];
      for (const r of closed) {
        updateRow(db, "research_tasks", String(r.id), { status: "todo", result_source_id: null, found_call_number: null });
        changed++;
      }
      if (closed.length) {
        const e = db.prepare("SELECT research_state FROM events WHERE id = ?").get(eventId) as Row | undefined;
        if (e?.research_state === "done") updateRow(db, "events", eventId, { research_state: "to_do" });
      }
    }
  }
  return changed;
}

/** Événements dont une citation a changé depuis la ligne `since` du journal. */
export function eventsWithCitationChanges(db: DatabaseSync, since: number): Set<string> {
  const rows = db
    .prepare(
      `SELECT DISTINCT c.event_id FROM change_log l JOIN citations c ON c.id = l.row_id
       WHERE l.seq > ? AND l.table_name = 'citations' AND c.event_id IS NOT NULL`,
    )
    .all(since) as Row[];
  return new Set(rows.map((r) => String(r.event_id)));
}

export interface ReconcileItem {
  id: string;
  eventId: string;
  eventType: string;
  eventDate: string | null;
  expectedDate: string | null;
  personId: string | null;
  familyId: string | null;
  sourceId: string;
  sourceTitle: string;
  reference: string | null;
  reason: string;
}

/**
 * Rattrapage : les recherches ouvertes dont l'acte a déjà une source. `apply` :
 * les ferme (sinon, la liste seule, rien n'est changé). Les recherches dont
 * l'acte ne peut être désigné sans doute sont comptées à part, jamais fermées.
 * Les recherches ouvertes dont l'acte est sûr mais sans source reçoivent leur
 * event_id (à l'application seulement), pour que la suite se fasse seule.
 * `only` : seulement ces recherches, choisies dans la liste ; les autres restent ouvertes.
 */
export function reconcile(db: DatabaseSync, apply: boolean, only?: ReadonlySet<string>): { items: ReconcileItem[]; doubtful: number; linked: number } {
  const items: ReconcileItem[] = [];
  let doubtful = 0;
  let linked = 0;
  for (const task of openTasks(db)) {
    const { eventId, reason } = eventOfTask(db, task);
    if (!eventId) {
      if (reason === "ambiguous" || reason === "date_mismatch") doubtful++;
      continue;
    }
    const source = sourceOfEvent(db, eventId);
    if (!source) {
      if (apply && task.event_id !== eventId) {
        updateRow(db, "research_tasks", task.id, { event_id: eventId });
        linked++;
      }
      continue;
    }
    if (only && !only.has(task.id)) continue;
    const e = db.prepare("SELECT type, date_gedcom FROM events WHERE id = ?").get(eventId) as Row;
    const s = db.prepare("SELECT title FROM sources WHERE id = ?").get(String(source.id)) as Row;
    items.push({
      id: task.id,
      eventId,
      eventType: String(e.type),
      eventDate: str(e.date_gedcom),
      expectedDate: task.expected_date,
      personId: task.person_id,
      familyId: task.family_id,
      sourceId: String(source.id),
      sourceTitle: String(s.title),
      reference: foundReference(source),
      reason,
    });
    if (apply) close(db, task, eventId, source);
  }
  return { items, doubtful, linked };
}
