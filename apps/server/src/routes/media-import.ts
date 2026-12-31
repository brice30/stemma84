/**
 * Dossier d'import, sous /api/media/import : des images d'actes copiées par
 * l'utilisateur sur le serveur (dossier « import » à côté des médias, voir
 * docs/ia-mcp.md), que l'assistant IA propose de rattacher aux sources.
 *
 *   GET  /api/media/import?names=1
 *                       tous les fichiers, sans ce que Stemma84 lit dans leur nom : pour en
 *                       choisir un dans l'application (propriétaire, éditeurs, jetons)
 *   GET  /api/media/import?offset=&limit=
 *                       les fichiers du dossier, avec leur chemin, leur taille,
 *                       leur date et ce que Stemma84 lit dans leur nom
 *                       (sources/media-match.ts) ; « proposed » quand une
 *                       proposition de rattachement attend déjà (propriétaire,
 *                       éditeurs, jetons)
 *   GET  /api/media/import/file?path=
 *                       le fichier lui-même, pour le voir avant d'accepter
 *                       (propriétaire, éditeurs)
 *   POST /api/media/import/upload
 *                       {fileName, content, part?, parts?, uploadId?, sha256}
 *                       dépose une image dans le dossier, en un ou plusieurs morceaux
 *                       (media/import-upload.ts) ; rien ne change dans l'arbre
 *                       (propriétaire, éditeurs, jetons qui peuvent proposer)
 *   POST /api/media/import/attach
 *                       {file | files, sourceId | eventId, view?, callNumber?, title?}
 *                       range le fichier dans une source existante, ou dans une
 *                       source créée et citée sur l'événement. Refusé
 *                       (source_may_exist) si l'acte est peut-être déjà dans
 *                       l'arbre, sauf « newSource: true » ; « citeEvent: true »,
 *                       avec sourceId et eventId, range dans la source existante
 *                       et la cite sur l'événement. « files » : les
 *                       images d'un même acte (recto, verso, vues successives),
 *                       toutes dans la même source et dans cet ordre, sauf si
 *                       leurs noms en disent un autre (propriétaire,
 *                       éditeurs ; c'est l'opération attach_media des
 *                       propositions de l'IA, appliquée quand on l'accepte)
 *   POST /api/media/import/fetch
 *                       {url | urls, sourceId | eventId, view?, callNumber?, title?, pageUrl?, newRepository?}
 *                       télécharge l'image sur le site d'archives (media/remote-image.ts),
 *                       puis la range comme /attach ; rien ne reste si le rangement
 *                       est refusé (propriétaire, éditeurs ; opération fetch_media
 *                       des propositions de l'IA). pageUrl : la page de l'acte, lien
 *                       de la source si elle est créée
 *
 * Contrôles du rattachement : le fichier doit encore être dans le dossier, être
 * une image JPEG, PNG, WebP, TIFF, BMP ou un PDF, et ne pas être déjà dans l'arbre (même
 * contenu). Une fois rangé dans les médias, il est retiré du dossier d'import ;
 * si le serveur n'a pas le droit de l'effacer, il y reste (importFileKept) et
 * la liste le montre « déjà dans l'arbre ».
 */
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, openSync, readSync, closeSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyPluginAsync } from "fastify";
import { DOCUMENT_WORDS, imageOrderIssue, readMediaFileName, viewFromFileName } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";
import { insideFolder } from "../backup/service.ts";
import { withRegisterPages } from "../census/register-pages.ts";
import { matchMediaFiles, KIND_OF } from "../sources/media-match.ts";
import { existingSourceFinder, type ExistingSource } from "../sources/existing.ts";
import { insertRow, exists } from "../tree/write.ts";
import { edit, Invalid, PROPOSAL_HEADER, text } from "./edit.ts";
import { createSource } from "./sources.ts";
import { convertFirst, documentType, MAX_SOURCE_IMAGE_BYTES, preconvertedPages, previewAnswer, previewFailure, sourceImages, storeSourceImage, type PreviewQuery } from "./media.ts";
import { ServerBusy, type ImageJobs } from "../media/image-jobs.ts";
import { CONVERTED_TYPES } from "../media/decode.ts";
import { PreviewError } from "../media/preview.ts";
import { downloadImage } from "../media/remote-image.ts";
import { PART_BODY_LIMIT, receivePart, UploadRefused, type UploadPart } from "../media/import-upload.ts";

