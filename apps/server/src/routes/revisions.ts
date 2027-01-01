/**
 * Historique des modifications (révisions), sous /api/revisions, comme celui de
 * Gramps Web. Propriétaire et éditeurs.
 *
 *   GET  /?user=&from=&to=&person=&before=&limit=
 *                       les révisions, les plus récentes d'abord : qui, quand, quoi
 *                       (personnes, événements, sources touchés), combien de fiches.
 *                       person : celles qui touchent cette personne (sa fiche, ses noms,
 *                       ses événements, ses notes, ses recherches et corrections) ;
 *                       before : la date de la dernière révision reçue, pour la suite
 *   GET  /users         les noms des personnes qui ont fait des révisions (filtre)
 *   GET  /:id           une révision : chaque fiche ajoutée, modifiée, supprimée ou remise,
 *                       champ par champ, avant / après ; et si on peut l'annuler proprement
 *   POST /:id/undo      {force?} annule la révision : ce qu'elle a créé est supprimé, ce
 *                       qu'elle a supprimé est remis, les champs reprennent leur valeur
 *                       d'avant. L'annulation est une révision de plus (on peut l'annuler).
 *
 * Annulation propre ou forcée : si une fiche a été modifiée depuis par une autre
 * révision, l'annuler écraserait ce changement plus récent ; et si quelque chose a
 * été rattaché depuis à une fiche qu'elle a créée, l'annuler le laisserait seul ; la réponse est alors
 * undo_conflict, et force: true annule quand même. Une révision dont le journal
 * n'a pas les valeurs d'avant (synchronisation d'avant la 0.39.1) ne s'annule pas (undo_unavailable).
 *
 * Une révision est créée par chaque enregistrement (edit.ts, tree/write.ts).
 * Les changements d'avant cette version, l'import GEDCOM et les rattrapages au
 * démarrage n'ont pas de révision.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";
import { deleteRow, restoreRow, updateRow, type Values } from "../tree/write.ts";
import { referencesTo } from "../sync/common.ts";
import { undoMoves } from "../persons/moves.ts";
import { edit, Invalid } from "./edit.ts";
import { describe, describeLog, type LogEntry, type Ref } from "./proposal-preview.ts";

type Row = Record<string, unknown>;
/** Tables dont les lignes appartiennent à une personne (colonne person_id). */
const PERSON_TABLES = ["person_names", "events", "notes", "research_tasks", "corrections", "event_participants", "media_links", "conclusions", "census_lines", "deed_people"];
/** Ce qui désigne le mieux une révision, dans l'ordre : la personne, l'événement, la source… */
const SUBJECT_ORDER = ["persons", "events", "families", "sources", "citations", "event_participants", "notes", "places", "media_links", "media", "research_tasks", "corrections", "multiple_births", "search_log", "local_facts", "surname_links", "stories", "conclusions", "census_households", "deeds"];

function entriesOf(db: DatabaseSync, id: string): LogEntry[] {
  return db.prepare("SELECT seq, table_name, row_id, payload, previous FROM change_log WHERE revision_id = ? ORDER BY seq").all(id) as unknown as LogEntry[];
}

/**
 * Les fiches modifiées depuis par une autre révision (ou hors révision), et celles
 * rattachées depuis à ce que cette révision a créé : l'événement, la source ou
 * l'enfant ajouté à une personne que l'annulation supprimerait.
 */
function laterChanges(db: DatabaseSync, id: string, entries: LogEntry[]): number {
  const last = Math.max(...entries.map((e) => e.seq));
  // Le nom des fichiers d'images suit les titres, tout seul : ce n'est pas une modification.
  const later = db.prepare(
    `SELECT 1 FROM change_log WHERE table_name = ? AND row_id = ? AND seq > ? AND (revision_id IS NULL OR revision_id <> ?)
       AND NOT (table_name = 'media' AND revision_id IS NULL AND payload IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM json_each(change_log.payload) WHERE key <> 'path')) LIMIT 1`,
  );
  const rows = new Set(entries.map((e) => `${e.table_name}\u0000${e.row_id}`));
  const found = new Set<string>();
  for (const key of rows) {
    const [table, row] = key.split("\u0000") as [string, string];
    if (later.get(table, row, last, id)) found.add(key);
  }
  // Ce que l'annulation supprimerait : créé, ou remis, par cette révision.
  const earlier = db.prepare("SELECT 1 FROM change_log WHERE table_name = ? AND row_id = ? AND seq < ? LIMIT 1");
  const removed = new Map<string, { table: string; row: string }>();
  for (const e of entries) {
    const key = `${e.table_name}\u0000${e.row_id}`;
    if (e.payload === null) removed.delete(key);
    else if ((e.previous === null && !earlier.get(e.table_name, e.row_id, e.seq)) || (JSON.parse(e.payload) as Values).deleted_at === null) removed.set(key, { table: e.table_name, row: e.row_id });
  }
  const references = referencesTo(db);
  for (const { table, row } of removed.values())
    for (const r of references.get(table) ?? [])
      for (const x of db.prepare(`SELECT id FROM ${r.table} WHERE ${r.column} = ? AND deleted_at IS NULL`).all(row) as { id: string }[]) {
        const key = `${r.table}\u0000${x.id}`;
        if (!rows.has(key) && later.get(r.table, x.id, last, id)) found.add(key);
      }
  return found.size;
}

