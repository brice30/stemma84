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
 * It is decrypted by Stemma84, or with `npm run decrypt-backup -w @stemma84/server`.
 * The tag at the end proves the file was not altered and the password is right.
 */
import { createCipheriv, createDecipheriv, randomBytes, scrypt as scryptCallback } from "node:crypto";
import { createReadStream, createWriteStream, renameSync, rmSync, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { Readable, Transform, type TransformCallback } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { BackupManifest } from "./service.ts";

export const ENCRYPTION_MAGIC = Buffer.from("STEMMA84-ENC-1\n", "ascii");
const SCRYPT = { N: 65536, r: 8, p: 1 } as const;

const ROOT = "stemma84-sauvegarde";

const README = `Sauvegarde Stemma84
===================

Ce dossier contient une sauvegarde complète :
- stemma84.db : la base de données (SQLite) ;
- media/ : les images et documents, sous leur nom habituel ;
- manifest.json : la liste des fichiers avec leur empreinte SHA-256.

Pour la restaurer sur un serveur Stemma84 arrêté :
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
  /** Where the content of a media file is, from its fingerprint. */
  blobPath: (sha256: string) => string;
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

    const files: { name: string; file: string }[] = [
      { name: "stemma84.db", file: sources.databaseFile },
      ...sources.manifest.media.map((e) => ({ name: `media/${e.path}`, file: sources.blobPath(e.sha256) })),
    ];
    for (const { name, file } of files) {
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

