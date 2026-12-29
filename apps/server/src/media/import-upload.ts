/**
 * Envoi d'une image d'acte dans le dossier d'import, en un ou plusieurs
 * morceaux (outil upload_import_file de l'IA). Rien ne change dans l'arbre :
 * l'image attend dans le dossier qu'une proposition attach_media soit acceptée.
 *
 * Les morceaux restent dans un dossier caché (absent de la liste) jusqu'au
 * dernier ; le fichier n'apparaît qu'entier, une fois son empreinte et son
 * format vérifiés. Un envoi abandonné est effacé au bout d'une heure.
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const UPLOADS = ".envois";
const EXPIRES_MS = 60 * 60 * 1000;
/** Ensemble des envois en attente, au plus : le disque du serveur n'est pas sans fond. */
const MAX_PENDING_BYTES = 200 * 1024 * 1024;
const MAX_PENDING = 20;
export const MAX_PARTS = 2000;
/**
 * Au-delà, l'accord de l'utilisateur est demandé : l'image passe par la
 * conversation, écrite en base64 par l'assistant, et mange son forfait.
 */
export const COSTLY_BYTES = 20 * 1024;
/** Estimation prudente : 4 caractères pour 3 octets, et environ un jeton pour 2 caractères de base64. */
export const estimatedTokens = (bytes: number) => Math.ceil((bytes * 4) / 3 / 2 / 1000) * 1000;
/** Taille d'une requête qui porte un morceau. */
export const PART_BODY_LIMIT = 6 * 1024 * 1024;

export class UploadRefused extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;
  constructor(code: string, details: Record<string, unknown> = {}) {
    super(code);
    this.code = code;
    this.details = details;
  }
}

export interface UploadPart {
  fileName: unknown;
  content: unknown;
  part?: unknown;
  parts?: unknown;
  uploadId?: unknown;
  sha256: unknown;
  /** Taille du fichier complet, en octets. */
  size?: unknown;
  /** L'utilisateur a donné son accord, le coût lui ayant été annoncé. */
  costAccepted?: unknown;
}
interface Manifest {
  userId: string;
  fileName: string;
  parts: number;
  sha256: string;
  size: number;
}
export type UploadAnswer = { uploadId: string; received: number; parts: number } | { file: string; size: number; alreadyThere: boolean };

/** Un nom de fichier seul : ni dossier, ni caractère refusé par Windows, ni fichier caché. */
function cleanName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 150 || name.startsWith(".") || name.includes("..") || /[/\\:*?"<>|\u0000-\u001f]/.test(name)) throw new UploadRefused("file_name_invalid");
  return name;
}

function count(value: unknown, fallback: number): number {
  const n = value === undefined || value === null ? fallback : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_PARTS) throw new UploadRefused("invalid");
  return n;
}

function decode(value: unknown): Buffer {
  const text = typeof value === "string" ? value.replace(/^data:[^,]*,/, "").replace(/\s+/g, "") : "";
  if (!text || !/^[A-Za-z0-9+/]+={0,2}$/.test(text) || text.length % 4 === 1) throw new UploadRefused("upload_not_base64");
  return Buffer.from(text, "base64");
}

const folderSize = (folder: string) => readdirSync(folder).filter((f) => f.endsWith(".part")).reduce((sum, f) => sum + statSync(path.join(folder, f)).size, 0);

/** Efface les envois abandonnés ; renvoie les dossiers de ceux qui sont en cours. */
function sweep(root: string, now: number): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .map((name) => path.join(root, name))
    .filter((folder) => {
      if (now - statSync(folder).mtimeMs <= EXPIRES_MS) return true;
      rmSync(folder, { recursive: true, force: true });
      return false;
    });
}

/** Range le fichier entier ; un même nom avec un autre contenu reçoit un numéro, rien n'est écrasé. */
function place(importDir: string, name: string, data: Buffer): { file: string; alreadyThere: boolean } {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  for (let n = 1; n < 1000; n++) {
    const file = n === 1 ? name : `${stem}_${n}${ext}`;
    const full = path.join(importDir, file);
    try {
      writeFileSync(full, data, { flag: "wx" });
      return { file, alreadyThere: false };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      if (statSync(full).isFile() && statSync(full).size === data.length && readFileSync(full).equals(data)) return { file, alreadyThere: true };
    }
  }
  throw new UploadRefused("file_name_invalid");
}

/** Ce que l'assistant doit dire à l'utilisateur avant d'envoyer. */
const costOf = (size: number) => ({
  sizeKb: Math.round(size / 1024),
  estimatedTokens: estimatedTokens(size),
  action:
    "N'envoyez rien de plus. Dites à l'utilisateur la taille de l'image et environ combien de jetons son envoi prendrait sur son forfait, et proposez-lui les moyens qui n'en consomment presque pas : déposer lui-même l'image sur l'acte dans Stemma84, ou fetch_media si elle a une adresse directe. S'il accepte ce coût en toute connaissance, recommencez avec costAccepted: true.",
});

