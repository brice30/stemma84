/**
 * Photos des personnes (portraits) et lecture des fichiers de médias.
 *
 *   PUT    /api/persons/:id/portrait  {data: base64, fileName} -> {mediaId}
 *                                     (propriétaire et éditeurs)
 *   DELETE /api/persons/:id/portrait  retire la photo de la fiche (le fichier
 *                                     reste dans le dossier des médias)
 *   GET    /api/media/:id/file        le fichier lui-même (toute personne connectée)
 *   POST   /api/media/match           {files: [{path, size}]} -> une proposition par fichier :
 *                                     à quelle source le rattacher (voir sources/media-match.ts).
 *                                     Ne modifie rien (propriétaire et éditeurs)
 *   POST   /api/sources/:id/images    {data: base64, fileName, view?} -> {mediaId}
 *                                     image (ou PDF) d'un acte, rangée et nommée
 *                                     selon docs/nommage-des-medias.md (propriétaire et éditeurs)
 *   DELETE /api/sources/:id/images/:mediaId
 *                                     retire l'image de la source (le fichier reste)
 *   GET    /api/media/:id/annotations -> {strokes} traits dessinés sur l'image d'un acte
 *                                     (toute personne connectée)
 *   PUT    /api/media/:id/annotations {strokes} remplace les traits (propriétaire et éditeurs ;
 *                                     le fichier de l'image n'est jamais modifié)
 *
 * La photo est envoyée en JSON (base64) : toutes les requêtes qui modifient
 * passent ainsi par la même protection CSRF. Les formats sont reconnus à leur
 * contenu et non à leur nom : JPEG, PNG et WebP pour une photo ; pour l'image
 * d'un acte, aussi PDF, TIFF et BMP (ces deux derniers avec un avertissement,
 * voir formatNotice).
 */
import type { FastifyPluginAsync } from "fastify";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { buildMediaName, toSafeAscii, withUniqueSuffix, type EventType, type SourceKind } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { insideFolder } from "../backup/service.ts";
import { edit, Invalid } from "./edit.ts";
import { sourceSubject } from "../sources/titles.ts";
import { matchMediaFiles, type FileToMatch } from "../sources/media-match.ts";
import { deleteRow, insertRow, transaction, updateRow } from "../tree/write.ts";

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

const TIFF_HEADERS = [
  [0x49, 0x49, 0x2a, 0x00], // « II* » : TIFF, octets dans l'ordre Intel
  [0x4d, 0x4d, 0x00, 0x2a], // « MM » : TIFF, ordre Motorola
  [0x49, 0x49, 0x2b, 0x00], // BigTIFF
  [0x4d, 0x4d, 0x00, 0x2b],
].map((h) => Buffer.from(h));

