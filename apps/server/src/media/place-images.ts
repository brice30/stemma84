/**
 * Images d'un lieu : cadastre, carte ancienne, carte postale, photo… (écran Lieux).
 *
 *   GET    /api/places/image-kinds          genres déjà employés dans l'arbre
 *   POST   /api/places/:id/images           {data: base64, fileName, kind?, title?, date?, provenance?, placeDetail?, isPrivate?}
 *                                           range le fichier dans « lieux/ » et le relie au lieu -> {id, mediaIds, notice?}
 *   POST   /api/places/:id/images/reuse     {mediaId, mêmes champs} relie une image déjà dans l'arbre, sans la copier
 *   PATCH  /api/places/images/:linkId       mêmes champs
 *   DELETE /api/places/images/:linkId       retire l'image du lieu ; si elle ne sert à rien d'autre, sa fiche part
 *                                           aussi (le fichier reste, et l'historique la remet)
 *
 * Le lien est une ligne de media_links : genre, titre, date et provenance disent ce
 * que l'image est pour ce lieu. La liste d'un lieu vient avec ses événements
 * (GET /api/places/:id/events).
 */
import type { FastifyPluginAsync } from "fastify";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { dateSortKey, parseDateInput, storedPlaceImageKind, toSafeAscii, type ImportPlaceImage, type Preferences } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { insideFolder } from "../backup/service.ts";
import { edit, has, Invalid, text, type Body } from "../routes/edit.ts";
import { convertForEditor, decodeUpload, documentType, filingFolder, formatNotice, freePath, MAX_SOURCE_IMAGE_BYTES, preconvertedPages } from "../routes/media.ts";
import { currentRevisionId, deleteRow, exists, insertRow, updateRow, type Values } from "../tree/write.ts";
import { ServerBusy, type ImageJobs, type StorablePage } from "./image-jobs.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

export interface PlaceImage {
  /** Identifiant du lien : pour le modifier ou le retirer. */
  id: string;
  mediaId: string;
  fileName: string;
  mimeType: string;
  kind: string | null;
  title: string | null;
  /** Date GEDCOM. */
  date: string | null;
  provenance: string | null;
  placeDetail: string | null;
  isPrivate: boolean;
}

/** Les images d'un lieu et de ses variantes, par date ; celles sans date à la fin. */
export function placeImages(db: DatabaseSync, placeId: string): PlaceImage[] {
  return (
    db
      .prepare(
        `SELECT l.*, m.original_name, m.path, m.mime_type FROM media_links l JOIN media m ON m.id = l.media_id AND m.deleted_at IS NULL
         WHERE l.deleted_at IS NULL AND (l.place_id = ? OR l.place_id IN (SELECT id FROM places WHERE merged_into_id = ? AND deleted_at IS NULL))
         ORDER BY l.date_sort IS NULL, l.date_sort, l.created_at, l.rowid`,
      )
      .all(placeId, placeId) as Row[]
  ).map((l) => ({
    id: String(l.id),
    mediaId: String(l.media_id),
    fileName: String(l.original_name || path.posix.basename(String(l.path))),
    mimeType: String(l.mime_type),
    kind: str(l.kind),
    title: str(l.title),
    date: str(l.date_gedcom),
    provenance: str(l.provenance),
    placeDetail: str(l.place_detail),
    isPrivate: Number(l.is_private) === 1,
  }));
}

/** Champs envoyés par le formulaire ; seuls ceux envoyés changent. */
function linkValues(body: Body, prefs: Preferences): Values {
  const v: Values = {};
  if (has(body, "kind")) {
    const kind = text(body.kind, 60);
    v.kind = kind && storedPlaceImageKind(kind);
  }
  if (has(body, "title")) v.title = text(body.title, 200);
  if (has(body, "date")) {
    const gedcom = parseDateInput(text(body.date, 100) ?? "", prefs.entry.dateOrder);
    if (gedcom === null) throw new Invalid("date_unreadable");
    v.date_gedcom = gedcom || null;
    v.date_sort = gedcom ? dateSortKey(gedcom) : null;
  }
  if (has(body, "provenance")) v.provenance = text(body.provenance, 500);
  if (has(body, "placeDetail")) v.place_detail = text(body.placeDetail, 200);
  if (has(body, "isPrivate")) {
    if (typeof body.isPrivate !== "boolean") throw new Invalid();
    v.is_private = body.isPrivate ? 1 : 0;
  }
  return v;
}

