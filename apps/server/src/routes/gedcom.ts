/**
 * GEDCOM import, under /api/gedcom (owner only).
 *
 *   POST /analyse   { content } or { uploadId }    -> what the file contains, nothing stored
 *   POST /import    { content or uploadId, fileName, replace } -> backup, then import
 *   POST /upload    raw body (application/octet-stream): a .gdz or .zip archive -> { uploadId }
 *   POST /upload/:id/media                         -> after its import, stores the images of the archive,
 *                                                     a few seconds' worth per call, until finished:
 *                                                     { done, total, stored, skipped, finished }
 *   DELETE /upload/:id                             -> gives up an archive
 *   GET  /export    ?version=7&private=without&living=without&media=none|names|zip
 *                   &notes=without&sources=without&research=without
 *                                                  -> the tree as a GEDCOM file (5.5.1, or 7.0), or an
 *                                                     archive (GEDCOM and images) with media=zip:
 *                                                     .zip in 5.5.1, .gdz (GEDZIP) in 7.0
 *
 * A .ged file is sent as text inside JSON (the API only accepts JSON bodies, see
 * auth/guard.ts); an archive, which may weigh gigabytes, goes straight to disk
 * and is read there one file at a time (media/unzip.ts). Images are stored after
 * the tree, in several requests, so that no reverse proxy gives up waiting.
 * Answers: 422 not_gedcom, 409 tree_not_empty (send replace: true to replace
 * the current tree; a backup is taken first).
 */
import type { FastifyPluginAsync } from "fastify";
import { exportGedcom, importGedcom, type ExportOptions, type ExportTables, type ImportResult, type Row } from "@stemma84/core";
import type { DatabaseSync } from "node:sqlite";
import { SERVER_VERSION } from "./health.ts";
import type { Store } from "../db/store.ts";
import type { BackupService } from "../backup/service.ts";
import { requireRole } from "../auth/guard.ts";
import { audit } from "../auth/audit.ts";
import { createWriteStream, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ImportMedia } from "@stemma84/core";
import { fileFinder, gedcomItem, ZipError, ZipFile } from "../media/unzip.ts";
import { ServerBusy, type ImageJobs } from "../media/image-jobs.ts";
import { randomToken } from "../security/crypto.ts";
import { Invalid } from "./edit.ts";
import { convertFirst, documentType, imageType, MAX_SOURCE_IMAGE_BYTES, preconvertedPages, storePortrait, storeSourceImage } from "./media.ts";
import { importedLinkValues, storePlaceImage } from "../media/place-images.ts";
import { insideFolder } from "../backup/service.ts";
import { zipStream, type ZipEntry } from "../media/zip.ts";
import { livingPersonIds } from "../privacy/living.ts";
import { storeImport, treeSize } from "../gedcom/store-import.ts";
import { refreshSourceTitles } from "../sources/titles.ts";
import { transaction } from "../tree/write.ts";
import { treeEpoch } from "../sync/common.ts";

/** Largest file accepted: far above any family tree, small enough to protect the server. */
export const MAX_GEDCOM_BYTES = 50 * 1024 * 1024;

interface Body {
  content?: unknown;
  uploadId?: unknown;
  fileName?: unknown;
  replace?: unknown;
}

function convert(content: unknown, hasFile?: (path: string) => boolean): ImportResult | null {
  if (typeof content !== "string" || content.length === 0) return null;
  try {
    return importGedcom(content, { hasFile });
  } catch {
    return null;
  }
}

/** Texte d'un GEDCOM : UTF-8, ou UTF-16 quand le fichier commence par sa marque. */
function gedcomText(data: Buffer): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder("utf-16be").decode(data);
  return data.toString("utf8");
}

const UPLOAD_ID = /^[A-Za-z0-9_-]{20,100}$/;
/** Temps donné au rangement des images par requête : loin des délais d'un proxy, assez pour avancer. */
const MEDIA_SLICE_MS = 5000;
/** La page ne demande plus la suite depuis ce temps (fermée, hors ligne) : le serveur continue seul. */
const ALONE_AFTER_MS = 15_000;