/** Image d'acte (JPEG, PNG, WebP, TIFF, BMP) ou PDF, reconnu à ses premiers octets. */
export function documentType(data: Buffer): { mime: string; ext: string } | null {
  if (data.length > 5 && data.toString("latin1", 0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  if (data.length > 8 && TIFF_HEADERS.some((h) => data.subarray(0, 4).equals(h))) return { mime: "image/tiff", ext: "tif" };
  // BMP : « BM », puis la taille du fichier sur 4 octets ; l'en-tête complet fait 14 octets.
  if (data.length > 26 && data[0] === 0x42 && data[1] === 0x4d) return { mime: "image/bmp", ext: "bmp" };
  return imageType(data);
}

/**
 * Avertissement pour un format accepté mais peu pratique, ou null :
 * - tiff_no_preview : la plupart des navigateurs n'affichent pas le TIFF (Safari, oui) ;
 *   l'image s'ouvre comme un fichier, sans aperçu ;
 * - bmp_convert : le BMP s'affiche, mais n'est pas compressé (fichiers très lourds).
 * Dans les deux cas, mieux vaut convertir en JPEG.
 */
export function formatNotice(mime: string): "tiff_no_preview" | "bmp_convert" | null {
  return mime === "image/tiff" ? "tiff_no_preview" : mime === "image/bmp" ? "bmp_convert" : null;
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

/**
 * Range l'image (ou le PDF) d'un acte dans une source : nommée selon
 * docs/nommage-des-medias.md, copiée dans le dossier des médias (sauf si un
 * fichier identique y est déjà), puis inscrite comme image de la source.
 * Refuse une image déjà rattachée à cette source (already_attached).
 */
export function storeSourceImage(
  db: DatabaseSync,
  mediaDir: string,
  sourceId: string,
  data: Buffer,
  type: { mime: string; ext: string },
  fileName: string,
  view: string | null,
): { mediaId: string; path: string } {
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
    original_name: fileName.slice(0, 200),
    mime_type: type.mime,
    sha256,
    size_bytes: data.length,
    source_id: sourceId,
    view,
    position: last?.p === null || last?.p === undefined ? 0 : Number(last.p) + 1,
  });
  return { mediaId, path: relative };
}

/** Le chemin a déjà le nom voulu, éventuellement suivi de « _2 », « _3 »… (deux images du même acte). */
function hasWantedName(current: string, wanted: string): boolean {
  if (current === wanted) return true;
  const dot = wanted.lastIndexOf(".");
  const stem = dot > wanted.lastIndexOf("/") ? wanted.slice(0, dot) : wanted;
  const ext = stem === wanted ? "" : wanted.slice(dot);
  return current.startsWith(`${stem}_`) && current.endsWith(ext) && /^\d+$/.test(current.slice(stem.length + 1, current.length - ext.length));
}

/**
 * Renomme les images des sources données (toutes si `ids` est absent) dont le
 * nom ne correspond plus à ce que la source montre : titre recalculé, personne
 * renommée, cote ou vue corrigée. Le nom d'origine (original_name) ne change pas.
 *
 * Appelé après l'enregistrement d'une modification (hors de sa transaction :
 * un fichier renommé ne s'annule pas) et au démarrage. Une image n'est pas
 * touchée quand sa source a des citations sans rapport (rien pour choisir le
 * nom), quand son fichier sert aussi à une autre image, ou quand il manque.
 * Si la base refuse le nouveau chemin, le fichier reprend son ancien nom.
 * Renvoie le nombre d'images renommées.
 */
export function renameSourceImages(db: DatabaseSync, mediaDir: string, ids?: Iterable<string>): number {
  const sources =
    ids === undefined
      ? (db.prepare("SELECT DISTINCT source_id AS id FROM media WHERE source_id IS NOT NULL AND deleted_at IS NULL").all() as { id: string }[]).map((r) => r.id)
      : [...new Set(ids)];
  let renamed = 0;
  for (const sourceId of sources) {
    if (!db.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId)) continue;
    if (sourceSubject(db, sourceId).ambiguous) continue;
    const images = db.prepare("SELECT id, path, view FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position, rowid").all(sourceId) as {
      id: string;
      path: string;
      view: string | null;
    }[];
    for (const image of images) {
      const ext = path.extname(image.path).slice(1).toLowerCase() || "jpg";
      const wanted = sourceImagePath(db, sourceId, image.view, ext);
      if (hasWantedName(image.path, wanted)) continue;
      if (db.prepare("SELECT 1 FROM media WHERE path = ? AND id <> ? AND deleted_at IS NULL").get(image.path, image.id)) continue;
      const from = insideFolder(mediaDir, image.path);
      if (!existsSync(from) || !statSync(from).isFile()) continue;
      const relative = withUniqueSuffix(wanted, (p) => existsSync(insideFolder(mediaDir, p)));
      const to = insideFolder(mediaDir, relative);
      try {
        mkdirSync(path.dirname(to), { recursive: true });
        renameSync(from, to);
      } catch {
        continue;
      }
      try {
        transaction(db, () => updateRow(db, "media", image.id, { path: relative }));
        renamed++;
      } catch {
        renameSync(to, from);
      }
    }
  }
  return renamed;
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
        const fileName = typeof body.fileName === "string" ? body.fileName : "";
        const notice = formatNotice(type.mime);
        return { ...storeSourceImage(db, mediaDir, sourceId, data, type, fileName, view), ...(notice ? { notice } : {}) };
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

/** Outils et couleurs des annotations ; le client propose les mêmes. */
export const ANNOTATION_TOOLS = ["pen", "highlight"] as const;
export const ANNOTATION_COLORS = ["red", "blue", "green", "yellow"] as const;
const MAX_STROKES = 1000;
const MAX_POINTS = 4000;
const MAX_ANNOTATION_CHARS = 1_000_000;

export interface AnnotationStroke {
  tool: (typeof ANNOTATION_TOOLS)[number];
  color: (typeof ANNOTATION_COLORS)[number];
  /** Épaisseur, en part de la largeur de l'image. */
  width: number;
  /** x, y (0 à 1, en part de la largeur et de la hauteur de l'image) et pression (0 à 1), à la suite. */
  points: number[];
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** Vérifie et arrondit les traits envoyés ; Invalid si quelque chose ne va pas. */
export function cleanAnnotations(v: unknown): AnnotationStroke[] {
  if (!Array.isArray(v) || v.length > MAX_STROKES) throw new Invalid();
  return v.map((raw) => {
    const s = raw as Record<string, unknown>;
    if (!ANNOTATION_TOOLS.includes(s.tool as never) || !ANNOTATION_COLORS.includes(s.color as never)) throw new Invalid();
    if (typeof s.width !== "number" || !(s.width > 0 && s.width <= 0.1)) throw new Invalid();
    const points = s.points;
    if (!Array.isArray(points) || points.length < 3 || points.length % 3 !== 0 || points.length > MAX_POINTS * 3) throw new Invalid();
    if (points.some((n) => typeof n !== "number" || !Number.isFinite(n) || n < -0.05 || n > 1.05)) throw new Invalid();
    return { tool: s.tool as AnnotationStroke["tool"], color: s.color as AnnotationStroke["color"], width: round4(s.width), points: (points as number[]).map(round4) };
  });
}

/** Un média de la médiathèque : image d'acte (rangée dans une source) ou portrait. */
export interface MediaItem {
  id: string;
  kind: "act" | "portrait";
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: string;
  source: { id: string; title: string; kind: string; view: string | null } | null;
  /** Personnes concernées : celles de l'acte (via ses citations) ou du portrait. */
  people: { id: string; surname: string; given: string }[];
}

/** Tous les médias, du plus récent au plus ancien, avec leur source et leurs personnes. */
export function listMedia(db: DatabaseSync): MediaItem[] {
  const name = db.prepare("SELECT surname, given FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL");
  const alive = db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL");
  const portraitOf = db.prepare("SELECT id FROM persons WHERE portrait_media_id = ? AND deleted_at IS NULL");
  // Personnes d'une source : citées directement, par un de leurs événements ou par l'événement de leur couple.
  const ofSource = db.prepare(
    `SELECT c.person_id AS a, e.person_id AS b, f.partner1_id AS c, f.partner2_id AS d, f2.partner1_id AS e, f2.partner2_id AS f
     FROM citations c
     LEFT JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL
     LEFT JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL
     LEFT JOIN families f2 ON f2.id = c.family_id AND f2.deleted_at IS NULL
     WHERE c.source_id = ? AND c.deleted_at IS NULL`,
  );
  const person = (id: string) => {
    const n = name.get(id);
    return { id, surname: String(n?.surname ?? ""), given: String(n?.given ?? "") };
  };
  const bySource = new Map<string, MediaItem["people"]>();
  const peopleOfSource = (sourceId: string) => {
    let list = bySource.get(sourceId);
    if (!list) {
      const ids = new Set<string>();
      for (const r of ofSource.all(sourceId)) for (const v of Object.values(r)) if (typeof v === "string" && alive.get(v)) ids.add(v);
      list = [...ids].map(person);
      bySource.set(sourceId, list);
    }
    return list;
  };
  const rows = db
    .prepare(
      `SELECT m.id, m.original_name, m.path, m.mime_type, m.size_bytes, m.created_at, COALESCE(m.view, s.view) AS view, s.id AS source_id, s.title, s.kind
       FROM media m LEFT JOIN sources s ON s.id = m.source_id AND s.deleted_at IS NULL
       WHERE m.deleted_at IS NULL ORDER BY m.created_at DESC, m.position`,
    )
    .all();
  return rows.flatMap((m): MediaItem[] => {
    const id = String(m.id);
    const sourceId = m.source_id ? String(m.source_id) : null;
    const portraits = sourceId ? [] : (portraitOf.all(id) as { id: string }[]).map((r) => person(String(r.id)));
    // Un ancien portrait retiré de sa fiche n'est plus montré.
    if (!sourceId && portraits.length === 0) return [];
    return [{
      id,
      kind: sourceId ? "act" : "portrait",
      fileName: String(m.original_name || path.basename(String(m.path))),
      mimeType: String(m.mime_type),
      sizeBytes: Number(m.size_bytes),
      addedAt: String(m.created_at),
      source: sourceId ? { id: sourceId, title: String(m.title), kind: String(m.kind), view: m.view ? String(m.view) : null } : null,
      people: sourceId ? peopleOfSource(sourceId) : portraits,
    }];
  });
}

export const mediaRoutes =
  (store: Store, mediaDir: string): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async () => listMedia(store.db));
    // Seuls les noms et tailles des fichiers sont envoyés : les fichiers eux-mêmes viennent ensuite,
    // un par un, pour ceux que l'utilisateur a validés.
    app.post("/match", { bodyLimit: 4 * 1024 * 1024 }, async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const files = body.files;
        if (!Array.isArray(files) || files.length === 0 || files.length > 10000) throw new Invalid("invalid");
        const clean: FileToMatch[] = files.map((f) => {
          const file = f as Record<string, unknown>;
          if (typeof file.path !== "string" || file.path.length === 0 || file.path.length > 500 || typeof file.size !== "number") throw new Invalid("invalid");
          return { path: file.path, size: file.size };
        });
        return { results: matchMediaFiles(db, clean) };
      }),
    );
    app.get<WithId>("/:id/annotations", async (request, reply) => {
      const media = store.db.prepare("SELECT annotations FROM media WHERE id = ? AND deleted_at IS NULL").get(request.params.id);
      if (!media) return reply.code(404).send({ error: "not_found" });
      let strokes: unknown = [];
      try {
        strokes = media.annotations ? JSON.parse(String(media.annotations)) : [];
      } catch {
        strokes = [];
      }
      return { strokes: Array.isArray(strokes) ? strokes : [] };
    });
    app.put<WithId>("/:id/annotations", { bodyLimit: MAX_ANNOTATION_CHARS * 2 }, async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const strokes = cleanAnnotations(body.strokes);
        const json = strokes.length ? JSON.stringify(strokes) : null;
        if (json && json.length > MAX_ANNOTATION_CHARS) throw new Invalid("too_large");
        if (!db.prepare("SELECT 1 FROM media WHERE id = ? AND source_id IS NOT NULL AND deleted_at IS NULL").get(request.params.id)) return false;
        updateRow(db, "media", request.params.id, { annotations: json });
        return { ok: true, count: strokes.length };
      }),
    );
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