/** Une modification sans valeurs d'avant (synchronisation d'avant la 0.39.1) : pas d'annulation possible. */
function unavailable(db: DatabaseSync, entries: LogEntry[]): boolean {
  const earlier = db.prepare("SELECT 1 FROM change_log WHERE table_name = ? AND row_id = ? AND seq < ? LIMIT 1");
  return entries.some((e) => e.payload !== null && e.previous === null && earlier.get(e.table_name, e.row_id, e.seq));
}

function summaryRow(db: DatabaseSync, r: Row) {
  const id = String(r.id);
  const touched = db.prepare("SELECT DISTINCT table_name, row_id FROM change_log WHERE revision_id = ?").all(id) as { table_name: string; row_id: string }[];
  const subjects: (Ref & { table: string })[] = [];
  for (const table of SUBJECT_ORDER) {
    for (const t of touched.filter((x) => x.table_name === table)) {
      if (subjects.length >= 3) break;
      subjects.push({ table, ...describe(db, table, t.row_id) });
    }
  }
  return {
    id,
    createdAt: String(r.created_at),
    username: (r.username as string | null) ?? null,
    kind: String(r.kind),
    summary: (r.summary as string | null) ?? null,
    undoes: (r.undoes as string | null) ?? null,
    undoneBy: (r.undone_by as string | null) ?? null,
    count: touched.length,
    subjects,
  };
}

