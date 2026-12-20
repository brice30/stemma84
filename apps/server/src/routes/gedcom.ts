/**
 * GEDCOM import, under /api/gedcom (owner only).
 *
 *   POST /analyse   { content }                    -> what the file contains, nothing stored
 *   POST /import    { content, fileName, replace } -> backup, then import
 *   GET  /export    ?private=without               -> the whole tree as a GEDCOM file
 *
 * The file is sent as text inside JSON (the API only accepts JSON bodies, see
 * auth/guard.ts); a family tree of a few thousand people is a few megabytes.
 * Answers: 422 not_gedcom, 409 tree_not_empty (send replace: true to replace
 * the current tree; a backup is taken first).
 */
import type { FastifyPluginAsync } from "fastify";
import { exportGedcom, importGedcom, type ExportTables, type ImportResult, type Row } from "@stemma84/core";
import type { DatabaseSync } from "node:sqlite";
import { SERVER_VERSION } from "./health.ts";
import type { Store } from "../db/store.ts";
import type { BackupService } from "../backup/service.ts";
import { requireRole } from "../auth/guard.ts";
import { audit } from "../auth/audit.ts";
import { storeImport, treeSize } from "../gedcom/store-import.ts";
import { refreshSourceTitles } from "../sources/titles.ts";
import { transaction } from "../tree/write.ts";

/** Largest file accepted: far above any family tree, small enough to protect the server. */
export const MAX_GEDCOM_BYTES = 50 * 1024 * 1024;

interface Body {
  content?: unknown;
  fileName?: unknown;
  replace?: unknown;
}

function convert(content: unknown): ImportResult | null {
  if (typeof content !== "string" || content.length === 0) return null;
  try {
    return importGedcom(content);
  } catch {
    return null;
  }
}

/** Tables lues pour l'export (lignes supprimées comprises : exportGedcom les écarte). */
const EXPORT_TABLES = [
  "places", "repositories", "sources", "persons", "person_names", "families", "family_children",
  "events", "citations", "notes", "research_tasks", "gedcom_extras", "media",
] as const;

export function readTreeForExport(db: DatabaseSync): ExportTables {
  const out: ExportTables = {};
  for (const t of EXPORT_TABLES) out[t] = db.prepare(`SELECT * FROM ${t} WHERE deleted_at IS NULL`).all() as Row[];
  return out;
}

export const gedcomRoutes =
  (store: Store, backups: BackupService): FastifyPluginAsync =>
  async (app) => {
    app.addHook("preHandler", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
    });

    app.post<{ Body: Body }>("/analyse", { bodyLimit: MAX_GEDCOM_BYTES }, async (request, reply) => {
      const result = convert(request.body?.content);
      if (!result) return reply.code(422).send({ error: "not_gedcom" });
      return { report: result.report, currentPersons: treeSize(store.db) };
    });

    app.get<{ Querystring: { private?: string } }>("/export", async (request, reply) => {
      const withoutPrivate = request.query.private === "without";
      const result = exportGedcom(readTreeForExport(store.db), { version: SERVER_VERSION, withoutPrivate });
      audit(store.realDb, {
        action: "gedcom_export",
        userId: request.user!.id,
        username: request.user!.username,
        ip: request.ip,
        detail: { withoutPrivate, persons: result.counts.persons },
      });
      const day = new Date().toISOString().slice(0, 10);
      return reply
        .header("Content-Type", "text/plain; charset=utf-8")
        .header("Content-Disposition", `attachment; filename="stemma84-${day}.ged"`)
        .send(result.text);
    });

    app.post<{ Body: Body }>("/import", { bodyLimit: MAX_GEDCOM_BYTES }, async (request, reply) => {
      const result = convert(request.body?.content);
      if (!result) return reply.code(422).send({ error: "not_gedcom" });
      const replace = request.body?.replace === true;
      if (!replace && treeSize(store.db) > 0) return reply.code(409).send({ error: "tree_not_empty" });
      const fileName = typeof request.body?.fileName === "string" ? request.body.fileName.slice(0, 200) : "";
      const by = { userId: request.user!.id, username: request.user!.username };

      const backup = await backups.beforeOperation(`Avant import GEDCOM ${fileName}`.trim(), by);
      await backups.exclusive(() => {
        storeImport(store.db, result, replace);
        // Titres standard pour les sources importées (l'ancien titre est gardé).
        transaction(store.db, () => refreshSourceTitles(store.db));
      });
      audit(store.realDb, {
        action: "gedcom_import",
        ...by,
        ip: request.ip,
        detail: { fileName, replace, persons: result.report.counts.persons, backup: backup.id },
      });
      return { report: result.report, backupId: backup.id };
    });
  };
