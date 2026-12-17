/**
 * Photos des personnes (portraits) et lecture des fichiers de médias.
 *
 *   PUT    /api/persons/:id/portrait  {data: base64, fileName} -> {mediaId}
 *                                     (propriétaire et éditeurs)
 *   DELETE /api/persons/:id/portrait  retire la photo de la fiche (le fichier
 *                                     reste dans le dossier des médias)
 *   GET    /api/media/:id/file        le fichier lui-même (toute personne connectée)
 *
 * La photo est envoyée en JSON (base64) : toutes les requêtes qui modifient
 * passent ainsi par la même protection CSRF. Seuls les formats JPEG, PNG et
 * WebP sont acceptés, reconnus à leur contenu et non à leur nom.
 */
import type { FastifyPluginAsync } from "fastify";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { toSafeAscii, withUniqueSuffix } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { insideFolder } from "../backup/service.ts";
import { edit, Invalid } from "./edit.ts";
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
        if (typeof body.data !== "string" || body.data.length === 0) throw new Invalid("invalid");
        const data = Buffer.from(body.data.replace(/^data:[^,]*,/, ""), "base64");
        if (data.length > MAX_PORTRAIT_BYTES) throw new Invalid("too_large");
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
