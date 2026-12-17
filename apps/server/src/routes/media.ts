/**
 * Photos des personnes (portraits) et lecture des fichiers de médias.
 *
 *   PUT    /api/persons/:id/portrait  {data: base64, fileName} -> {mediaId}
 *                                     (propriétaire et éditeurs)
 *   DELETE /api/persons/:id/portrait  retire la photo de la fiche (le fichier
 *                                     reste dans le dossier des médias)
 *   GET    /api/media/:id/file        le fichier lui-même (toute personne connectée)
 *   POST   /api/sources/:id/images    {data: base64, fileName, view?} -> {mediaId}
 *                                     image (ou PDF) d'un acte, rangée et nommée
 *                                     selon docs/nommage-des-medias.md (propriétaire et éditeurs)
 *   DELETE /api/sources/:id/images/:mediaId
 *                                     retire l'image de la source (le fichier reste)
 *
 * La photo est envoyée en JSON (base64) : toutes les requêtes qui modifient
 * passent ainsi par la même protection CSRF. Seuls les formats JPEG, PNG et
 * WebP sont acceptés, reconnus à leur contenu et non à leur nom.
 */
import type { FastifyPluginAsync } from "fastify";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { buildMediaName, toSafeAscii, withUniqueSuffix, type EventType, type SourceKind } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { insideFolder } from "../backup/service.ts";
import { edit, Invalid } from "./edit.ts";
import { sourceSubject } from "../sources/titles.ts";
import { deleteRow, insertRow, updateRow } from "../tree/write.ts";

/** Taille maximale d'une photo : 10 Mo (un peu plus en base64). */
export const MAX_PORTRAIT_BYTES = 10 * 1024 * 1024;

