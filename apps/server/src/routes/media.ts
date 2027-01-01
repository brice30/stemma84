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
 *                                     retire l'image de la source (le fichier reste ; pour l'effacer
 *                                     aussi : POST /api/media/delete)
 *   POST   /api/media/:id/remove       {eraseFile?} retire l'image de son acte, et de lui seul : la même
 *                                     page rangée dans un autre acte y reste, comme l'acte, ses
 *                                     citations et sa transcription -> {ok, sourceId, revisionId, erased}.
 *                                     revisionId s'annule (POST /api/revisions/:id/undo), sauf un
 *                                     fichier effacé (éditeurs ; opération MCP remove_image)
 *   POST   /api/sources/:id/images/order {mediaIds}
 *                                     range les images de la source dans cet ordre (toutes,
 *                                     chacune une fois ; propriétaire et éditeurs)
 *   POST   /api/media/:id/place       {sourceId?, before?} déplace l'image d'un acte : dans une
 *                                     autre source (sourceId), avant l'image « before » ou à la
 *                                     fin (propriétaire et éditeurs)
 *   GET    /api/media/order-check?sources=id,id
 *                                     les sources dont l'ordre des images ne suit pas leurs noms
 *                                     de fichier, avec l'ordre attendu (voir core/media-order.ts) ;
 *                                     toutes les sources sans « sources » (toute personne connectée)
 *   GET    /api/media/:id/thumb       vignette JPEG (400 pixels au plus) ; l'image elle-même si elle ne
 *                                     peut pas en avoir
 *   POST   /api/media/delete          {ids, eraseFiles} retire des images de l'arbre et, si on le
 *                                     demande, efface leurs fichiers -> {media, erased}
 *   GET    /api/media/refile          images dont le dossier ou le nom ne suit pas la règle -> {count, moves: [{from, to}]}
 *                                     (propriétaire) ; ne modifie rien
 *   POST   /api/media/refile          les range -> {renamed} (propriétaire)
 *   GET    /api/media/:id/annotations -> {strokes} traits dessinés sur l'image d'un acte
 *                                     (toute personne connectée)
 *   PUT    /api/media/:id/annotations {strokes} remplace les traits (propriétaire et éditeurs ;
 *                                     le fichier de l'image n'est jamais modifié)
 *
 * La photo est envoyée en JSON (base64) : toutes les requêtes qui modifient
 * passent ainsi par la même protection CSRF. Les formats sont reconnus à leur
 * contenu et non à leur nom : JPEG, PNG et WebP pour une photo ; pour l'image
 * d'un acte, aussi PDF, TIFF et BMP. Le TIFF et le BMP sont convertis en JPEG
 * au moment où ils sont rangés (media/decode.ts) : l'original n'est pas gardé.
 */
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync, createReadStream } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { buildMediaName, compactCallNumber, departmentCodeInText, departmentCodeOfName, departmentCodeOfPostalCode, fold, imageOrderIssue, insertionIndex, placeShortLabel, toSafeAscii, viewFromFileName, viewNumbers, withUniqueSuffix, type EventType, type SourceKind } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { insideFolder } from "../backup/service.ts";
import { edit, Invalid } from "./edit.ts";
import { requireRole } from "../auth/guard.ts";
import { REVALIDATED } from "../security/headers.ts";
import { eraseFiles, removeMedia } from "../media/remove.ts";
import type { Thumbnails } from "../media/thumbnails.ts";
import { actType, sourceSubject } from "../sources/titles.ts";
import { matchMediaFiles, type FileToMatch } from "../sources/media-match.ts";
import { currentRevisionId, deleteRow, insertRow, transaction, updateRow } from "../tree/write.ts";
import { MAX_PASSTHROUGH_BYTES, parseRegion, PreviewError } from "../media/preview.ts";
import { CONVERTED_TYPES, ImageReadError, toStorable } from "../media/decode.ts";
import { ImageJobError, ServerBusy, type ImageJobs, type StorablePage } from "../media/image-jobs.ts";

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
 * Ce que l'utilisateur doit savoir du classement, ou null :
 * - converted : un TIFF ou un BMP, rangé en JPEG ;
 * - converted_pages : un TIFF de plusieurs pages, rangé en une image JPEG par page.
 */
export function formatNotice(convertedFrom: string | undefined, pages: number): "converted" | "converted_pages" | null {
  if (!convertedFrom) return null;
  return pages > 1 ? "converted_pages" : "converted";
}

/** Lit le fichier envoyé en base64 (ou en « data URL ») et vérifie sa taille. */
export function decodeUpload(value: unknown, max: number): Buffer {
  if (typeof value !== "string" || value.length === 0) throw new Invalid("invalid");
  const data = Buffer.from(value.replace(/^data:[^,]*,/, ""), "base64");
  if (data.length === 0) throw new Invalid("invalid");
  if (data.length > max) throw new Invalid("too_large");
  return data;
}

/**
 * Département (ou pays étranger) d'un acte, pour son dossier : celui du dépôt
 * (son numéro, sinon son nom : « Archives départementales du Gard »), sinon
 * celui du lieu de l'événement cité. Le nom d'archives communales n'est pas lu :
 * celles de Vienne ne sont pas dans la Vienne.
 */
