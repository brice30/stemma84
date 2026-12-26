/**
 * Lecture d'une archive ZIP posée sur le disque (GEDZIP « .gdz », ou l'archive
 * que Stemma84 exporte) : la liste d'abord, puis un fichier à la fois, sans
 * jamais charger l'ensemble en mémoire. Rien n'est écrit sur le disque ici : les
 * chemins de l'archive ne servent qu'à retrouver un fichier par son nom.
 */
import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { crc32, inflateRawSync } from "node:zlib";

export class ZipError extends Error {}

export interface ZipItem {
  name: string;
  /** Taille du fichier une fois décompressé. */
  size: number;
  packed: number;
  method: number;
  crc: number;
  offset: number;
}

const MAX32 = 0xffffffff;
/** Au-delà, ce n'est pas un arbre : la liste seule remplirait la mémoire d'un petit NAS. */
const MAX_DIRECTORY = 64 * 1024 * 1024;

export class ZipFile {
  readonly items: ZipItem[] = [];
  readonly #fd: number;
  readonly #size: number;

  constructor(file: string) {
    this.#fd = openSync(file, "r");
    this.#size = fstatSync(this.#fd).size;
    try {
      this.#readDirectory();
    } catch (error) {
      this.close();
      if (error instanceof ZipError) throw error;
      throw new ZipError("zip_unreadable");
    }
  }

  close(): void {
    closeSync(this.#fd);
  }

  #bytes(at: number, length: number): Buffer {
    if (at < 0 || length < 0 || at + length > this.#size) throw new ZipError("zip_unreadable");
    const out = Buffer.alloc(length);
    let read = 0;
    while (read < length) {
      const n = readSync(this.#fd, out, read, length - read, at + read);
      if (n === 0) throw new ZipError("zip_unreadable");
      read += n;
    }
    return out;
  }

  #readDirectory(): void {
    // Fin du répertoire : les 22 derniers octets, ou plus haut si l'archive a un commentaire.
    const tailSize = Math.min(this.#size, 22 + 0xffff);
    const tail = this.#bytes(this.#size - tailSize, tailSize);
    let end = tail.length - 22;
    while (end >= 0 && tail.readUInt32LE(end) !== 0x06054b50) end--;
    if (end < 0) throw new ZipError("zip_unreadable");
    let count = tail.readUInt16LE(end + 10);
    let size = tail.readUInt32LE(end + 12);
    let start = tail.readUInt32LE(end + 16);
    if (count === 0xffff || size === MAX32 || start === MAX32) {
      const at = this.#size - tailSize + end - 20;
      const locator = at >= 0 ? this.#bytes(at, 20) : null;
      if (locator?.readUInt32LE(0) === 0x07064b50) {
        const far = this.#bytes(Number(locator.readBigUInt64LE(8)), 56);
        if (far.readUInt32LE(0) !== 0x06064b50) throw new ZipError("zip_unreadable");
        count = Number(far.readBigUInt64LE(32));
        size = Number(far.readBigUInt64LE(40));
        start = Number(far.readBigUInt64LE(48));
      }
    }
    if (size > MAX_DIRECTORY) throw new ZipError("zip_unreadable");
    const directory = this.#bytes(start, size);
    let at = 0;
    for (let i = 0; i < count; i++) {
      if (directory.readUInt32LE(at) !== 0x02014b50) throw new ZipError("zip_unreadable");
      const nameLength = directory.readUInt16LE(at + 28);
      const extraLength = directory.readUInt16LE(at + 30);
      const extra = directory.subarray(at + 46 + nameLength, at + 46 + nameLength + extraLength);
      const item: ZipItem = {
        name: directory.toString("utf8", at + 46, at + 46 + nameLength).replace(/\\/g, "/"),
        method: directory.readUInt16LE(at + 10),
        crc: directory.readUInt32LE(at + 16),
        packed: directory.readUInt32LE(at + 20),
        size: directory.readUInt32LE(at + 24),
        offset: directory.readUInt32LE(at + 42),
      };
      // ZIP64 : les valeurs trop grandes pour 4 octets sont dans le champ 1, dans cet ordre.
      for (let e = 0; e + 4 <= extra.length; e += 4 + extra.readUInt16LE(e + 2)) {
        if (extra.readUInt16LE(e) !== 1) continue;
        let p = e + 4;
        const next = () => Number(extra.readBigUInt64LE((p += 8) - 8));
        if (item.size === MAX32) item.size = next();
        if (item.packed === MAX32) item.packed = next();
        if (item.offset === MAX32) item.offset = next();
      }
      const encrypted = (directory.readUInt16LE(at + 8) & 1) === 1;
      if (!item.name.endsWith("/") && !encrypted) this.items.push(item);
      at += 46 + nameLength + extraLength + directory.readUInt16LE(at + 32);
    }
  }

  /** Contenu d'un fichier de l'archive ; refusé au-delà de `max` octets, même si l'archive annonce moins. */
  read(item: ZipItem, max: number): Buffer {
    if (item.size > max || item.packed > max + 1024) throw new ZipError("too_large");
    const local = this.#bytes(item.offset, 30);
    if (local.readUInt32LE(0) !== 0x04034b50) throw new ZipError("zip_unreadable");
    const packed = this.#bytes(item.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28), item.packed);
    let data: Buffer;
    if (item.method === 0) data = packed;
    else if (item.method === 8) {
      try {
        data = inflateRawSync(packed, { maxOutputLength: Math.max(1, item.size) });
      } catch {
        throw new ZipError("zip_unreadable");
      }
    } else throw new ZipError("zip_unreadable");
    if (data.length !== item.size || crc32(data) !== item.crc) throw new ZipError("zip_unreadable");
    return data;
  }
}

const clean = (path: string) => path.replace(/\\/g, "/").replace(/^file:\/+/i, "").replace(/^(\.?\/)+/, "").normalize("NFC");
const baseName = (path: string) => path.split("/").pop()!;

/** Le GEDCOM de l'archive : « gedcom.ged » à la racine (la norme), sinon le .ged le moins enfoui. */
export function gedcomItem(items: ZipItem[]): ZipItem | undefined {
  const depth = (i: ZipItem) => i.name.split("/").length;
  return items.find((i) => i.name === "gedcom.ged") ?? items.filter((i) => /\.ged$/i.test(i.name) && !i.name.startsWith("__MACOSX/")).sort((a, b) => depth(a) - depth(b))[0];
}

/**
 * Retrouve un fichier cité par le GEDCOM : à son chemin, à côté du GEDCOM, ou par
 * son seul nom quand il n'y en a qu'un (« C:\Photos\grand-pere.jpg »).
 */
export function fileFinder(items: ZipItem[], gedcom: ZipItem): (path: string) => ZipItem | undefined {
  const byPath = new Map<string, ZipItem>();
  const byName = new Map<string, ZipItem | null>();
  for (const i of items) {
    if (i === gedcom) continue;
    const path = clean(i.name).toLowerCase();
    byPath.set(path, i);
    byName.set(baseName(path), byName.has(baseName(path)) ? null : i);
  }
  const folder = clean(gedcom.name).toLowerCase().split("/").slice(0, -1).map((x) => `${x}/`).join("");
  return (path) => {
    if (/^https?:/i.test(path)) return undefined;
    const wanted = clean(path).toLowerCase();
    return byPath.get(folder + wanted) ?? byPath.get(wanted) ?? byName.get(baseName(wanted)) ?? undefined;
  };
}