/** « lieux/30/Nimes_Carte-postale_1908_Les-arenes.jpg » (docs/nommage-des-medias.md). */
function placeImagePath(place: Row, v: Values, ext: string): string {
  const year = /^\d{4}/.exec(String(v.date_sort ?? ""))?.[0] ?? "";
  const name = [place.name, v.kind, year === "0000" ? "" : year, v.title].map((x) => toSafeAscii(String(x ?? "")).slice(0, 60)).filter(Boolean).join("_");
  return `lieux/${filingFolder(place)}/${name || "image"}.${ext}`;
}

/** Range des images dans le dossier des médias et les relie au lieu (une par page d'un TIFF). */
export function storePlaceImage(db: DatabaseSync, mediaDir: string, placeId: string, data: Buffer, fileName: string, values: Values, converted?: StorablePage[]) {
  const place = db.prepare("SELECT * FROM places WHERE id = ? AND deleted_at IS NULL").get(placeId) as Row | undefined;
  if (!place) throw new Invalid("not_found");
  const type = documentType(data);
  if (!type) throw new Invalid("not_document");
  const pages = converted?.length ? converted.map((p) => ({ data: p.data, mime: p.mime, ext: p.ext })) : [{ data, ...type }];
  const ids: string[] = [];
  const mediaIds: string[] = [];
  for (const page of pages) {
    const sha256 = createHash("sha256").update(page.data).digest("hex");
    if (db.prepare("SELECT 1 FROM media_links l JOIN media m ON m.id = l.media_id AND m.deleted_at IS NULL WHERE l.place_id = ? AND l.deleted_at IS NULL AND m.sha256 = ?").get(placeId, sha256))
      throw new Invalid("already_in_place");
    const relative = freePath(db, mediaDir, placeImagePath(place, values, page.ext), page.data);
    const target = insideFolder(mediaDir, relative);
    if (!existsSync(target)) {
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, page.data, { flag: "wx" });
    }
    const mediaId = insertRow(db, "media", { path: relative, original_name: fileName.slice(0, 200), mime_type: page.mime, sha256, size_bytes: page.data.length });
    mediaIds.push(mediaId);
    ids.push(insertRow(db, "media_links", { ...values, media_id: mediaId, place_id: placeId }));
  }
  const notice = formatNotice(converted?.[0]?.convertedFrom, pages.length);
  return { id: ids[0]!, ids, mediaIds, ...(notice ? { notice } : {}) };
}

/** L'image d'un lieu lue dans un GEDCOM de Stemma84 (enregistrement _LOC). */
export const importedLinkValues = (p: ImportPlaceImage): Values => ({
  kind: p.kind,
  title: p.title,
  date_gedcom: p.date,
  date_sort: p.date ? dateSortKey(p.date) : null,
  provenance: p.provenance,
  place_detail: p.detail,
  is_private: p.is_private,
});

/** Retire l'image du lieu ; sa fiche part aussi quand plus rien ne la montre. */
function removePlaceImage(db: DatabaseSync, linkId: string): boolean {
  const link = db.prepare("SELECT media_id FROM media_links WHERE id = ? AND place_id IS NOT NULL AND deleted_at IS NULL").get(linkId) as Row | undefined;
  if (!link) return false;
  const mediaId = String(link.media_id);
  deleteRow(db, "media_links", linkId);
  const used = db
    .prepare(
      `SELECT 1 FROM media WHERE id = ?1 AND source_id IS NOT NULL UNION SELECT 1 FROM persons WHERE portrait_media_id = ?1 AND deleted_at IS NULL
       UNION SELECT 1 FROM media_links WHERE media_id = ?1 AND deleted_at IS NULL`,
    )
    .get(mediaId);
  if (!used) deleteRow(db, "media", mediaId);
  return true;
}