function filingPlace(
  db: DatabaseSync,
  sourceId: string,
  repo: Record<string, string | null> | undefined,
  eventType: string | null,
): { departmentCode: string | null; country: string | null } {
  if (repo?.kind === "AD" || repo?.kind === "AM") {
    const code = repo.department_code || (repo.kind === "AD" ? departmentCodeInText(repo.name) : null);
    if (code) return { departmentCode: code, country: null };
  }
  const places = db
    .prepare(
      `SELECT p.department_code, p.department_name, p.postal_code, p.country FROM citations c
       JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL
       JOIN places p ON p.id = e.place_id AND p.deleted_at IS NULL
       WHERE c.source_id = ? AND c.deleted_at IS NULL ORDER BY e.type = ? DESC, c.created_at, c.rowid`,
    )
    .all(sourceId, eventType ?? "") as Record<string, string | null>[];
  for (const p of places) {
    if (p.country && fold(p.country) !== "france") return { departmentCode: null, country: p.country };
    const code = p.department_code || departmentCodeOfName(p.department_name) || departmentCodeOfPostalCode(p.postal_code);
    if (code) return { departmentCode: code, country: null };
  }
  return { departmentCode: null, country: null };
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
  const place = filingPlace(db, sourceId, repo, subject.eventType);
  const date = typeof source.document_date_sort === "string" ? source.document_date_sort.slice(0, 10) : undefined;
  return buildMediaName({
    repository: repo ? { name: repo.name ?? "", kind: repo.kind as never, departmentCode: repo.department_code ?? place.departmentCode ?? undefined } : null,
    departmentCode: place.departmentCode,
    country: place.country,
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

/** Sous-dossier d'un lieu : son département, ou son pays hors de France (même règle que pour un acte). */
export function filingFolder(p: Record<string, unknown>): string {
  const field = (v: unknown) => (typeof v === "string" && v ? v : null);
  const country = field(p.country);
  if (country && fold(country) !== "france") return toSafeAscii(country) || "sans-departement";
  return toSafeAscii(field(p.department_code) || departmentCodeOfName(field(p.department_name)) || departmentCodeOfPostalCode(field(p.postal_code)) || "") || "sans-departement";
}

/** Le même fichier déjà à sa place, sans fiche (arbre remplacé par un import) : repris plutôt que copié en « _2 ». */
function alreadyThere(db: DatabaseSync, mediaDir: string, relative: string, data: Buffer): boolean {
  const file = insideFolder(mediaDir, relative);
  if (!existsSync(file) || statSync(file).size !== data.length) return false;
  if (db.prepare("SELECT 1 FROM media WHERE path = ? AND deleted_at IS NULL").get(relative)) return false;
  return readFileSync(file).equals(data);
}

/** Chemin où ranger ce contenu : le nom voulu, sinon « _2 », « _3 »… Le premier libre, ou qui contient déjà ce fichier. */
export function freePath(db: DatabaseSync, mediaDir: string, wanted: string, data: Buffer): string {
  return withUniqueSuffix(wanted, (p) => existsSync(insideFolder(mediaDir, p)) && !alreadyThere(db, mediaDir, p, data));
}

/**
 * Photo d'une personne : rangée dans « portraits/ » à son nom, reliée à elle, à la
 * place de l'ancienne. Rend null si la personne n'existe pas.
 */
export function storePortrait(db: DatabaseSync, mediaDir: string, personId: string, data: Buffer, type: { mime: string; ext: string }, fileName: string): string | null {
  const person = db
    .prepare("SELECT n.surname, n.given FROM persons p LEFT JOIN person_names n ON n.person_id = p.id AND n.deleted_at IS NULL WHERE p.id = ? AND p.deleted_at IS NULL ORDER BY n.position LIMIT 1")
    .get(personId);
  if (!person) return null;
  const sha256 = createHash("sha256").update(data).digest("hex");

  // Un fichier identique déjà présent n'est pas copié une seconde fois.
  const known = db.prepare("SELECT id FROM media WHERE sha256 = ? AND deleted_at IS NULL").get(sha256);
  let mediaId = known ? String(known.id) : "";
  if (!mediaId) {
    const surname = toSafeAscii(String(person.surname ?? "")).toUpperCase() || "INCONNU";
    const given = toSafeAscii(String(person.given ?? "")).split(/\s+/).filter(Boolean).join("-");
    const name = [surname, given].filter(Boolean).join("_").slice(0, 120);
    const wanted = `portraits/${name}.${type.ext}`;
    const relative = freePath(db, mediaDir, wanted, data);
    const target = insideFolder(mediaDir, relative);
    if (!existsSync(target)) {
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, data, { flag: "wx" });
    }
    mediaId = insertRow(db, "media", { path: relative, original_name: fileName.slice(0, 200), mime_type: type.mime, sha256, size_bytes: data.length });
  }
  // Changer de photo : l'ancienne n'est plus reliée à la personne (le fichier reste dans le dossier).
  const previous = db.prepare("SELECT portrait_media_id AS m FROM persons WHERE id = ?").get(personId);
  if (previous?.m && String(previous.m) !== mediaId) {
    for (const link of db.prepare("SELECT id FROM media_links WHERE media_id = ? AND person_id = ? AND deleted_at IS NULL").all(String(previous.m), personId)) {
      deleteRow(db, "media_links", String(link.id));
    }
  }
  if (!db.prepare("SELECT 1 FROM media_links WHERE media_id = ? AND person_id = ? AND deleted_at IS NULL").get(mediaId, personId)) {
    insertRow(db, "media_links", { media_id: mediaId, person_id: personId });
  }
  updateRow(db, "persons", personId, { portrait_media_id: mediaId });
  return mediaId;
}

/**
 * Range l'image (ou le PDF) d'un acte dans une source : nommée selon
 * docs/nommage-des-medias.md, copiée dans le dossier des médias, puis inscrite
 * comme image de la source. Refuse une image déjà rattachée à cette source
 * (already_attached).
 *
 * Une image identique rangée dans une autre source (la même page de registre
 * porte un baptême et une sépulture) est copiée une seconde fois, sous le nom
 * de cet acte-ci : chaque acte a son image, dans son dossier et à son nom, et
 * renommer ou retirer l'une ne touche pas l'autre.
 */
export function storeSourceImage(
  db: DatabaseSync,
  mediaDir: string,
  sourceId: string,
  data: Buffer,
  type: { mime: string; ext: string },
  fileName: string,
  view: string | null,
  /** Pages déjà converties par la file d'attente des images (convertFirst) ; sinon converties ici. */
  preconverted?: StorablePage[],
): { mediaId: string; path: string; mediaIds?: string[]; pages?: number; notice?: "converted" | "converted_pages" } {
  // Un TIFF ou un BMP est converti en JPEG (une image par page) avant d'être rangé.
  let pages: { data: Buffer; type: { mime: string; ext: string } }[];
  let convertedFrom: string | undefined;
  try {
    const converted = preconverted ?? toStorable(data, type.mime);
    convertedFrom = converted[0]?.convertedFrom;
    pages = converted.length ? converted.map((p) => ({ data: p.data, type: { mime: p.mime, ext: p.ext } })) : [{ data, type }];
  } catch (e) {
    if (e instanceof ImageReadError) throw new Invalid(e.message);
    throw e;
  }
  const stored = pages.map((page) => storeOneImage(db, mediaDir, sourceId, page.data, page.type, fileName, view));
  if (stored.length > 1) {
    // Les pages se suivent, à la place de la première.
    const ids = stored.map((s) => s.mediaId);
    const rest = sourceImages(db, sourceId).map((i) => i.id).filter((id) => !ids.includes(id));
    const at = Math.min(rest.length, sourceImages(db, sourceId).findIndex((i) => i.id === ids[0]));
    setImageOrder(db, sourceId, [...rest.slice(0, at), ...ids, ...rest.slice(at)]);
  }
  const notice = formatNotice(convertedFrom, stored.length);
  return { ...stored[0]!, ...(stored.length > 1 ? { mediaIds: stored.map((s) => s.mediaId), pages: stored.length } : {}), ...(notice ? { notice } : {}) };
}

function storeOneImage(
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
  // Sans vue donnée : celle que porte le nom du fichier (« …_0071.jpg »), sinon celle de la source.
  view = view ?? viewFromFileName(fileName);

  const wanted = sourceImagePath(db, sourceId, view, type.ext);
  const relative = freePath(db, mediaDir, wanted, data);
  const target = insideFolder(mediaDir, relative);
  if (!existsSync(target)) {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, data, { flag: "wx" });
  }
  // À sa place parmi les images de l'acte d'après les noms de fichier (une page 2 envoyée avant la page 1), sinon à la fin.
  const existing = sourceImages(db, sourceId);
  const at = insertionIndex(existing, { id: "", originalName: fileName, view });
  const mediaId = insertRow(db, "media", {
    path: relative,
    original_name: fileName.slice(0, 200),
    mime_type: type.mime,
    sha256,
    size_bytes: data.length,
    source_id: sourceId,
    view,
    position: at,
  });
  setImageOrder(db, sourceId, [...existing.slice(0, at).map((i) => i.id), mediaId, ...existing.slice(at).map((i) => i.id)]);
  return { mediaId, path: relative };
}

/** Une image d'acte, dans l'ordre où sa source la montre. */
export interface SourceImageRow {
  id: string;
  path: string;
  originalName: string | null;
  view: string | null;
  mimeType: string;
}

/** Les images d'une source, dans leur ordre. */
export function sourceImages(db: DatabaseSync, sourceId: string): SourceImageRow[] {
  return (db.prepare("SELECT id, path, original_name, view, mime_type FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position, created_at, rowid").all(sourceId) as Record<string, string | null>[]).map((m) => ({
    id: String(m.id),
    path: String(m.path),
    originalName: m.original_name ?? null,
    view: m.view ?? null,
    mimeType: String(m.mime_type),
  }));
}

/**
 * Une page de registre qui porte plusieurs actes (un baptême et une sépulture
 * sur la même vue) est rangée une fois par acte, sous le nom de chacun
 * (storeSourceImage). Ces copies se reconnaissent à leur contenu identique
 * (empreinte SHA-256) : « samePage » les relie, « pageSuggestions » propose de
 * reprendre une page déjà dans l'arbre pour un autre acte de la même cote et
 * de la même vue, et la route /:id/images/reuse la rattache.
 */
export interface OtherAct {
  sourceId: string;
  title: string;
}

/** Pour chaque image de la source : les autres actes (sources) qui ont la même page. */
export function samePage(db: DatabaseSync, sourceId: string): Map<string, OtherAct[]> {
  const rows = db
    .prepare(
      `SELECT m.id AS media_id, s.id AS source_id, s.title
       FROM media m
       JOIN media o ON o.sha256 = m.sha256 AND o.deleted_at IS NULL AND o.source_id IS NOT NULL AND o.source_id <> m.source_id
       JOIN sources s ON s.id = o.source_id AND s.deleted_at IS NULL
       WHERE m.source_id = ? AND m.deleted_at IS NULL
       ORDER BY s.title`,
    )
    .all(sourceId) as { media_id: string; source_id: string; title: string }[];
  const out = new Map<string, OtherAct[]>();
  for (const r of rows) {
    const list = out.get(r.media_id) ?? out.set(r.media_id, []).get(r.media_id)!;
    if (!list.some((a) => a.sourceId === r.source_id)) list.push({ sourceId: r.source_id, title: String(r.title) });
  }
  return out;
}


/** Une page déjà dans l'arbre qui pourrait servir à cette source. */
export interface PageSuggestion {
  mediaId: string;
  fileName: string;
  view: string | null;
  sourceId: string;
  title: string;
}

/**
 * Pages déjà rangées dans un autre acte de la même cote et de la même vue
 * (ou d'une vue comprise dans celle de la source, « 70-72 »), que cette source
 * n'a pas encore. Rien quand la source n'a ni cote ni vue.
 */
export function pageSuggestions(db: DatabaseSync, sourceId: string): PageSuggestion[] {
  const source = db.prepare("SELECT call_number, view FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId);
  const call = compactCallNumber(source?.call_number as string | null);
  const views = viewNumbers(source?.view as string | null);
  if (!call || views.size === 0) return [];
  const own = new Set((db.prepare("SELECT sha256 FROM media WHERE source_id = ? AND deleted_at IS NULL").all(sourceId) as { sha256: string }[]).map((r) => r.sha256));
  const rows = db
    .prepare(
      `SELECT m.id, m.sha256, m.original_name, m.path, COALESCE(m.view, s.view) AS view, s.id AS source_id, s.title, s.call_number
       FROM media m JOIN sources s ON s.id = m.source_id AND s.deleted_at IS NULL
       WHERE m.deleted_at IS NULL AND s.id <> ? AND s.call_number IS NOT NULL
       ORDER BY s.title, m.position`,
    )
    .all(sourceId) as Record<string, string | null>[];
  const seen = new Set<string>();
  const out: PageSuggestion[] = [];
  for (const r of rows) {
    if (compactCallNumber(r.call_number) !== call || own.has(String(r.sha256)) || seen.has(String(r.sha256))) continue;
    const imageViews = viewNumbers(r.view ?? viewFromFileName(String(r.original_name ?? "")));
    if (![...imageViews].some((v) => views.has(v))) continue;
    seen.add(String(r.sha256));
    out.push({ mediaId: String(r.id), fileName: String(r.original_name || path.basename(String(r.path))), view: r.view ?? null, sourceId: String(r.source_id), title: String(r.title) });
    if (out.length >= 12) break;
  }
  return out;
}

/** Numérote 0, 1, 2… les images données, dans cet ordre (seules celles dont la place change sont réécrites). */
export function setImageOrder(db: DatabaseSync, sourceId: string, ids: string[]): void {
  const current = new Map((db.prepare("SELECT id, position FROM media WHERE source_id = ? AND deleted_at IS NULL").all(sourceId) as { id: string; position: number }[]).map((r) => [r.id, Number(r.position)]));
  ids.forEach((id, position) => {
    if (current.has(id) && current.get(id) !== position) updateRow(db, "media", id, { position });
  });
}

/**
 * Retire l'image de son acte ; renvoie cet acte et le fichier qui ne sert plus.
 * Une page qui porte plusieurs actes a une fiche et un fichier par acte : seule
 * celle-ci est touchée. Une image qui sert aussi de portrait, ou reliée à une
 * personne ou à un événement, quitte l'acte mais reste dans l'arbre (file null).
 * Renvoie false si l'image n'existe pas ou n'est dans aucun acte.
 */
export function removeFromAct(db: DatabaseSync, mediaId: string): { sourceId: string; file: string | null } | false {
  const row = db.prepare("SELECT source_id, path FROM media WHERE id = ? AND source_id IS NOT NULL AND deleted_at IS NULL").get(mediaId);
  if (!row) return false;
  const elsewhere = db
    .prepare("SELECT 1 FROM persons WHERE portrait_media_id = ? AND deleted_at IS NULL UNION SELECT 1 FROM media_links WHERE media_id = ? AND deleted_at IS NULL")
    .get(mediaId, mediaId);
  if (elsewhere) updateRow(db, "media", mediaId, { source_id: null });
  else deleteRow(db, "media", mediaId);
  const sourceId = String(row.source_id);
  setImageOrder(db, sourceId, sourceImages(db, sourceId).map((i) => i.id));
  return { sourceId, file: elsewhere ? null : String(row.path) };
}

/**
 * Déplace l'image d'un acte : dans la source `targetId` (la sienne si absente),
 * avant l'image `before` (à la fin si absente). Renvoie la source d'où elle
 * vient, ou false si l'image n'existe pas. Invalid quand la source visée
 * n'existe pas, que « before » n'en est pas une image, ou qu'elle a déjà ce
 * fichier (already_attached).
 */
export function placeImage(db: DatabaseSync, mediaId: string, targetId: string | null, before: string | null): { from: string } | false {
  const media = db.prepare("SELECT source_id, sha256 FROM media WHERE id = ? AND source_id IS NOT NULL AND deleted_at IS NULL").get(mediaId);
  if (!media) return false;
  const from = String(media.source_id);
  const to = targetId ?? from;
  if (to !== from) {
    if (!db.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(to)) throw new Invalid("not_found");
    if (db.prepare("SELECT 1 FROM media WHERE sha256 = ? AND source_id = ? AND deleted_at IS NULL").get(String(media.sha256), to)) throw new Invalid("already_attached");
  }
  const others = sourceImages(db, to).filter((i) => i.id !== mediaId).map((i) => i.id);
  const at = before === null ? others.length : others.indexOf(before);
  if (at < 0) throw new Invalid("invalid");
  if (to !== from) {
    updateRow(db, "media", mediaId, { source_id: to, position: at });
    setImageOrder(db, from, sourceImages(db, from).map((i) => i.id));
  }
  setImageOrder(db, to, [...others.slice(0, at), mediaId, ...others.slice(at)]);
  return { from };
}

/** Sources dont les images ne sont pas dans l'ordre de leurs noms, avec l'ordre attendu. */
export function imageOrderChecks(db: DatabaseSync, ids?: string[]) {
  const sources =
    ids ??
    (db.prepare("SELECT source_id AS id FROM media WHERE source_id IS NOT NULL AND deleted_at IS NULL GROUP BY source_id HAVING COUNT(*) > 1").all() as { id: string }[]).map((r) => r.id);
  return sources.flatMap((sourceId) => {
    const source = db.prepare("SELECT title FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId);
    if (!source) return [];
    const images = sourceImages(db, sourceId);
    const expected = imageOrderIssue(images);
    if (!expected) return [];
    const nameOf = (id: string) => {
      const i = images.find((x) => x.id === id)!;
      return i.originalName || path.basename(i.path);
    };
    return [{ sourceId, title: String(source.title), current: images.map((i) => ({ id: i.id, fileName: nameOf(i.id), view: i.view })), expected, expectedNames: expected.map(nameOf) }];
  });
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
 * un fichier renommé ne s'annule pas) et au démarrage. Quand sa source a des
 * citations sans rapport (rien pour choisir le nom), une image garde son nom et
 * change seulement de dossier. Elle n'est pas touchée quand son fichier sert
 * aussi à une autre image, ou quand il manque.
 * Si la base refuse le nouveau chemin, le fichier reprend son ancien nom.
 * Renvoie le nombre d'images renommées.
 */
export function renameSourceImages(db: DatabaseSync, mediaDir: string, ids?: Iterable<string>): number {
  let renamed = 0;
  for (const sourceId of sourcesWithImages(db, ids)) renamed += renameInOrder(db, mediaDir, sourceId);
  return renamed;
}

function sourcesWithImages(db: DatabaseSync, ids?: Iterable<string>): string[] {
  const live = (
    db.prepare("SELECT DISTINCT m.source_id AS id FROM media m JOIN sources s ON s.id = m.source_id AND s.deleted_at IS NULL WHERE m.deleted_at IS NULL").all() as { id: string }[]
  ).map((r) => r.id);
  if (ids === undefined) return live;
  const wanted = new Set(ids);
  return live.filter((id) => wanted.has(id));
}

/** Ce que renameSourceImages ferait pour toutes les images : ancien et nouveau chemins. */
export function planRefiling(db: DatabaseSync, mediaDir: string): { from: string; to: string }[] {
  return sourcesWithImages(db).flatMap((id) => planInOrder(db, mediaDir, id).map(({ from, to }) => ({ from, to })));
}

/**
 * Répare les vues lues dans la cote avant la 0.28.1 : « 3E 6496 - Lot 1 - Média 282 »
 * donnait la vue 6496. Une vue n'est corrigée que si tout concorde : c'est un nombre
 * de la cote, elle est écrite en 4 chiffres dans le nom d'origine, et ce nom donne
 * maintenant une autre vue. Une vue tapée à la main n'est donc pas touchée. Les
 * fichiers sont renommés ensuite (renameSourceImages). Renvoie le nombre d'images corrigées.
 */
export function repairViews(db: DatabaseSync): number {
  const rows = db
    .prepare(
      `SELECT m.id, m.view, m.original_name, s.id AS source_id, s.view AS source_view, s.call_number
       FROM media m JOIN sources s ON s.id = m.source_id AND s.deleted_at IS NULL
       WHERE m.deleted_at IS NULL AND s.call_number IS NOT NULL AND m.original_name IS NOT NULL ORDER BY m.position, m.created_at`,
    )
    .all() as Record<string, string | null>[];
  const wrong = (view: string | null, r: Record<string, string | null>) =>
    view !== null &&
    /^\d+$/.test(view) &&
    (r.call_number!.match(/\d+/g) ?? []).some((n) => Number(n) === Number(view)) &&
    r.original_name!.split(/[\s_.]+/).some((t) => /^\d{4}$/.test(t) && Number(t) === Number(view));
  let repaired = 0;
  const views = new Map<string, Set<string>>();
  transaction(db, () => {
    for (const r of rows) {
      const read = viewFromFileName(r.original_name);
      if (!read) continue;
      if (wrong(r.view!, r) && read !== r.view) {
        updateRow(db, "media", r.id!, { view: read });
        repaired++;
      }
      if (wrong(r.source_view!, r) && read !== r.source_view) (views.get(r.source_id!) ?? views.set(r.source_id!, new Set()).get(r.source_id!)!).add(read);
    }
    for (const [id, found] of views) updateRow(db, "sources", id, { view: [...found].join(", ") });
  });
  return repaired;
}

/** Dossiers d'avant la 0.27 : « naissances/AD30/ », « deces/AD/ », ou le type d'acte seul. */
const OLD_LAYOUT = /^(naissances|mariages|deces|militaire|recensements|notaires|autres)\/((AD|AM|AN|SHD)[0-9AB]*\/)?[^/]+$/;
/** Reste-t-il des images rangées à l'ancienne façon, à montrer au propriétaire avant de les déplacer ? */
export function waitsForRefiling(db: DatabaseSync, mediaDir: string): boolean {
  return planRefiling(db, mediaDir).some((m) => OLD_LAYOUT.test(m.from));
}

/** `stem.ext` pour la première image, `stem_2.ext` pour la deuxième… */
function numbered(wanted: string, n: number): string {
  if (n === 1) return wanted;
  const dot = wanted.lastIndexOf(".");
  return dot > wanted.lastIndexOf("/") ? `${wanted.slice(0, dot)}_${n}${wanted.slice(dot)}` : `${wanted}_${n}`;
}

/** Les renommages à faire pour les images d'une source (voir renameInOrder), sans rien toucher. */
function planInOrder(db: DatabaseSync, mediaDir: string, sourceId: string): { id: string; from: string; to: string }[] {
  const images = sourceImages(db, sourceId);
  const keepNames = sourceSubject(db, sourceId).ambiguous;
  const ours = new Set(images.map((i) => i.path));
  const seen = new Map<string, number>();
  const taken = new Set<string>();
  const plan: { id: string; from: string; to: string }[] = [];
  const sourceView = (db.prepare("SELECT view FROM sources WHERE id = ?").get(sourceId) as { view: string | null } | undefined)?.view ?? null;
  for (const image of images) {
    const ext = path.extname(image.path).slice(1).toLowerCase() || "jpg";
    // Une image rangée sans vue reprend celle de son nom d'origine (rattrape les anciens ajouts),
    // sauf si la source en dit plus (« 136-137 » pour l'image 136, seule image de l'acte).
    const read = viewFromFileName(image.originalName);
    const covered = images.length === 1 && read !== null && [...viewNumbers(read)].every((v) => viewNumbers(sourceView).has(v));
    const named = sourceImagePath(db, sourceId, image.view ?? (covered ? null : read), ext);
    // Citations sans rapport : rien ne dit quelles personnes l'image montre, elle garde son nom.
    const wanted = keepNames ? `${path.posix.dirname(named)}/${path.posix.basename(image.path)}` : named;
    const n = (seen.get(wanted) ?? 0) + 1;
    seen.set(wanted, n);
    let target = numbered(wanted, n);
    if (image.path === target) {
      taken.add(target);
      continue;
    }
    if (db.prepare("SELECT 1 FROM media WHERE path = ? AND id <> ? AND deleted_at IS NULL").get(image.path, image.id)) continue;
    const file = insideFolder(mediaDir, image.path);
    if (!existsSync(file) || !statSync(file).isFile()) continue;
    // Nom pris par un fichier qui n'est pas une image de cette source : on garde le nom actuel s'il convient, sinon le suivant libre.
    const busy = (p: string) => taken.has(p) || (!ours.has(p) && existsSync(insideFolder(mediaDir, p)));
    if (busy(target)) {
      if (hasWantedName(image.path, wanted)) {
        taken.add(image.path);
        continue;
      }
      target = withUniqueSuffix(wanted, busy);
    }
    taken.add(target);
    plan.push({ id: image.id, from: image.path, to: target });
  }
  return plan;
}

/**
 * Renomme les images d'une source d'après ce qu'elle montre, dans leur ordre :
 * la première sous le nom voulu, les suivantes au même nom suivies de _2, _3…
 * Deux images échangées échangent donc leurs noms (en passant par un nom
 * provisoire). Une image n'est pas touchée quand son fichier sert aussi à une
 * autre image ou qu'il manque ; quand le nom voulu est pris par un autre
 * fichier, elle prend le suivant libre. Renvoie le nombre d'images renommées.
 */
function renameInOrder(db: DatabaseSync, mediaDir: string, sourceId: string): number {
  const plan = planInOrder(db, mediaDir, sourceId);
  if (plan.length === 0) return 0;
  // 1. Chaque fichier sous un nom provisoire, pour que deux images puissent échanger leurs noms.
  const moved: { id: string; from: string; temp: string; to: string; done?: boolean }[] = [];
  for (const step of plan) {
    const temp = `${step.from}.${step.id}.tmp`;
    try {
      renameSync(insideFolder(mediaDir, step.from), insideFolder(mediaDir, temp));
      moved.push({ ...step, temp });
    } catch {
      // Ce fichier garde son nom.
    }
  }
  // 2. Puis sous son nom définitif (le nom d'origine, si c'est impossible).
  for (const m of moved) {
    const to = insideFolder(mediaDir, m.to);
    try {
      if (existsSync(to)) throw new Error("taken");
      mkdirSync(path.dirname(to), { recursive: true });
      renameSync(insideFolder(mediaDir, m.temp), to);
      m.done = true;
    } catch {
      renameSync(insideFolder(mediaDir, m.temp), insideFolder(mediaDir, m.from));
    }
  }
  const done = moved.filter((m) => m.done);
  try {
    transaction(db, () => {
      for (const m of done) updateRow(db, "media", m.id, { path: m.to });
    });
  } catch {
    // La base refuse : chaque fichier reprend son nom (par un nom provisoire, au cas où deux s'échangeaient).
    for (const m of done) renameSync(insideFolder(mediaDir, m.to), insideFolder(mediaDir, m.temp));
    for (const m of done) renameSync(insideFolder(mediaDir, m.temp), insideFolder(mediaDir, m.from));
    return 0;
  }
  return done.length;
}

type WithId = { Params: { id: string } };

export const portraitRoutes =
  (store: Store, mediaDir: string): FastifyPluginAsync =>
  async (app) => {
    app.put<WithId>("/:id/portrait", { bodyLimit: Math.ceil(MAX_PORTRAIT_BYTES * 1.4) + 4096 }, async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        if (!db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(request.params.id)) return false;
        const data = decodeUpload(body.data, MAX_PORTRAIT_BYTES);
        const type = imageType(data);
        if (!type) throw new Invalid("not_image");
        const mediaId = storePortrait(db, mediaDir, request.params.id, data, type, typeof body.fileName === "string" ? body.fileName : "");
        if (!mediaId) return false;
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
  (store: Store, mediaDir: string, images: ImageJobs): FastifyPluginAsync =>
  async (app) => {
    app.post<WithId>("/:id/images", { bodyLimit: Math.ceil(MAX_SOURCE_IMAGE_BYTES * 1.4) + 4096 }, async (request, reply) => {
      // Conversion d'un TIFF ou d'un BMP d'abord, dans la file d'attente des images (seulement pour qui peut enregistrer).
      let converted: Awaited<ReturnType<typeof convertForEditor>>;
      try {
        converted = await convertForEditor(images, request);
      } catch (e) {
        if (e instanceof ServerBusy) return reply.code(503).header("Retry-After", "15").send({ error: "server_busy" });
        throw e;
      }
      return edit(store, request, reply, (db, body) => {
        const sourceId = request.params.id;
        if (!db.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId)) return false;
        const data = decodeUpload(body.data, MAX_SOURCE_IMAGE_BYTES);
        const type = documentType(data);
        if (!type) throw new Invalid("not_document");
        const view = typeof body.view === "string" && body.view.trim() ? body.view.trim().slice(0, 50) : null;
        const fileName = typeof body.fileName === "string" ? body.fileName : "";
        return storeSourceImage(db, mediaDir, sourceId, data, type, fileName, view, preconvertedPages(converted));
      });
    });

    // Reprend une page déjà dans l'arbre (rangée pour un autre acte, ou un portrait) comme image de cette source :
    // copiée sous le nom de cet acte. Refusée si la source a déjà ce fichier (already_attached).
    app.post<WithId>("/:id/images/reuse", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const sourceId = request.params.id;
        if (!db.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId)) return false;
        const media = db.prepare("SELECT path, original_name, view FROM media WHERE id = ? AND deleted_at IS NULL").get(String(body.mediaId ?? ""));
        if (!media) throw new Invalid("not_found");
        const file = insideFolder(mediaDir, String(media.path));
        if (!existsSync(file) || !statSync(file).isFile()) throw new Invalid("media_file_missing");
        const data = readFileSync(file);
        const type = documentType(data);
        if (!type) throw new Invalid("not_document");
        const view = typeof body.view === "string" && body.view.trim() ? body.view.trim().slice(0, 50) : media.view ? String(media.view) : null;
        return storeSourceImage(db, mediaDir, sourceId, data, type, String(media.original_name || path.basename(String(media.path))), view);
      }),
    );

    app.delete<{ Params: { id: string; mediaId: string } }>("/:id/images/:mediaId", async (request, reply) =>
      edit(store, request, reply, (db) => {
        const { id, mediaId } = request.params;
        if (!db.prepare("SELECT 1 FROM media WHERE id = ? AND source_id = ? AND deleted_at IS NULL").get(mediaId, id)) return false;
        // Le fichier reste dans le dossier des médias ; seule la fiche de l'image disparaît.
        removeFromAct(db, mediaId);
        return { ok: true };
      }),
    );
    app.post<WithId>("/:id/images/order", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const sourceId = request.params.id;
        if (!db.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId)) return false;
        const ids = body.mediaIds;
        const current = sourceImages(db, sourceId).map((i) => i.id);
        // Toutes les images de la source, chacune une fois : un ordre partiel cacherait une image.
        if (!Array.isArray(ids) || ids.length !== current.length || new Set(ids).size !== ids.length || !ids.every((id) => typeof id === "string" && current.includes(id)))
          throw new Invalid("invalid");
        setImageOrder(db, sourceId, ids as string[]);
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

/** Un média de la médiathèque : image d'acte (rangée dans une source), portrait ou image d'un lieu. */
export interface MediaItem {
  /** Types des actes que montre l'image (BIRT, MARR… ou PRESS) ; vide : aucun acte reconnu. */
  types: string[];
  id: string;
  kind: "act" | "portrait" | "place";
  /** Nom du fichier d'origine (tel qu'envoyé ou importé). */
  fileName: string;
  /** Nom du fichier rangé dans le dossier des médias (docs/nommage-des-medias.md). */
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: string;
  source: { id: string; title: string; kind: string; view: string | null } | null;
  /** Personnes concernées : celles de l'acte (via ses citations) ou du portrait. */
  people: { id: string; surname: string; given: string }[];
  /** Les autres actes de la même page (même contenu rangé dans d'autres sources). */
  otherActs: OtherAct[];
  /** Lieux que l'image montre (écran Lieux), avec le genre, le titre et la date (GEDCOM) qu'elle y a. */
  places: { id: string; name: string; kind: string | null; title: string | null; date: string | null }[];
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
  // Ce que montre chaque acte (naissance, mariage…), d'après son titre et ce qu'il prouve.
  const kindOf = db.prepare("SELECT kind FROM sources WHERE id = ?");
  const typeOf = new Map<string, string | null>();
  const typeOfSource = (sourceId: string) => {
    if (!typeOf.has(sourceId)) typeOf.set(sourceId, actType(db, sourceId, String(kindOf.get(sourceId)?.kind ?? "")));
    return typeOf.get(sourceId)!;
  };
  // Pages identiques rangées dans plusieurs sources : empreinte → actes.
  const actsOf = new Map<string, OtherAct[]>();
  for (const r of db
    .prepare(
      `SELECT m.sha256, s.id, s.title FROM media m JOIN sources s ON s.id = m.source_id AND s.deleted_at IS NULL
       WHERE m.deleted_at IS NULL AND m.sha256 IN (
         SELECT sha256 FROM media WHERE deleted_at IS NULL AND source_id IS NOT NULL GROUP BY sha256 HAVING COUNT(DISTINCT source_id) > 1)
       ORDER BY s.title`,
    )
    .all() as { sha256: string; id: string; title: string }[]) {
    const list = actsOf.get(r.sha256) ?? actsOf.set(r.sha256, []).get(r.sha256)!;
    if (!list.some((a) => a.sourceId === r.id)) list.push({ sourceId: r.id, title: String(r.title) });
  }
  const placesOf = new Map<string, MediaItem["places"]>();
  for (const l of db
    .prepare(
      `SELECT l.media_id, l.kind, l.title, l.date_gedcom, p.id, p.name, p.postal_code, p.department_code, p.department_name, p.region_name, p.country
       FROM media_links l JOIN places p ON p.id = l.place_id AND p.deleted_at IS NULL WHERE l.deleted_at IS NULL ORDER BY l.created_at`,
    )
    .all() as Record<string, string | null>[]) {
    const list = placesOf.get(l.media_id!) ?? placesOf.set(l.media_id!, []).get(l.media_id!)!;
    const name = placeShortLabel({ name: l.name!, postalCode: l.postal_code ?? undefined, departmentCode: l.department_code ?? undefined, departmentName: l.department_name ?? undefined, regionName: l.region_name ?? undefined, country: l.country ?? undefined });
    list.push({ id: l.id!, name, kind: l.kind ?? null, title: l.title ?? null, date: l.date_gedcom ?? null });
  }
  const rows = db
    .prepare(
      `SELECT m.id, m.sha256, m.original_name, m.path, m.mime_type, m.size_bytes, m.created_at, COALESCE(m.view, s.view) AS view, s.id AS source_id, s.title, s.kind
       FROM media m LEFT JOIN sources s ON s.id = m.source_id AND s.deleted_at IS NULL
       WHERE m.deleted_at IS NULL ORDER BY m.created_at DESC, m.position`,
    )
    .all();
  return rows.flatMap((m): MediaItem[] => {
    const id = String(m.id);
    const sourceId = m.source_id ? String(m.source_id) : null;
    const portraits = sourceId ? [] : (portraitOf.all(id) as { id: string }[]).map((r) => person(String(r.id)));
    // Un ancien portrait retiré de sa fiche n'est plus montré.
    const places = placesOf.get(id) ?? [];
    if (!sourceId && portraits.length === 0 && places.length === 0) return [];
    const otherActs = sourceId ? (actsOf.get(String(m.sha256)) ?? []).filter((a) => a.sourceId !== sourceId) : [];
    const types = sourceId ? [sourceId, ...otherActs.map((a) => a.sourceId)].map(typeOfSource) : [];
    return [{
      id,
      types: [...new Set(types.filter((x): x is string => x !== null))],
      kind: sourceId ? "act" : portraits.length ? "portrait" : "place",
      fileName: String(m.original_name || path.basename(String(m.path))),
      storedName: path.basename(String(m.path)),
      mimeType: String(m.mime_type),
      sizeBytes: Number(m.size_bytes),
      addedAt: String(m.created_at),
      source: sourceId ? { id: sourceId, title: String(m.title), kind: String(m.kind), view: m.view ? String(m.view) : null } : null,
      people: sourceId ? peopleOfSource(sourceId) : portraits,
      otherActs,
      places,
    }];
  });
}

/**
 * Aperçu pour l'IA (outil MCP view_image), en JSON : l'image en base64 (JPEG
 * réduit, ou une partie agrandie), sa taille et celle de l'original.
 * Paramètres : max (plus grand côté), region (« gauche,haut,largeur,hauteur »
 * en fractions de 0 à 1), rotate (0, 90, 180, 270), enhance (1 : gris contrasté).
 */
export async function previewAnswer(images: ImageJobs, file: string, mimeType: string, query: PreviewQuery): Promise<Record<string, unknown>> {
  const rotate = Number(query.rotate ?? 0);
  if (![0, 90, 180, 270].includes(rotate)) throw new PreviewError("invalid_region");
  const options = {
    maxSide: query.max ? Number(query.max) || undefined : undefined,
    region: parseRegion(query.region),
    rotate: rotate as 0 | 90 | 180 | 270,
    enhance: query.enhance === "1" || query.enhance === "true",
  };
  const bytes = statSync(file).size;
  if (!DECODABLE.has(mimeType)) {
    // Un WebP ou un GIF léger est montré tel quel ; le reste (PDF) ne s'affiche pas.
    const plain = !options.region && !options.rotate && !options.enhance;
    if (plain && (mimeType === "image/webp" || mimeType === "image/gif") && bytes <= MAX_PASSTHROUGH_BYTES)
      return { mimeType, data: readFileSync(file).toString("base64"), width: 0, height: 0, original: { width: 0, height: 0 }, bytes };
    throw new PreviewError("preview_unsupported");
  }
  const preview = await images.preview(file, mimeType, options);
  return {
    mimeType: preview.mimeType,
    data: preview.data.toString("base64"),
    width: preview.width,
    height: preview.height,
    original: preview.original,
    bytes,
  };
}

/** Formats que la file d'attente sait réduire et recadrer. */
const DECODABLE = new Set(["image/jpeg", "image/png", "image/tiff", "image/bmp"]);

/** Réponse d'un aperçu qui n'a pas pu se faire. */
export function previewFailure(reply: FastifyReply, e: unknown, mimeType: string) {
  if (e instanceof ServerBusy) return reply.code(503).header("Retry-After", "15").send({ error: "server_busy" });
  if (e instanceof PreviewError) return reply.code(422).send({ error: e.message, mimeType });
  if (e instanceof ImageJobError) {
    if (e.message === "image_failed" || e.message === "image_timeout") return reply.code(503).header("Retry-After", "15").send({ error: e.message });
    return reply.code(422).send({ error: e.message, mimeType });
  }
  throw e;
}

/**
 * Un TIFF ou un BMP envoyé est converti par la file d'attente des images (dans le
 * processus à part), avant l'enregistrement : rien de lourd dans le serveur.
 * undefined : rien à convertir. Une erreur connue (fichier illisible) est rendue
 * telle quelle, pour que l'enregistrement la signale (Invalid).
 */
export async function convertFirst(images: ImageJobs, data: Buffer | null): Promise<StorablePage[] | { error: string } | undefined> {
  if (!data) return undefined;
  const type = documentType(data);
  if (!type || !CONVERTED_TYPES.has(type.mime)) return undefined;
  try {
    return await images.storable(data, type.mime);
  } catch (e) {
    if (e instanceof ImageJobError) return { error: e.message };
    throw e;
  }
}

/** convertFirst pour le fichier envoyé dans une requête ({ data }), seulement pour qui peut enregistrer. */
export async function convertForEditor(images: ImageJobs, request: FastifyRequest): ReturnType<typeof convertFirst> {
  if (request.user?.role !== "owner" && request.user?.role !== "editor") return undefined;
  let data: Buffer;
  try {
    data = decodeUpload((request.body as { data?: unknown } | undefined)?.data, MAX_SOURCE_IMAGE_BYTES);
  } catch {
    // L'enregistrement signalera l'erreur.
    return undefined;
  }
  return convertFirst(images, data);
}

/** Les pages converties pour storeSourceImage, ou l'erreur du fichier. */
export function preconvertedPages(value: StorablePage[] | { error: string } | undefined): StorablePage[] | undefined {
  if (value && !Array.isArray(value)) throw new Invalid(["image_too_large", "image_unreadable", "image_too_large_for_server"].includes(value.error) ? value.error : "image_failed");
  return value;
}
export interface PreviewQuery {
  max?: string;
  region?: string;
  rotate?: string;
  enhance?: string;
}

export const mediaRoutes =
  (store: Store, mediaDir: string, images: ImageJobs, thumbnails: Thumbnails): FastifyPluginAsync =>
  async (app) => {
    app.post("/delete", async (request, reply) => {
      let paths: string[] | null = null;
      let erase = false;
      let touched = new Set<string>();
      const answer = edit(store, request, reply, (db, body) => {
        const ids = body.ids;
        if (!Array.isArray(ids) || ids.length === 0 || ids.length > 5000 || !ids.every((id) => typeof id === "string")) throw new Invalid();
        const live = db.prepare("SELECT source_id FROM media WHERE id = ? AND deleted_at IS NULL");
        touched = new Set((ids as string[]).map((id) => live.get(id)?.source_id).filter((s): s is string => typeof s === "string"));
        const removed = removeMedia(db, ids as string[]);
        if (removed.length === 0) return false;
        for (const sourceId of touched) setImageOrder(db, sourceId, sourceImages(db, sourceId).map((i) => i.id));
        paths = removed;
        erase = body.eraseFiles === true;
        return { ok: true };
      });
      if (!paths) return answer;
      const erased = erase ? eraseFiles(store.realDb, mediaDir, paths) : 0;
      // Un nom libéré par un fichier effacé revient à l'image suivante de l'acte.
      if (erased && touched.size) store.onSourcesChanged?.(touched);
      return { media: (paths as string[]).length, erased };
    });
    app.post<WithId>("/:id/remove", async (request, reply) => {
      let removed: { sourceId: string; file: string | null } | null = null;
      let erase = false;
      const answer = await edit(store, request, reply, (db, body) => {
        const result = removeFromAct(db, request.params.id);
        if (!result) return false;
        removed = result;
        erase = body.eraseFile === true;
        return { ok: true, sourceId: result.sourceId, revisionId: currentRevisionId() };
      });
      if (!removed) return answer;
      const { sourceId, file } = removed as { sourceId: string; file: string | null };
      // eraseFiles laisse un fichier dont une autre image se sert.
      const erased = erase && file ? eraseFiles(store.realDb, mediaDir, [file]) : 0;
      if (erased) store.onSourcesChanged?.(new Set([sourceId]));
      return { ...(answer as object), erased };
    });
    app.get("/", async () => listMedia(store.db));
    app.get("/refile", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
      const moves = planRefiling(store.realDb, mediaDir);
      return { count: moves.length, moves };
    });
    app.post("/refile", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
      return { renamed: renameSourceImages(store.realDb, mediaDir) };
    });
    app.get<{ Querystring: { sources?: string } }>("/order-check", async (request) => {
      const ids = request.query.sources?.split(",").filter(Boolean).slice(0, 2000);
      return imageOrderChecks(store.db, ids?.length ? ids : undefined);
    });
    app.post<WithId>("/:id/place", async (request, reply) => {
      let from: string | null = null;
      const answer = await edit(store, request, reply, (db, body) => {
        const target = typeof body.sourceId === "string" && body.sourceId ? body.sourceId : null;
        const before = typeof body.before === "string" && body.before ? body.before : null;
        const placed = placeImage(db, request.params.id, target, before);
        if (!placed) return false;
        from = placed.from;
        return { ok: true, from: placed.from };
      });
      // La source quittée renumérote ses images restantes (la source d'arrivée l'est par edit).
      if (from) store.onSourcesChanged?.(new Set([from]));
      return answer;
    });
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
    /** Le fichier d'une image déjà trouvée visible : son nom peut être masqué dans la copie d'un lecteur (privacy/shared-sources.ts). */
    const realPath = (id: string, shown: string) => String(store.realDb.prepare("SELECT path FROM media WHERE id = ?").get(id)?.path ?? shown);
    app.get<{ Params: { id: string }; Querystring: PreviewQuery }>("/:id/preview", async (request, reply) => {
      const media = store.db.prepare("SELECT path, mime_type FROM media WHERE id = ? AND deleted_at IS NULL").get(request.params.id);
      if (!media) return reply.code(404).send({ error: "not_found" });
      let file: string;
      try {
        file = insideFolder(mediaDir, realPath(request.params.id, String(media.path)));
      } catch {
        return reply.code(404).send({ error: "not_found" });
      }
      if (!existsSync(file)) return reply.code(404).send({ error: "media_file_missing" });
      try {
        return await previewAnswer(images, file, String(media.mime_type), request.query);
      } catch (e) {
        return previewFailure(reply, e, String(media.mime_type));
      }
    });
    const sendImage = async (request: FastifyRequest<WithId>, reply: FastifyReply, small: boolean) => {
      const media = store.db.prepare("SELECT path, mime_type, sha256 FROM media WHERE id = ? AND deleted_at IS NULL").get(request.params.id);
      if (!media) return reply.code(404).send({ error: "not_found" });
      let file: string;
      try {
        file = insideFolder(mediaDir, realPath(request.params.id, String(media.path)));
      } catch {
        return reply.code(404).send({ error: "not_found" });
      }
      if (!existsSync(file)) return reply.code(404).send({ error: "not_found" });
      const thumb = small ? await thumbnails.get({ sha256: String(media.sha256), path: realPath(request.params.id, String(media.path)), mimeType: String(media.mime_type) }) : null;
      const etag = `"${String(media.sha256)}${thumb ? "-v" : ""}"`;
      reply.header("Cache-Control", REVALIDATED).header("ETag", etag).header("X-Content-Type-Options", "nosniff");
      if (request.headers["if-none-match"] === etag) return reply.code(304).send();
      if (thumb) return reply.header("Content-Type", "image/jpeg").send(thumb);
      return reply
        .header("Content-Type", String(media.mime_type))
        .header("Content-Length", String(statSync(file).size))
        // En flux : un gros scan n'est pas chargé en entier dans la mémoire du serveur.
        .send(createReadStream(file));
    };
    app.get<WithId>("/:id/file", (request, reply) => sendImage(request, reply, false));
    app.get<WithId>("/:id/thumb", (request, reply) => sendImage(request, reply, true));
  };
