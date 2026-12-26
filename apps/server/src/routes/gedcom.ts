/**
 * GEDCOM import, under /api/gedcom (owner only).
 *
 *   POST /analyse   { content }                    -> what the file contains, nothing stored
 *   POST /import    { content, fileName, replace } -> backup, then import
 *   GET  /export    ?private=without&living=without&media=none|names|zip
 *                   &notes=without&sources=without&research=without
 *                                                  -> the tree as a GEDCOM file, or a ZIP archive
 *                                                     (GEDCOM and images) with media=zip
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
import { existsSync } from "node:fs";
import { insideFolder } from "../backup/service.ts";
import { zipStream, type ZipEntry } from "../media/zip.ts";
import { livingPersonIds } from "../privacy/living.ts";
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
  (store: Store, backups: BackupService, mediaDir: string): FastifyPluginAsync =>
  async (app) => {
    app.addHook("preHandler", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
    });

    app.post<{ Body: Body }>("/analyse", { bodyLimit: MAX_GEDCOM_BYTES }, async (request, reply) => {
      const result = convert(request.body?.content);
      if (!result) return reply.code(422).send({ error: "not_gedcom" });
      return { report: result.report, currentPersons: treeSize(store.db) };
    });

    app.get<{ Querystring: Partial<Record<"private" | "living" | "media" | "notes" | "sources" | "research", string>> }>("/export", async (request, reply) => {
      const without = (part: "private" | "living" | "notes" | "sources" | "research") => request.query[part] === "without";
      const media = request.query.media === "none" || request.query.media === "zip" ? request.query.media : "names";
      const withoutPrivate = without("private");
      const withoutLiving = without("living");
      const parts = { notes: !without("notes"), sources: !without("sources"), research: !without("research") };
      const result = exportGedcom(readTreeForExport(store.db), {
        version: SERVER_VERSION,
        withoutPrivate,
        hiddenPersons: withoutLiving ? livingPersonIds(store.db) : undefined,
        media: media !== "none",
        mediaPrefix: media === "zip" ? "media/" : "",
        ...parts,
      });
      audit(store.realDb, {
        action: "gedcom_export",
        userId: request.user!.id,
        username: request.user!.username,
        ip: request.ip,
        detail: { withoutPrivate, withoutLiving, media, ...parts, persons: result.counts.persons },
      });
      const day = new Date().toISOString().slice(0, 10);
      if (media === "zip") {
        const files: ZipEntry[] = [];
        const missing: string[] = [];
        for (const relative of result.media) {
          let file: string | null = null;
          try {
            file = insideFolder(mediaDir, relative);
          } catch {
            // Chemin hors du dossier des médias : jamais lu.
          }
          if (file && existsSync(file)) files.push({ name: `media/${relative}`, file });
          else missing.push(relative);
        }
        const entries: ZipEntry[] = [
          { name: `stemma84-${day}.ged`, data: Buffer.from(result.text, "utf8") },
          ...(missing.length ? [{ name: "images-manquantes.txt", data: Buffer.from(`${missing.join("\r\n")}\r\n`, "utf8") }] : []),
          ...files,
        ];
        return reply.header("Content-Type", "application/zip").header("Content-Disposition", `attachment; filename="stemma84-${day}.zip"`).send(zipStream(entries));
      }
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