/** Fichiers pris en compte : images et PDF. */
const DOCUMENT_FILE = /\.(jpe?g|png|webp|tiff?|bmp|pdf)$/i;
/** Dossiers ignorés : vignettes et corbeille de Synology, fichiers cachés. */
const SKIPPED = new Set(["@eaDir", "#recycle", "#snapshot", "@Recycle"]);
/** Images téléchargées, le temps de les ranger (dossier caché : absent de la liste). */
const DOWNLOADS = ".telechargements";
/** Images téléchargées au plus par proposition : les sites d'archives ne sont pas faits pour être vidés. */
export const MAX_FETCHED = 10;
/** Nombre de fichiers lus au plus dans le dossier. */
const MAX_FILES = 20000;

export interface ImportFile {
  /** Chemin dans le dossier d'import, avec des « / » (« AD30/5E3048_0020.jpg »). */
  path: string;
  size: number;
  modifiedAt: string;
}

/** Les fichiers du dossier d'import, triés par chemin. */
export function listImportFiles(importDir: string): ImportFile[] {
  const found: ImportFile[] = [];
  const walk = (folder: string, prefix: string) => {
    let entries;
    try {
      entries = readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (found.length >= MAX_FILES) return;
      if (entry.name.startsWith(".") || SKIPPED.has(entry.name)) continue;
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full, relative);
      else if (entry.isFile() && DOCUMENT_FILE.test(entry.name)) {
        const info = statSync(full);
        found.push({ path: relative, size: info.size, modifiedAt: info.mtime.toISOString() });
      }
    }
  };
  walk(importDir, "");
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Texte ou nombre (« 855 » ou 855) : l'assistant écrit parfois une vue ou une
 * cote en nombre. Vide -> null.
 */
function loose(value: unknown, max: number): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value !== undefined && value !== null && typeof value !== "string") return null;
  return text(value, max);
}

/**
 * Sources qui citent déjà un événement. attach_media avec eventId les refuse
 * (sauf newSource: true) : l'image va sans doute dans l'une d'elles (sourceId),
 * et une seconde source pour le même acte serait un doublon.
 */
export function sourcesOfEvent(db: DatabaseSync, eventId: string): { id: string; title: string }[] {
  return db
    .prepare(
      `SELECT DISTINCT s.id, s.title FROM citations c JOIN sources s ON s.id = c.source_id AND s.deleted_at IS NULL
       WHERE c.event_id = ? AND c.deleted_at IS NULL ORDER BY s.created_at`,
    )
    .all(eventId) as { id: string; title: string }[];
}

/**
 * Sources qui sont peut-être déjà l'acte que ce rattachement créerait : celles
 * de l'événement, puis celles que trouve existing.ts. Vide si une source est
 * donnée : rien ne serait créé.
 */
export function possibleSources(db: DatabaseSync, body: Record<string, unknown>, find = existingSourceFinder(db)): ExistingSource[] {
  const eventId = loose(body.sourceId, 100) ? null : loose(body.eventId, 100);
  if (!eventId) return [];
  const names = (Array.isArray(body.files) && body.files.length ? body.files : [importFileOf(body)]).filter((n): n is string => typeof n === "string");
  const file = names[0] ? readMediaFileName(names[0].replace(/\\/g, "/")) : null;
  const repository = body.newRepository && typeof body.newRepository === "object" ? (body.newRepository as Record<string, unknown>) : {};
  const found = find({
    eventId,
    callNumber: loose(body.callNumber, 100),
    fileName: file?.compact ?? null,
    view: loose(body.view, 50) ?? (names[0] ? viewFromFileName(path.basename(names[0])) : null),
    departmentCode: loose(repository.departmentCode, 10) ?? file?.departmentCode ?? null,
  });
  const cited = sourcesOfEvent(db, eventId).filter((s) => !found.some((f) => f.sourceId === s.id));
  return [
    ...cited.map((s) => {
      const r = db
        .prepare("SELECT call_number, view, (SELECT COUNT(*) FROM media m WHERE m.source_id = s.id AND m.deleted_at IS NULL) AS images FROM sources s WHERE id = ?")
        .get(s.id) as Record<string, unknown>;
      return { sourceId: s.id, title: s.title, callNumber: (r.call_number as string | null) ?? null, view: (r.view as string | null) ?? null, images: Number(r.images), cited: true };
    }),
    ...found,
  ];
}