/** « Remplacer par » : les images passent au lieu choisi ; celle qu'il a déjà n'y est pas mise deux fois. */
export function movePlaceImages(db: DatabaseSync, from: string, to: string): number {
  const links = db.prepare("SELECT l.id, m.sha256 FROM media_links l JOIN media m ON m.id = l.media_id WHERE l.place_id = ? AND l.deleted_at IS NULL");
  const there = new Set((links.all(to) as Row[]).map((l) => String(l.sha256)));
  const moving = links.all(from) as Row[];
  for (const l of moving) {
    if (there.has(String(l.sha256))) removePlaceImage(db, String(l.id));
    else updateRow(db, "media_links", String(l.id), { place_id: to });
  }
  return moving.length;
}

type WithId = { Params: { id: string } };
type WithLink = { Params: { linkId: string } };

export const placeImageRoutes =
  (store: Store, mediaDir: string, images: ImageJobs): FastifyPluginAsync =>
  async (app) => {
    app.get("/image-kinds", async () =>
      (store.db.prepare("SELECT DISTINCT kind FROM media_links WHERE place_id IS NOT NULL AND kind IS NOT NULL AND deleted_at IS NULL ORDER BY kind COLLATE NOCASE").all() as { kind: string }[]).map((r) => r.kind),
    );

    app.post<WithId>("/:id/images", { bodyLimit: Math.ceil(MAX_SOURCE_IMAGE_BYTES * 1.4) + 8192 }, async (request, reply) => {
      let converted: Awaited<ReturnType<typeof convertForEditor>>;
      try {
        converted = await convertForEditor(images, request);
      } catch (e) {
        if (e instanceof ServerBusy) return reply.code(503).header("Retry-After", "15").send({ error: "server_busy" });
        throw e;
      }
      return edit(store, request, reply, (db, body, prefs) => {
        if (!exists(db, "places", request.params.id)) return false;
        const data = decodeUpload(body.data, MAX_SOURCE_IMAGE_BYTES);
        return storePlaceImage(db, mediaDir, request.params.id, data, typeof body.fileName === "string" ? body.fileName : "", linkValues(body, prefs), preconvertedPages(converted));
      });
    });

    app.post<WithId>("/:id/images/reuse", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const placeId = request.params.id;
        if (!exists(db, "places", placeId)) return false;
        const media = db.prepare("SELECT id, sha256 FROM media WHERE id = ? AND deleted_at IS NULL").get(text(body.mediaId, 100) ?? "") as Row | undefined;
        if (!media) throw new Invalid("not_found");
        if (db.prepare("SELECT 1 FROM media_links l JOIN media m ON m.id = l.media_id AND m.deleted_at IS NULL WHERE l.place_id = ? AND l.deleted_at IS NULL AND m.sha256 = ?").get(placeId, String(media.sha256)))
          throw new Invalid("already_in_place");
        const mediaId = String(media.id);
        return { id: insertRow(db, "media_links", { ...linkValues(body, prefs), media_id: mediaId, place_id: placeId }), mediaIds: [mediaId] };
      }),
    );

    app.patch<WithLink>("/images/:linkId", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const id = request.params.linkId;
        if (!db.prepare("SELECT 1 FROM media_links WHERE id = ? AND place_id IS NOT NULL AND deleted_at IS NULL").get(id)) return false;
        updateRow(db, "media_links", id, linkValues(body, prefs));
        return { ok: true };
      }),
    );

    app.delete<WithLink>("/images/:linkId", async (request, reply) => edit(store, request, reply, (db) => removePlaceImage(db, request.params.linkId) && { ok: true, revisionId: currentRevisionId() }));
  };