/** Images d'une archive importée, en cours de rangement. */
interface PendingMedia {
  media: ImportMedia[];
  next: number;
  stored: number;
  skipped: string[];
  busy: boolean;
  /** Arbre qui vient d'être importé : remplacé entre-temps, ses images n'ont plus de place. */
  epoch: string;
  finished: boolean;
  /** Prochaine étape sans la page, si elle ne demande plus rien. */
  timer: NodeJS.Timeout | null;
}

/** Tables lues pour l'export (lignes supprimées comprises : exportGedcom les écarte). */
const EXPORT_TABLES = [
  "places", "repositories", "sources", "persons", "person_names", "families", "family_children",
  "events", "event_participants", "citations", "notes", "research_tasks", "gedcom_extras", "media", "media_links", "conclusions", "census_households", "census_lines", "deeds", "deed_people", "deed_assets",
] as const;

export function readTreeForExport(db: DatabaseSync): ExportTables {
  const out: ExportTables = {};
  for (const t of EXPORT_TABLES) out[t] = db.prepare(`SELECT * FROM ${t} WHERE deleted_at IS NULL`).all() as Row[];
  return out;
}

export const gedcomRoutes =
  (store: Store, backups: BackupService, mediaDir: string, images: ImageJobs): FastifyPluginAsync =>
  async (app) => {
    app.addHook("preHandler", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
    });

    // --- Archives (.gdz, .zip) : écrites sur le disque, dans le même dossier d'attente que les sauvegardes envoyées.
    app.addContentTypeParser("application/octet-stream", (_request, payload, done) => done(null, payload));
    const pending = new Map<string, PendingMedia>();
    const uploadFile = (id: string) => path.join(backups.incomingDir(), `${id}.gdz`);
    const forget = (id: string) => {
      const job = pending.get(id);
      if (job?.timer) clearTimeout(job.timer);
      pending.delete(id);
      rmSync(uploadFile(id), { force: true });
    };

    app.post("/upload", async (request, reply) => {
      if (!(request.body && typeof (request.body as Readable).pipe === "function")) return reply.code(415).send({ error: "invalid" });
      for (const name of readdirSync(backups.incomingDir())) {
        if (name.endsWith(".gdz") && Date.now() - statSync(path.join(backups.incomingDir(), name)).mtimeMs > 2 * 3600_000 && !pending.has(name.slice(0, -4))) forget(name.slice(0, -4));
      }
      const uploadId = randomToken();
      try {
        await pipeline(request.body as Readable, createWriteStream(uploadFile(uploadId)));
      } catch {
        forget(uploadId);
        return reply.code(400).send({ error: "upload_failed" });
      }
      return { uploadId };
    });

    app.delete<{ Params: { id: string } }>("/upload/:id", async (request, reply) => {
      if (!UPLOAD_ID.test(request.params.id)) return reply.code(404).send({ error: "not_found" });
      forget(request.params.id);
      return { ok: true };
    });

    /** Le contenu à importer : le texte envoyé, ou l'archive déjà sur le disque. */
    const readBody = (body: Body | undefined): { result: ImportResult; uploadId: string | null } | { error: string } => {
      if (body?.uploadId === undefined) {
        const result = convert(body?.content);
        return result ? { result, uploadId: null } : { error: "not_gedcom" };
      }
      const id = String(body.uploadId);
      if (!UPLOAD_ID.test(id) || !existsSync(uploadFile(id))) return { error: "upload_expired" };
      let zip: ZipFile | null = null;
      try {
        zip = new ZipFile(uploadFile(id));
        const item = gedcomItem(zip.items);
        if (!item) throw new ZipError("zip_no_gedcom");
        const find = fileFinder(zip.items, item);
        const result = convert(gedcomText(zip.read(item, MAX_GEDCOM_BYTES)), (p) => find(p) !== undefined);
        return result ? { result, uploadId: id } : { error: "not_gedcom" };
      } catch (error) {
        if (error instanceof ZipError) return { error: error.message };
        throw error;
      } finally {
        zip?.close();
      }
    };

    app.addHook("onClose", async () => {
      for (const job of pending.values()) if (job.timer) clearTimeout(job.timer);
      pending.clear();
    });

    /** Si la page ne revient pas chercher la suite, le serveur range le reste. */
    const continueAlone = (id: string, job: PendingMedia, delay = ALONE_AFTER_MS) => {
      if (job.timer) clearTimeout(job.timer);
      if (pending.get(id) !== job) return;
      job.timer = setTimeout(() => {
        job.timer = null;
        if (job.finished) return forget(id);
        if (job.busy) return continueAlone(id, job);
        const before = job.next;
        storeSlice(id, job).then(
          // Rien n'a avancé : d'autres images se convertissent déjà.
          () => continueAlone(id, job, job.finished ? 3600_000 : job.next > before ? 50 : ALONE_AFTER_MS),
          (error) => {
            app.log.error(error);
            forget(id);
          },
        );
      }, delay);
      job.timer.unref();
    };

    app.post<{ Params: { id: string } }>("/upload/:id/media", async (request, reply) => {
      const id = request.params.id;
      const job = pending.get(id);
      if (!job) return reply.code(404).send({ error: "upload_expired" });
      if (!job.finished) {
        if (job.busy) return reply.code(503).header("Retry-After", "5").send({ error: "server_busy" });
        await storeSlice(id, job);
      }
      continueAlone(id, job, job.finished ? 3600_000 : ALONE_AFTER_MS);
      return { done: job.next, total: job.media.length, stored: job.stored, skipped: job.skipped.slice(0, 50), finished: job.finished };
    });

    /** Range des images pendant quelques secondes. */
    const storeSlice = async (id: string, job: PendingMedia): Promise<void> => {
      job.busy = true;
      let zip: ZipFile | null = null;
      try {
        zip = new ZipFile(uploadFile(id));
        const find = fileFinder(zip.items, gedcomItem(zip.items)!);
        const until = Date.now() + MEDIA_SLICE_MS;
        while (job.next < job.media.length && Date.now() < until && pending.get(id) === job) {
          // Arbre remplacé (autre import, restauration) : ces images n'y ont plus leur place.
          if (treeEpoch(store.realDb) !== job.epoch) {
            job.next = job.media.length;
            break;
          }
          const m = job.media[job.next]!;
          const item = find(m.path);
          const name = path.posix.basename(item?.name ?? m.path);
          // Le nom d'origine, noté dans TITL par nos exports ; sinon celui du fichier.
          const fileName = m.title && /\.\w{2,4}$/.test(m.title) ? m.title : name;
          try {
            if (!item) throw new Invalid("not_found");
            const data = zip.read(item, MAX_SOURCE_IMAGE_BYTES);
            const type = m.person_id ? imageType(data) : documentType(data);
            if (!type) throw new Invalid("not_document");
            const converted = m.person_id ? undefined : await convertFirst(images, data);
            transaction(store.db, () => {
              if (m.person_id) storePortrait(store.db, mediaDir, m.person_id, data, type, fileName);
              else if (m.place) storePlaceImage(store.db, mediaDir, m.place.place_id, data, fileName, importedLinkValues(m.place), preconvertedPages(converted));
              else if (store.db.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(m.source_id)) {
                storeSourceImage(store.db, mediaDir, m.source_id!, data, type, fileName, null, preconvertedPages(converted));
              }
            });
            job.stored++;
          } catch (error) {
            if (error instanceof ServerBusy) break;
            // La même image deux fois sur un acte n'est pas un oubli ; le reste est signalé.
            if (error instanceof Invalid && (error.code === "already_attached" || error.code === "already_in_place")) job.stored++;
            else if (error instanceof Invalid || error instanceof ZipError) job.skipped.push(name);
            else throw error;
          }
          job.next++;
        }
      } finally {
        job.busy = false;
        zip?.close();
      }
      job.finished = job.next >= job.media.length;
      if (job.finished) rmSync(uploadFile(id), { force: true });
    };

    app.post<{ Body: Body }>("/analyse", { bodyLimit: MAX_GEDCOM_BYTES }, async (request, reply) => {
      const read = readBody(request.body);
      if ("error" in read) return reply.code(422).send({ error: read.error });
      const { result } = read;
      return { report: result.report, currentPersons: treeSize(store.db) };
    });

    app.get<{ Querystring: Partial<Record<"version" | "private" | "living" | "media" | "notes" | "sources" | "research", string>> }>("/export", async (request, reply) => {
      const without = (part: "private" | "living" | "notes" | "sources" | "research") => request.query[part] === "without";
      const media = request.query.media === "none" || request.query.media === "zip" ? request.query.media : "names";
      const withoutPrivate = without("private");
      const withoutLiving = without("living");
      const parts = { notes: !without("notes"), sources: !without("sources"), research: !without("research") };
      const version7 = request.query.version === "7";
      const tables = readTreeForExport(store.db);
      const options: ExportOptions = {
        gedcom: version7 ? "7.0" : "5.5.1",
        version: SERVER_VERSION,
        withoutPrivate,
        hiddenPersons: withoutLiving ? livingPersonIds(store.db) : undefined,
        media: media !== "none",
        mediaPrefix: media === "zip" ? "media/" : "",
        ...parts,
      };
      let result = exportGedcom(tables, options);
      const files = new Map<string, string>();
      if (media === "zip") {
        for (const relative of result.media) {
          try {
            const file = insideFolder(mediaDir, relative);
            if (existsSync(file)) files.set(relative, file);
          } catch {
            // Chemin hors du dossier des médias : jamais lu.
          }
        }
      }
      const missing = media === "zip" ? result.media.filter((p) => !files.has(p)) : [];
      // Une archive GEDZIP contient tout ce qu'elle cite : une image sans fichier n'y est pas citée.
      if (version7 && missing.length) {
        const absent = new Set(missing);
        result = exportGedcom({ ...tables, media: (tables.media ?? []).filter((m) => !absent.has(String(m.path))) }, options);
      }
      audit(store.realDb, {
        action: "gedcom_export",
        userId: request.user!.id,
        username: request.user!.username,
        ip: request.ip,
        detail: { version: version7 ? "7.0" : "5.5.1", withoutPrivate, withoutLiving, media, ...parts, persons: result.counts.persons },
      });
      const day = new Date().toISOString().slice(0, 10);
      if (media === "zip") {
        const entries: ZipEntry[] = [
          { name: version7 ? "gedcom.ged" : `stemma84-${day}.ged`, data: Buffer.from(result.text, "utf8") },
          ...(missing.length ? [{ name: "images-manquantes.txt", data: Buffer.from(`${missing.join("\r\n")}\r\n`, "utf8") }] : []),
          ...[...files].map(([relative, file]) => ({ name: `media/${relative}`, file })),
        ];
        return reply
          .header("Content-Type", version7 ? "application/vnd.familysearch.gedcom+zip" : "application/zip")
          .header("Content-Disposition", `attachment; filename="stemma84-${day}.${version7 ? "gdz" : "zip"}"`)
          .send(zipStream(entries));
      }
      return reply
        .header("Content-Type", "text/plain; charset=utf-8")
        .header("Content-Disposition", `attachment; filename="stemma84-${day}.ged"`)
        .send(result.text);
    });

    app.post<{ Body: Body }>("/import", { bodyLimit: MAX_GEDCOM_BYTES }, async (request, reply) => {
      const read = readBody(request.body);
      if ("error" in read) return reply.code(422).send({ error: read.error });
      const { result, uploadId } = read;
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
      // Les images de l'archive suivent, par POST /upload/:id/media.
      if (uploadId && result.media.length) {
        const job: PendingMedia = { media: result.media, next: 0, stored: 0, skipped: [], busy: false, epoch: treeEpoch(store.realDb), finished: false, timer: null };
        pending.set(uploadId, job);
        continueAlone(uploadId, job);
      } else if (uploadId) forget(uploadId);
      return { report: result.report, backupId: backup.id, media: result.media.length };
    });
  };