/**
 * Fichier à rattacher, lu dans le corps d'une proposition. Le champ attendu est
 * « file » ; « path » et « filePath », souvent employés par l'assistant, sont acceptés aussi.
 */
export function importFileOf(body: Record<string, unknown>): unknown {
  return body.file ?? body.path ?? body.filePath;
}

/**
 * Chemin dans le dossier d'import, tel que list_import_files le donne. On
 * tolère les « \ » et un « import/ » en tête. Erreur s'il sort du dossier.
 */
export function cleanImportPath(relative: unknown): string {
  if (typeof relative !== "string") throw new Invalid("import_path_invalid");
  const value = relative.trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/^import\//i, "");
  if (!value || value.length > 500 || /^[A-Za-z]:/.test(value) || value.split("/").includes("..")) throw new Invalid("import_path_invalid");
  return value;
}

/** Chemin complet d'un fichier du dossier d'import, ou erreur s'il sort du dossier. */
export function importPath(importDir: string, relative: unknown): string {
  const value = cleanImportPath(relative);
  try {
    return insideFolder(importDir, value);
  } catch {
    throw new Invalid("import_path_invalid");
  }
}

/** Fichiers pour lesquels une proposition (rattachement, ou pages d'un foyer de recensement) attend déjà une décision. */
function proposedFiles(db: DatabaseSync): Set<string> {
  const rows = db.prepare("SELECT operation, body FROM proposals WHERE operation IN ('attach_media', 'enter_census') AND status IN ('pending', 'failed')").all() as { operation: string; body: string }[];
  return new Set(
    rows.flatMap((r) => {
      try {
        const body = JSON.parse(r.body) as Record<string, unknown>;
        if (r.operation === "enter_census") return Array.isArray(body.pages) ? (body.pages as { file?: unknown }[]).flatMap((p) => (p.file ? [cleanImportPath(p.file)] : [])) : [];
        const names = Array.isArray(body.files) && body.files.length ? body.files : [importFileOf(body)];
        return names.map((name) => cleanImportPath(name));
      } catch {
        return [];
      }
    }),
  );
}

/** Lit un fichier du dossier d'import choisi par l'utilisateur. */
export function readImportFile(importDir: string, relative: unknown): { data: Buffer; name: string } {
  const file = importPath(importDir, relative);
  if (!existsSync(file) || !statSync(file).isFile()) throw new Invalid("import_file_missing");
  if (statSync(file).size > MAX_SOURCE_IMAGE_BYTES) throw new Invalid("too_large");
  return { data: readFileSync(file), name: path.basename(file) };
}

/**
 * Le fichier est rangé dans l'arbre : il quitte le dossier d'import, sauf si une proposition de
 * rattachement l'attend encore pour un autre acte. Faux si le serveur n'a pas pu l'effacer.
 */
export function clearImportFile(db: DatabaseSync, importDir: string, relative: unknown): boolean {
  if (proposedFiles(db).has(cleanImportPath(relative))) return true;
  try {
    unlinkSync(importPath(importDir, relative));
    return true;
  } catch {
    return false;
  }
}

