/**
 * Downloadable backup archive.
 *
 * The archive is a standard TAR file, readable by 7-Zip, Windows (tar), macOS
 * and Linux, so a backup can always be opened without Stemma84:
 *
 *   stemma84-sauvegarde/LISEZMOI.txt
 *   stemma84-sauvegarde/manifest.json
 *   stemma84-sauvegarde/stemma84.db
 *   stemma84-sauvegarde/media/...        the media files, under their usual names
 *
 * TAR rather than ZIP: no size limit (a family tree with its images easily
 * exceeds the 4 GB of classic ZIP), and it is simple enough to write here
 * without a dependency, as a stream (nothing is held in memory).
 *
 * Optional encryption with a password (AES-256-GCM, key derived with scrypt).
 * Encrypted file layout:
 *
 *   "STEMMA84-ENC-1\n" | salt (16 bytes) | IV (12 bytes) | encrypted TAR | tag (16 bytes)
 *
 * Stemma84 can read such an archive back (Réglages → Sauvegardes → « Importer
 * une archive ») : see readTarIndex below and BackupService.importArchive.
 *
 * It is decrypted by Stemma84, or with `npm run decrypt-backup -w @stemma84/server`.
 * The tag at the end proves the file was not altered and the password is right.
 */
import { createCipheriv, createDecipheriv, randomBytes, scrypt as scryptCallback } from "node:crypto";
import { createReadStream, createWriteStream, renameSync, rmSync, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { Readable, Transform, type TransformCallback } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { BackupManifest, BackupMediaEntry } from "./service.ts";

export const ENCRYPTION_MAGIC = Buffer.from("STEMMA84-ENC-1\n", "ascii");
const SCRYPT = { N: 65536, r: 8, p: 1 } as const;

const ROOT = "stemma84-sauvegarde";

const README = `Sauvegarde Stemma84
===================

Ce dossier contient une sauvegarde complète :
- stemma84.db : la base de données (SQLite) ;
- media/ : les images et documents, sous leur nom habituel ;
- manifest.json : la liste des fichiers avec leur empreinte SHA-256.

Le plus simple : dans Stemma84, Réglages → Sauvegardes → « Importer une
archive », puis « Restaurer » sur sa ligne.

À la main, sur un serveur Stemma84 arrêté :
1. remplacer le fichier stemma84.db du dossier de données par celui-ci ;
2. remplacer le dossier media du dossier de données par celui-ci ;
3. redémarrer le serveur.

Documentation : docs/sauvegarde-et-securite.md du projet Stemma84.
`;

// ---------------------------------------------------------------------------
// TAR writing
// ---------------------------------------------------------------------------

function octal(value: number, length: number): string {
  return value.toString(8).padStart(length - 1, "0") + "\0";
}

/** One 512-byte TAR header (ustar). */
function tarHeader(name: string, size: number, type: "0" | "x", mtime: number): Buffer {
  const header = Buffer.alloc(512);
  header.write(name.slice(0, 100), 0, 100, "utf8");
  header.write(octal(0o644, 8), 100, "ascii");
  header.write(octal(0, 8), 108, "ascii");
  header.write(octal(0, 8), 116, "ascii");
  header.write(octal(Math.min(size, 0o77777777777), 12), 124, "ascii");
  header.write(octal(Math.floor(mtime / 1000), 12), 136, "ascii");
  header.write("        ", 148, "ascii"); // checksum placeholder
  header.write(type, 156, "ascii");
  header.write("ustar\0", 257, "ascii");
  header.write("00", 263, "ascii");
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(octal(sum, 7) + " ", 148, "ascii");
  return header;
}

/** A PAX record "<length> key=value\n", where the length counts itself. */
function paxRecord(key: string, value: string): string {
  const body = ` ${key}=${value}\n`;
  let length = Buffer.byteLength(body) + 1;
  while (String(length).length + Buffer.byteLength(body) !== length) length++;
  return `${length}${body}`;
}

function padding(size: number): Buffer {
  return Buffer.alloc((512 - (size % 512)) % 512);
}

/**
 * Headers for one file. Long or non-ASCII names and files over 8 GB get a PAX
 * extended header before the normal one, as modern TAR tools expect.
 */
export function entryHeaders(name: string, size: number, mtime = Date.now()): Buffer[] {
  const needsPax = Buffer.byteLength(name) > 100 || !/^[\x20-\x7e]*$/.test(name) || size > 0o77777777777;
  if (!needsPax) return [tarHeader(name, size, "0", mtime)];
  let records = paxRecord("path", name);
  if (size > 0o77777777777) records += paxRecord("size", String(size));
  const body = Buffer.from(records, "utf8");
  const shortName = name.replace(/[^\x20-\x7e]/g, "_").slice(-100);
  return [tarHeader(`PaxHeader/${shortName}`.slice(0, 100), body.length, "x", mtime), body, padding(body.length), tarHeader(shortName, size, "0", mtime)];
}

export interface ArchiveSources {
  manifest: BackupManifest;
  /** Path of the database copy of the backup. */
  databaseFile: string;
  /** Where the content of a media file is, asked when its turn comes; null if it is gone (the import reports it). */
  mediaFile: (entry: BackupMediaEntry) => string | null;
}

/** The archive as a stream of TAR bytes. */
export function tarStream(sources: ArchiveSources): Readable {
  async function* generate() {
    const text = (name: string, content: string) => {
      const data = Buffer.from(content, "utf8");
      return [...entryHeaders(`${ROOT}/${name}`, data.length), data, padding(data.length)];
    };
    yield* text("LISEZMOI.txt", README);
    yield* text("manifest.json", JSON.stringify(sources.manifest, null, 2));

    const files: { name: string; find: () => string | null }[] = [
      { name: "stemma84.db", find: () => sources.databaseFile },
      ...sources.manifest.media.map((e) => ({ name: `media/${e.path}`, find: () => sources.mediaFile(e) })),
    ];
    for (const { name, find } of files) {
      const file = find();
      if (!file) continue;
      const { size, mtimeMs } = statSync(file);
      yield* entryHeaders(`${ROOT}/${name}`, size, mtimeMs);
      for await (const chunk of createReadStream(file)) yield chunk as Buffer;
      yield padding(size);
    }
    yield Buffer.alloc(1024); // end of archive: two empty blocks
  }
  return Readable.from(generate());
}

// ---------------------------------------------------------------------------
// Encryption
// ---------------------------------------------------------------------------

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCallback(password.normalize("NFC"), salt, 32, { ...SCRYPT, maxmem: 256 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

/** Encrypts a stream with a password; the output follows the layout described above. */
export async function encryptStream(password: string): Promise<Transform> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await deriveKey(password, salt), iv);
  let started = false;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback: TransformCallback) {
      if (!started) {
        this.push(Buffer.concat([ENCRYPTION_MAGIC, salt, iv]));
        started = true;
      }
      callback(null, cipher.update(chunk));
    },
    flush(callback: TransformCallback) {
      if (!started) this.push(Buffer.concat([ENCRYPTION_MAGIC, salt, iv]));
      this.push(cipher.final());
      callback(null, cipher.getAuthTag());
    },
  });
}