/** Format d'image reconnu à ses premiers octets, ou null. */
export function imageType(data: Buffer): { mime: string; ext: string } | null {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (data.length > 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  if (data.length > 12 && data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}

/** Taille maximale d'une image d'acte : 30 Mo (les scans en haute définition sont lourds). */
export const MAX_SOURCE_IMAGE_BYTES = 30 * 1024 * 1024;

/** Image ou PDF, reconnu à ses premiers octets. */
export function documentType(data: Buffer): { mime: string; ext: string } | null {
  if (data.length > 5 && data.toString("latin1", 0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  return imageType(data);
}

/** Lit le fichier envoyé en base64 (ou en « data URL ») et vérifie sa taille. */
function decodeUpload(value: unknown, max: number): Buffer {
  if (typeof value !== "string" || value.length === 0) throw new Invalid("invalid");
  const data = Buffer.from(value.replace(/^data:[^,]*,/, ""), "base64");
  if (data.length === 0) throw new Invalid("invalid");
  if (data.length > max) throw new Invalid("too_large");
  return data;
}

/**
 * Chemin d'une image d'acte, d'après la source et ce qu'elle cite : dépôt, cote,
 * vue, type d'acte et personnes du premier événement cité (voir docs/nommage-des-medias.md).
 */
export function sourceImagePath(db: DatabaseSync, sourceId: string, view: string | null, ext: string): string {
  const source = db.prepare("SELECT * FROM sources WHERE id = ?").get(sourceId) as Record<string, unknown>;
  const repo = source.repository_id
    ? (db.prepare("SELECT name, kind, department_code FROM repositories WHERE id = ?").get(String(source.repository_id)) as Record<string, string | null> | undefined)
    : undefined;
  // Première citation : quel acte, et de qui (même règle que le titre de la source).
  const subject = sourceSubject(db, sourceId);
  const people = subject.people.map((n) => ({ surname: n.surname, given: n.given.split(/\s+/).filter(Boolean).join("-") }));
  const date = typeof source.document_date_sort === "string" ? source.document_date_sort.slice(0, 10) : undefined;
  return buildMediaName({
    repository: repo ? { name: repo.name ?? "", kind: repo.kind as never, departmentCode: repo.department_code ?? undefined } : null,
    callNumber: (source.call_number as string | null) ?? undefined,
    view: view ?? (source.view as string | null) ?? undefined,
    eventType: (subject.eventType as EventType | null) ?? null,
    sourceKind: source.kind as SourceKind,
    people,
    documentDate: date,
    publication: (source.document as string | null) ?? (source.title as string),
    extension: ext,
  }).relativePath;
}

type WithId = { Params: { id: string } };

export const portraitRoutes =
  (store: Store, mediaDir: string): FastifyPluginAsync =>
  async (app) => {
    app.put<WithId>("/:id/portrait", { bodyLimit: Math.ceil(MAX_PORTRAIT_BYTES * 1.4) + 4096 }, async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const person = db
          .prepare("SELECT n.surname, n.given FROM persons p LEFT JOIN person_names n ON n.person_id = p.id AND n.deleted_at IS NULL WHERE p.id = ? AND p.deleted_at IS NULL ORDER BY n.position LIMIT 1")
          .get(request.params.id);
        if (!person) return false;
        const data = decodeUpload(body.data, MAX_PORTRAIT_BYTES);
        const type = imageType(data);
        if (!type) throw new Invalid("not_image");
        const sha256 = createHash("sha256").update(data).digest("hex");

        // Un fichier identique déjà présent n'est pas copié une seconde fois.
        const known = db.prepare("SELECT id FROM media WHERE sha256 = ? AND deleted_at IS NULL").get(sha256);
        let mediaId = known ? String(known.id) : "";
        if (!mediaId) {
          const surname = toSafeAscii(String(person.surname ?? "")).toUpperCase() || "INCONNU";
          const given = toSafeAscii(String(person.given ?? "")).split(/\s+/).filter(Boolean).join("-");
          const name = [surname, given].filter(Boolean).join("_").slice(0, 120);
          const relative = withUniqueSuffix(`portraits/${name}.${type.ext}`, (p) => existsSync(insideFolder(mediaDir, p)));
          const target = insideFolder(mediaDir, relative);
          mkdirSync(path.dirname(target), { recursive: true });
          writeFileSync(target, data, { flag: "wx" });
          mediaId = insertRow(db, "media", {
            path: relative,
            original_name: typeof body.fileName === "string" ? body.fileName.slice(0, 200) : "",
            mime_type: type.mime,
            sha256,
            size_bytes: data.length,
          });
        }
        // Changer de photo : l'ancienne n'est plus reliée à la personne (le fichier reste dans le dossier).
        const previous = db.prepare("SELECT portrait_media_id AS m FROM persons WHERE id = ?").get(request.params.id);
        if (previous?.m && String(previous.m) !== mediaId) {
          for (const link of db.prepare("SELECT id FROM media_links WHERE media_id = ? AND person_id = ? AND deleted_at IS NULL").all(String(previous.m), request.params.id)) {
            deleteRow(db, "media_links", String(link.id));
          }
        }
        if (!db.prepare("SELECT 1 FROM media_links WHERE media_id = ? AND person_id = ? AND deleted_at IS NULL").get(mediaId, request.params.id)) {
          insertRow(db, "media_links", { media_id: mediaId, person_id: request.params.id });
        }
        updateRow(db, "persons", request.params.id, { portrait_media_id: mediaId });
        return { mediaId };
      }),
    );

    app.delete<WithId>("/:id/portrait", async (request, reply) =>
      edit(store, request, reply, (db) => {
        const row = db.prepare("SELECT portrait_media_id AS m FROM persons WHERE id = ? AND deleted_at IS NULL").get(request.params.id);
        if (!row) return false;
        if (row.m) {
          for (const link of db.prepare("SELECT id FROM media_links WHERE media_id = ? AND person_id = ? AND deleted_at IS NULL").all(String(row.m), request.params.id)) {
            deleteRow(db, "media_links", String(link.id));
          }
          updateRow(db, "persons", request.params.id, { portrait_media_id: null });
        }
        return { ok: true };
      }),
    );
  };

export const sourceImageRoutes =
  (store: Store, mediaDir: string): FastifyPluginAsync =>
  async (app) => {
    app.post<WithId>("/:id/images", { bodyLimit: Math.ceil(MAX_SOURCE_IMAGE_BYTES * 1.4) + 4096 }, async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const sourceId = request.params.id;
        if (!db.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId)) return false;
        const data = decodeUpload(body.data, MAX_SOURCE_IMAGE_BYTES);
        const type = documentType(data);
        if (!type) throw new Invalid("not_document");
        const view = typeof body.view === "string" && body.view.trim() ? body.view.trim().slice(0, 50) : null;
        const sha256 = createHash("sha256").update(data).digest("hex");
        if (db.prepare("SELECT 1 FROM media WHERE sha256 = ? AND source_id = ? AND deleted_at IS NULL").get(sha256, sourceId)) throw new Invalid("already_attached");

        // Un fichier identique déjà présent (autre source, photo) n'est pas copié une seconde fois.
        const known = db.prepare("SELECT path FROM media WHERE sha256 = ? AND deleted_at IS NULL").get(sha256);
        let relative = known ? String(known.path) : "";
        if (!relative || !existsSync(insideFolder(mediaDir, relative))) {
          relative = withUniqueSuffix(sourceImagePath(db, sourceId, view, type.ext), (p) => existsSync(insideFolder(mediaDir, p)));
          const target = insideFolder(mediaDir, relative);
          mkdirSync(path.dirname(target), { recursive: true });
          writeFileSync(target, data, { flag: "wx" });
        }
        const last = db.prepare("SELECT MAX(position) AS p FROM media WHERE source_id = ? AND deleted_at IS NULL").get(sourceId);
        const mediaId = insertRow(db, "media", {
          path: relative,
          original_name: typeof body.fileName === "string" ? body.fileName.slice(0, 200) : "",
          mime_type: type.mime,
          sha256,
          size_bytes: data.length,
          source_id: sourceId,
          view,
          position: last?.p === null || last?.p === undefined ? 0 : Number(last.p) + 1,
        });
        return { mediaId, path: relative };
      }),
    );

    app.delete<{ Params: { id: string; mediaId: string } }>("/:id/images/:mediaId", async (request, reply) =>
      edit(store, request, reply, (db) => {
        const { id, mediaId } = request.params;
        if (!db.prepare("SELECT 1 FROM media WHERE id = ? AND source_id = ? AND deleted_at IS NULL").get(mediaId, id)) return false;
        // Le fichier reste dans le dossier des médias ; seule la fiche de l'image disparaît.
        deleteRow(db, "media", mediaId);
        return { ok: true };
      }),
    );
  };

export const mediaRoutes =
  (store: Store, mediaDir: string): FastifyPluginAsync =>
  async (app) => {
    app.get<WithId>("/:id/file", async (request, reply) => {
      const media = store.db.prepare("SELECT path, mime_type FROM media WHERE id = ? AND deleted_at IS NULL").get(request.params.id);
      if (!media) return reply.code(404).send({ error: "not_found" });
      let file: string;
      try {
        file = insideFolder(mediaDir, String(media.path));
      } catch {
        return reply.code(404).send({ error: "not_found" });
      }
      if (!existsSync(file)) return reply.code(404).send({ error: "not_found" });
      return reply
        .header("Content-Type", String(media.mime_type))
        .header("Cache-Control", "private, max-age=86400")
        .header("X-Content-Type-Options", "nosniff")
        .send(readFileSync(file));
    });
  };