/** Crée le dossier d'import, ouvert en écriture : l'utilisateur y copie ses fichiers depuis le NAS. */
export function prepareImportDir(importDir: string): void {
  if (existsSync(importDir)) return;
  mkdirSync(importDir, { recursive: true });
  try {
    chmodSync(importDir, 0o777);
  } catch {
    // Sans importance : sous Windows, ou si le dossier appartient à quelqu'un d'autre.
  }
}

/** Les premiers octets d'un fichier : de quoi reconnaître son format. */
function fileStart(file: string): Buffer {
  const fd = openSync(file, "r");
  try {
    const head = Buffer.alloc(64);
    return head.subarray(0, readSync(fd, head, 0, 64, 0));
  } finally {
    closeSync(fd);
  }
}

export const mediaImportRoutes =
  (store: Store, mediaDir: string, importDir: string, images: ImageJobs): FastifyPluginAsync =>
  async (app) => {
    prepareImportDir(importDir);

    app.get<{ Querystring: { offset?: string; limit?: string; names?: string } }>("/", async (request, reply) => {
      if (!request.tokenScope && !requireRole(request, reply, "owner", "editor")) return;
      if (request.user?.role === "reader") return reply.code(403).send({ error: "forbidden" });
      const offset = Math.max(0, Number(request.query.offset ?? 0) || 0);
      const limit = Math.min(500, Math.max(1, Number(request.query.limit ?? 200) || 200));
      const files = listImportFiles(importDir);
      const proposed = proposedFiles(store.realDb);
      // La page de registre dit des cotes de l'arbre : pour les comptes, pas pour les jetons.
      if (request.query.names === "1") return { folder: "import", total: files.length, offset: 0, files: (request.tokenScope ? files : withRegisterPages(store.realDb, files)).map((f) => ({ ...f, proposed: proposed.has(f.path) })) };
      const page = files.slice(offset, offset + limit);
      const matches = page.length ? matchMediaFiles(store.db, page) : [];
      return {
        folder: "import",
        total: files.length,
        offset,
        files: page.map((f, i) => ({ ...f, proposed: proposed.has(f.path), match: matches[i] })),
      };
    });

    // Aperçu pour l'IA d'un fichier du dossier d'import (voir previewAnswer dans media.ts).
    app.get<{ Querystring: PreviewQuery & { path?: string } }>("/preview", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      let file: string;
      try {
        file = importPath(importDir, request.query.path);
      } catch {
        return reply.code(400).send({ error: "invalid" });
      }
      if (!existsSync(file) || !statSync(file).isFile()) return reply.code(404).send({ error: "import_file_missing" });
      // Le début du fichier suffit à reconnaître son format : il n'est pas lu en entier ici.
      const type = documentType(fileStart(file));
      if (!type) return reply.code(422).send({ error: "not_document" });
      try {
        return await previewAnswer(images, file, type.mime, request.query);
      } catch (e) {
        return previewFailure(reply, e, type.mime);
      }
    });

    app.get<{ Querystring: { path?: string } }>("/file", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      let file: string;
      try {
        file = importPath(importDir, request.query.path);
      } catch {
        return reply.code(400).send({ error: "invalid" });
      }
      if (!existsSync(file) || !statSync(file).isFile()) return reply.code(404).send({ error: "import_file_missing" });
      const data = readFileSync(file);
      const type = documentType(data);
      if (!type) return reply.code(422).send({ error: "not_document" });
      return reply.header("Content-Type", type.mime).header("Cache-Control", "private, no-store").header("X-Content-Type-Options", "nosniff").send(data);
    });

    app.post("/upload", { bodyLimit: PART_BODY_LIMIT }, async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      try {
        const answer = receivePart(importDir, request.user!.id, (request.body ?? {}) as UploadPart, MAX_SOURCE_IMAGE_BYTES, documentType);
        if (!("file" in answer)) return answer;
        const [match] = matchMediaFiles(store.db, [{ path: answer.file, size: answer.size }]);
        return { ...answer, match };
      } catch (e) {
        if (e instanceof UploadRefused) return reply.code(422).send({ error: e.code, ...e.details });
        throw e;
      }
    });

    app.post("/fetch", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const { url, urls, ...rest } = (request.body ?? {}) as Record<string, unknown>;
      const list = Array.isArray(urls) && urls.length ? urls : [url];
      if (list.length > MAX_FETCHED) return reply.code(400).send({ error: "invalid" });
      const id = randomUUID();
      const folder = path.join(importDir, DOWNLOADS, id);
      try {
        mkdirSync(folder, { recursive: true });
        const files: string[] = [];
        // Une à la fois, pour ménager le site.
        for (const [i, one] of list.entries()) {
          const { data, fileName } = await downloadImage(one, MAX_SOURCE_IMAGE_BYTES, documentType);
          mkdirSync(path.join(folder, String(i)));
          writeFileSync(path.join(folder, String(i), fileName), data);
          files.push(`${DOWNLOADS}/${id}/${i}/${fileName}`);
        }
        // Rangée comme un fichier du dossier d'import, au nom de la même personne.
        const proposal = request.headers[PROPOSAL_HEADER];
        const answer = await app.inject({
          method: "POST",
          url: "/api/media/import/attach",
          headers: {
            cookie: request.headers.cookie ?? "",
            "x-csrf-token": String(request.headers["x-csrf-token"] ?? ""),
            "content-type": "application/json",
            ...(proposal ? { [PROPOSAL_HEADER]: String(proposal) } : {}),
          },
          payload: JSON.stringify({ ...rest, files }),
        });
        return reply.code(answer.statusCode).send(answer.json());
      } catch (e) {
        if (e instanceof Invalid) return reply.code(422).send({ error: e.code });
        throw e;
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    });

    app.post("/attach", async (request, reply) => {
      let imported: string[] = [];
      // Les TIFF et BMP sont convertis d'abord, dans la file d'attente des images (voir convertFirst).
      const converted = new Map<string, Awaited<ReturnType<typeof convertFirst>>>();
      if (request.user && (request.user.role === "owner" || request.user.role === "editor")) {
        const b = (request.body ?? {}) as Record<string, unknown>;
        const names = Array.isArray(b.files) && b.files.length ? b.files.slice(0, 20) : [importFileOf(b)];
        for (const name of names) {
          let file: string;
          try {
            file = importPath(importDir, name);
            if (!existsSync(file) || !statSync(file).isFile() || statSync(file).size > MAX_SOURCE_IMAGE_BYTES) continue;
          } catch {
            continue;
          }
          const type = documentType(fileStart(file));
          if (!type || !CONVERTED_TYPES.has(type.mime)) continue;
          try {
            converted.set(file, await convertFirst(images, readFileSync(file)));
          } catch (e) {
            if (e instanceof ServerBusy) return reply.code(503).header("Retry-After", "15").send({ error: "server_busy" });
            throw e;
          }
        }
      }
      const outcome = await edit(store, request, reply, (db, body, prefs) => {
        // Un fichier, ou les fichiers d'un même acte dans leur ordre (20 au plus).
        const names = Array.isArray(body.files) && body.files.length ? body.files : [importFileOf(body)];
        if (names.length > 20) throw new Invalid("invalid");
        const files = names.map((name) => {
          const file = importPath(importDir, name);
          if (!existsSync(file) || !statSync(file).isFile()) throw new Invalid("import_file_missing");
          if (statSync(file).size > MAX_SOURCE_IMAGE_BYTES) throw new Invalid("too_large");
          const data = readFileSync(file);
          const type = documentType(data);
          if (!type) throw new Invalid("not_document");
          // Le même contenu peut déjà être dans l'arbre, rangé dans une autre source : une page de registre
          // porte souvent plusieurs actes, et chacun a droit à son image (storeSourceImage la range sous son nom).
          // Seuls sont refusés le même fichier deux fois dans la liste, et une image déjà rattachée à la source visée.
          const sha256 = createHash("sha256").update(data).digest("hex");
          return { file, data, type, sha256 };
        });
        if (new Set(files.map((f) => f.sha256)).size !== files.length) throw new Invalid("already_in_tree");

        const view = loose(body.view, 50);
        // Source donnée : c'est elle qui compte (l'événement, s'il est donné aussi, sert d'explication).
        let sourceId = loose(body.sourceId, 100);
        const eventId = sourceId ? null : loose(body.eventId, 100);
        if (!sourceId && !eventId) throw new Invalid("attach_target_required");
        let created = false;
        if (sourceId) {
          if (!exists(db, "sources", sourceId)) throw new Invalid("not_found");
          // L'acte était déjà là, sans que l'événement le cite : l'utilisateur l'a choisi plutôt qu'une nouvelle source.
          const cite = body.citeEvent === true ? loose(body.eventId, 100) : null;
          if (cite) {
            if (!exists(db, "events", cite)) throw new Invalid("not_found");
            if (!sourcesOfEvent(db, cite).some((s) => s.id === sourceId))
              insertRow(db, "citations", { source_id: sourceId, event_id: cite, quality: 3, evidence: prefs.entry.citation.evidence });
          }
        } else {
          const event = db.prepare("SELECT type FROM events WHERE id = ? AND deleted_at IS NULL").get(eventId!);
          if (!event) throw new Invalid("not_found");
          if (body.newSource !== true && sourcesOfEvent(db, eventId!).length) throw new Invalid("event_has_source");
          if (body.newSource !== true && possibleSources(db, body).length) throw new Invalid("source_may_exist");
          const type = String(event.type);
          // Titre provisoire : sans titre donné, il est recalculé d'après l'événement cité (sources/titles.ts).
          const title = loose(body.title, 300);
          sourceId = createSource(
            db,
            {
              title: title ?? DOCUMENT_WORDS[type] ?? "Document",
              titleAuto: !title,
              kind: KIND_OF[type] ?? "civil",
              ...(loose(body.callNumber, 100) ? { callNumber: loose(body.callNumber, 100) } : {}),
              ...(view ? { view } : {}),
              ...(loose(body.pageUrl, 2000) ? { url: loose(body.pageUrl, 2000) } : {}),
              ...(body.newRepository ? { newRepository: body.newRepository } : {}),
            },
            prefs,
          );
          insertRow(db, "citations", { source_id: sourceId, event_id: eventId, quality: 3, evidence: prefs.entry.citation.evidence });
          created = true;
        }
        // Plusieurs fichiers : chacun garde la vue de son nom (« view » ne vaut que pour ceux qui n'en ont pas).
        const viewOf = (f: (typeof files)[number]) => (files.length > 1 ? (viewFromFileName(path.basename(f.file)) ?? view) : view);
        const stored = files.map((f) => storeSourceImage(db, mediaDir, sourceId!, f.data, f.type, path.basename(f.file), viewOf(f), preconvertedPages(converted.get(f.file))));
        imported = files.map((f) => f.file);
        const notice = stored.map((s) => s.notice).find(Boolean);
        const order = imageOrderIssue(sourceImages(db, sourceId));
        return {
          ...stored[0]!,
          ...(stored.length > 1 || stored[0]!.mediaIds ? { mediaIds: stored.flatMap((s) => s.mediaIds ?? [s.mediaId]) } : {}),
          sourceId,
          sourceCreated: created,
          // L'ordre des images de l'acte ne suit pas leurs noms (choisi à la main avant) : à vérifier.
          ...(order ? { imageOrderToCheck: true } : {}),
          ...(notice ? { notice } : {}),
        };
      });
      // Rangé dans les médias : le fichier quitte le dossier d'import (une fois l'enregistrement validé).
      if (imported.length && outcome && typeof outcome === "object" && "mediaId" in outcome) {
        let kept = false;
        for (const file of imported) {
          try {
            unlinkSync(file);
          } catch {
            kept = true;
          }
        }
        return kept ? { ...outcome, importFileKept: true } : outcome;
      }
      return outcome;
    });
  };