/**
 * Decrypts an encrypted archive file into a TAR file. Fails, writing nothing
 * usable, when the password is wrong or the file was altered.
 */
export async function decryptFile(input: string, output: string, password: string): Promise<void> {
  const head = ENCRYPTION_MAGIC.length + 16 + 12;
  const handle = await open(input, "r");
  const { size } = await handle.stat();
  const prefix = Buffer.alloc(head);
  const tag = Buffer.alloc(16);
  await handle.read(prefix, 0, head, 0);
  await handle.read(tag, 0, 16, size - 16);
  await handle.close();
  if (!prefix.subarray(0, ENCRYPTION_MAGIC.length).equals(ENCRYPTION_MAGIC)) {
    throw new Error("Ce fichier n'est pas une sauvegarde chiffrée Stemma84");
  }
  const salt = prefix.subarray(ENCRYPTION_MAGIC.length, ENCRYPTION_MAGIC.length + 16);
  const iv = prefix.subarray(ENCRYPTION_MAGIC.length + 16);
  const decipher = createDecipheriv("aes-256-gcm", await deriveKey(password, salt), iv);
  decipher.setAuthTag(tag);
  const partial = `${output}.partial`;
  try {
    await pipeline(createReadStream(input, { start: head, end: size - 17 }), decipher, createWriteStream(partial));
  } catch {
    rmSync(partial, { force: true });
    throw new Error("Mot de passe incorrect, ou fichier abîmé");
  }
  renameSync(partial, output);
}