export const revisionRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;

    app.get<{ Querystring: { user?: string; from?: string; to?: string; person?: string; before?: string; limit?: string } }>("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const q = request.query;
      const where: string[] = [];
      const args: string[] = [];
      if (q.user) {
        where.push("r.username = ?");
        args.push(q.user);
      }
      if (q.from && /^\d{4}-\d{2}-\d{2}$/.test(q.from)) {
        where.push("r.created_at >= ?");
        args.push(q.from);
      }
      if (q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to)) {
        // Jusqu'à la fin de ce jour.
        where.push("r.created_at < ?");
        args.push(new Date(Date.parse(q.to) + 86_400_000).toISOString().slice(0, 10));
      }
      if (q.before) {
        where.push("r.created_at < ?");
        args.push(q.before);
      }
      if (q.person) {
        const owned = PERSON_TABLES.map((t) => `(c.table_name = '${t}' AND c.row_id IN (SELECT id FROM ${t} WHERE person_id = ?))`);
        where.push(`EXISTS (SELECT 1 FROM change_log c WHERE c.revision_id = r.id AND ((c.table_name = 'persons' AND c.row_id = ?) OR ${owned.join(" OR ")}))`);
        args.push(q.person, ...PERSON_TABLES.map(() => q.person!));
      }
      const limit = Math.min(200, Math.max(1, Number(q.limit) || 50));
      const rows = db()
        .prepare(`SELECT r.* FROM revisions r ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY r.created_at DESC, r.id LIMIT ${limit + 1}`)
        .all(...args) as Row[];
      return { revisions: rows.slice(0, limit).map((r) => summaryRow(db(), r)), more: rows.length > limit };
    });

    app.get("/users", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      return (db().prepare("SELECT DISTINCT username FROM revisions WHERE username IS NOT NULL ORDER BY username").all() as { username: string }[]).map((r) => r.username);
    });

    app.get<{ Params: { id: string } }>("/:id", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const r = db().prepare("SELECT * FROM revisions WHERE id = ?").get(request.params.id) as Row | undefined;
      if (!r) return reply.code(404).send({ error: "not_found" });
      const entries = entriesOf(db(), String(r.id));
      return {
        ...summaryRow(db(), r),
        changes: describeLog(db(), entries),
        undo: r.undone_by ? { possible: false, reason: "already_undone" } : unavailable(db(), entries) ? { possible: false, reason: "undo_unavailable" } : { possible: true, conflicts: laterChanges(db(), String(r.id), entries) },
      };
    });

    app.post<{ Params: { id: string } }>("/:id/undo", async (request, reply) => {
      const id = request.params.id;
      const force = (request.body as { force?: unknown } | undefined)?.force === true;
      return edit(
        store,
        request,
        reply,
        (d) => {
          const r = d.prepare("SELECT undone_by FROM revisions WHERE id = ?").get(id) as Row | undefined;
          if (!r) return false;
          if (r.undone_by) throw new Invalid("already_undone");
          const entries = entriesOf(d, id);
          if (entries.length === 0 || unavailable(d, entries)) throw new Invalid("undo_unavailable");
          if (!force && laterChanges(d, id, entries) > 0) throw new Invalid("undo_conflict");
          const earlier = d.prepare("SELECT 1 FROM change_log WHERE table_name = ? AND row_id = ? AND seq < ? LIMIT 1");
          // Du dernier changement au premier : chacun est défait.
          for (const e of [...entries].reverse()) {
            if (e.payload === null) {
              restoreRow(d, e.table_name, e.row_id);
              continue;
            }
            const next = JSON.parse(e.payload) as Values;
            const prev = e.previous ? (JSON.parse(e.previous) as Values) : null;
            if ("deleted_at" in next && next.deleted_at === null && prev?.deleted_at) {
              // Une ligne remise par cette révision : supprimée à nouveau.
              deleteRow(d, e.table_name, e.row_id);
            } else if (!prev && !earlier.get(e.table_name, e.row_id, e.seq)) {
              // Une ligne créée par cette révision.
              deleteRow(d, e.table_name, e.row_id);
            } else if (prev && next.deleted_at && prev.deleted_at === null) {
              // Une ligne supprimée sur un portable : remise, avec ses autres valeurs d'avant.
              restoreRow(d, e.table_name, e.row_id);
              const { deleted_at: _, ...others } = prev;
              updateRow(d, e.table_name, e.row_id, others);
            } else if (prev) {
              updateRow(d, e.table_name, e.row_id, prev);
            }
          }
          // Un foyer remis sans sa source, supprimée depuis, n'aurait plus d'acte : la source d'abord, même en forçant.
          const orphan = d.prepare("SELECT 1 FROM census_households h WHERE h.id = ? AND h.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM sources s WHERE s.id = h.source_id AND s.deleted_at IS NULL)");
          if (entries.some((e) => e.table_name === "census_households" && orphan.get(e.row_id))) throw new Invalid("undo_source_first");
          const undo = d.prepare("SELECT id FROM revisions WHERE undoes = ? ORDER BY created_at DESC LIMIT 1").get(id) as Row | undefined;
          if (!undo) throw new Invalid("nothing_to_undo");
          undoMoves(d, id, String(undo.id));
          d.prepare("UPDATE revisions SET undone_by = ? WHERE id = ?").run(String(undo.id), id);
          // Annuler une annulation rétablit la révision de départ : elle redevient annulable.
          const target = d.prepare("SELECT undoes FROM revisions WHERE id = ?").get(id) as Row | undefined;
          if (target?.undoes) d.prepare("UPDATE revisions SET undone_by = NULL WHERE id = ?").run(String(target.undoes));
          // Un foyer proposé par l'IA, dont la saisie est annulée, attend à nouveau ; rétabli, il ne l'attend plus.
          const answered = d.prepare("UPDATE proposals SET status = ?1, decided_at = CASE ?1 WHEN 'pending' THEN NULL ELSE ?4 END, decided_by = CASE ?1 WHEN 'pending' THEN NULL ELSE ?5 END WHERE operation = 'enter_census' AND status = ?2 AND json_extract(result, '$.revisionId') = ?3");
          const now = new Date().toISOString();
          answered.run("pending", "accepted", id, now, request.user!.username);
          if (target?.undoes) answered.run("accepted", "pending", String(target.undoes), now, request.user!.username);
          return { ok: true, revisionId: String(undo.id) };
        },
        { kind: "undo", undoes: id },
      );
    });
  };