export function receivePart(
  importDir: string,
  userId: string,
  body: UploadPart,
  maxBytes: number,
  typeOf: (data: Buffer) => { ext: string } | null,
  now = Date.now(),
): UploadAnswer {
  const parts = count(body.parts, 1);
  const part = count(body.part, 1);
  if (part > parts) throw new UploadRefused("invalid");
  const data = decode(body.content);
  const root = path.join(importDir, UPLOADS);
  const pending = sweep(root, now);

  let uploadId: string;
  let manifest: Manifest;
  let folder: string;
  if (body.uploadId === undefined || body.uploadId === null || body.uploadId === "") {
    if (part !== 1) throw new UploadRefused("upload_unknown");
    const sha256 = typeof body.sha256 === "string" ? body.sha256.trim().toLowerCase() : "";
    if (!/^[0-9a-f]{64}$/.test(sha256)) throw new UploadRefused("upload_hash_required");
    const size = parts === 1 ? data.length : body.size;
    if (typeof size !== "number" || !Number.isInteger(size) || size < data.length) throw new UploadRefused("upload_size_required");
    if (size > maxBytes) throw new UploadRefused("too_large");
    manifest = { userId, fileName: cleanName(body.fileName), parts, sha256, size };
    if (size > COSTLY_BYTES && body.costAccepted !== true) throw new UploadRefused("upload_costly", costOf(size));
    if (pending.length >= MAX_PENDING) throw new UploadRefused("upload_too_many");
    uploadId = randomUUID();
    folder = path.join(root, uploadId);
  } else {
    uploadId = String(body.uploadId);
    folder = path.join(root, uploadId);
    if (!/^[0-9a-f-]{36}$/.test(uploadId) || !existsSync(path.join(folder, "envoi.json"))) throw new UploadRefused("upload_unknown");
    manifest = JSON.parse(readFileSync(path.join(folder, "envoi.json"), "utf8")) as Manifest;
    // L'envoi de quelqu'un d'autre n'existe pas pour ce compte.
    if (manifest.userId !== userId) throw new UploadRefused("upload_unknown");
    if (manifest.parts !== parts) throw new UploadRefused("invalid");
  }
  const received = existsSync(folder) ? folderSize(folder) : 0;
  // La taille annoncée est celle que l'utilisateur a acceptée (un morceau renvoyé ne compte qu'une fois).
  const again = path.join(folder, `${part}.part`);
  const replaced = existsSync(again) ? statSync(again).size : 0;
  if (received - replaced + data.length > manifest.size) {
    rmSync(folder, { recursive: true, force: true });
    throw new UploadRefused("upload_size_mismatch");
  }
  if (pending.reduce((sum, f) => sum + folderSize(f), 0) + data.length > MAX_PENDING_BYTES) throw new UploadRefused("upload_too_many");
  mkdirSync(folder, { recursive: true });
  if (!existsSync(path.join(folder, "envoi.json"))) writeFileSync(path.join(folder, "envoi.json"), JSON.stringify(manifest));
  // Un morceau renvoyé (réponse perdue en route) remplace le précédent.
  writeFileSync(path.join(folder, `${part}.part`), data);

  const missing = Array.from({ length: parts }, (_, i) => i + 1).filter((n) => !existsSync(path.join(folder, `${n}.part`)));
  if (missing.length) {
    // Le dernier morceau est là, mais il en manque avant lui.
    if (part === parts) throw new UploadRefused("upload_part_missing", { uploadId, missing: missing.slice(0, 50) });
    return { uploadId, received: parts - missing.length, parts };
  }
  const whole = Buffer.concat(Array.from({ length: parts }, (_, i) => readFileSync(path.join(folder, `${i + 1}.part`))));
  // Complet, bon ou mauvais : l'envoi est fini.
  rmSync(folder, { recursive: true, force: true });
  if (createHash("sha256").update(whole).digest("hex") !== manifest.sha256) throw new UploadRefused("upload_hash_mismatch");
  const type = typeOf(whole);
  if (!type) throw new UploadRefused("not_document");
  // L'extension suit le contenu : « .jpg » sur un PNG deviendrait un fichier mal reconnu.
  const ext = path.extname(manifest.fileName);
  const same = new RegExp(`^\\.(${type.ext === "jpg" ? "jpe?g" : type.ext === "tif" || type.ext === "tiff" ? "tiff?" : type.ext})$`, "i").test(ext);
  const known = /^\.(jpe?g|png|webp|tiff?|bmp|pdf)$/i.test(ext);
  const name = same ? manifest.fileName : `${known ? manifest.fileName.slice(0, -ext.length) : manifest.fileName}.${type.ext}`;
  return { ...place(importDir, name, whole), size: whole.length };
}