/** Suggested file name: "stemma84-sauvegarde-2026-12-17.tar" (".tar.chiffre" when encrypted). */
export function archiveFileName(manifest: BackupManifest, encrypted: boolean): string {
  return `stemma84-sauvegarde-${manifest.createdAt.slice(0, 10)}.tar${encrypted ? ".chiffre" : ""}`;
}


// ---------------------------------------------------------------------------
// TAR reading (to import an archive back)
// ---------------------------------------------------------------------------

export interface TarEntry {
  /** Path inside the archive, forward slashes. */
  name: string;
  /** Where the content starts in the file, in bytes. */
  offset: number;
  size: number;
}

/** Reads a number field: octal text, or binary (base-256) for very large files. */
function tarNumber(field: Buffer): number {
  if (field[0]! & 0x80) {
    let value = 0;
    for (let i = 1; i < field.length; i++) value = value * 256 + field[i]!;
    return value;
  }
  const text = field.toString("ascii").replace(/\0.*$/s, "").trim();
  return text ? parseInt(text, 8) : 0;
}

function tarText(field: Buffer): string {
  const end = field.indexOf(0);
  return field.subarray(0, end === -1 ? field.length : end).toString("utf8");
}

/**
 * Lists the files of a TAR file without reading their content: ustar names
 * (with prefix), PAX extended headers (long names, sizes over 8 GB) and GNU
 * long names. Folders, links and other special entries are skipped.
 * Throws when the file is not a TAR archive.
 */
export async function readTarIndex(file: string): Promise<TarEntry[]> {
  const handle = await open(file, "r");
  try {
    const { size: total } = await handle.stat();
    const entries: TarEntry[] = [];
    const header = Buffer.alloc(512);
    let position = 0;
    let longName: string | null = null;
    let paxPath: string | null = null;
    let paxSize: number | null = null;
    while (position + 512 <= total) {
      await handle.read(header, 0, 512, position);
      if (header.every((b) => b === 0)) break; // end of archive
      if (header.toString("ascii", 257, 262) !== "ustar") throw new Error("not_tar");
      // Checksum: sum of the header with the checksum field read as spaces.
      let sum = 0;
      for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : header[i]!;
      if (sum !== tarNumber(header.subarray(148, 156))) throw new Error("not_tar");
      const type = String.fromCharCode(header[156] || 48);
      let size = tarNumber(header.subarray(124, 136));
      const start = position + 512;
      if (type === "x" || type === "L") {
        const data = Buffer.alloc(size);
        await handle.read(data, 0, size, start);
        if (type === "L") longName = tarText(data);
        else {
          for (const line of data.toString("utf8").split("\n")) {
            const match = /^\d+ ([^=]+)=(.*)$/s.exec(line);
            if (match?.[1] === "path") paxPath = match[2]!;
            if (match?.[1] === "size") paxSize = Number(match[2]);
          }
        }
      } else {
        if (paxSize !== null) size = paxSize;
        const prefix = tarText(header.subarray(345, 500));
        const name = paxPath ?? longName ?? (prefix ? `${prefix}/${tarText(header.subarray(0, 100))}` : tarText(header.subarray(0, 100)));
        if (type === "0" || type === "7") entries.push({ name: name.replace(/\\/g, "/").replace(/^\.\//, ""), offset: start, size });
        longName = paxPath = null;
        paxSize = null;
      }
      position = start + size + ((512 - (size % 512)) % 512);
    }
    if (position + 512 > total && entries.length === 0) throw new Error("not_tar");
    return entries;
  } finally {
    await handle.close();
  }
}

/** Copies one file of the archive to `target`. */
export async function extractEntry(file: string, entry: TarEntry, target: string): Promise<void> {
  if (entry.size === 0) {
    await pipeline(Readable.from([]), createWriteStream(target));
    return;
  }
  await pipeline(createReadStream(file, { start: entry.offset, end: entry.offset + entry.size - 1 }), createWriteStream(target));
}

/** Does this file start like an encrypted Stemma84 archive? */
export async function isEncryptedArchive(file: string): Promise<boolean> {
  const handle = await open(file, "r");
  try {
    const head = Buffer.alloc(ENCRYPTION_MAGIC.length);
    await handle.read(head, 0, head.length, 0);
    return head.equals(ENCRYPTION_MAGIC);
  } finally {
    await handle.close();
  }
}
