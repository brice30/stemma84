/**
 * Archive ZIP écrite en flux, sans compression (les images le sont déjà) :
 * un fichier à la fois en mémoire, quelle que soit la taille de l'ensemble.
 * Au-delà de 4 Go ou de 65 535 fichiers, les champs ZIP64 sont ajoutés.
 */
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { crc32 } from "node:zlib";

export interface ZipEntry {
  /** Chemin dans l'archive, avec des « / ». */
  name: string;
  /** Le contenu, ou le fichier à lire. */
  data?: Buffer;
  file?: string;
}

const MAX32 = 0xffffffff;

function dosTime(d: Date): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export function zipStream(entries: Iterable<ZipEntry>, now = new Date()): Readable {
  const { time, date } = dosTime(now);
  async function* generate() {
    const central: Buffer[] = [];
    let offset = 0;
    for (const entry of entries) {
      const data = entry.data ?? (await readFile(entry.file!));
      const name = Buffer.from(entry.name, "utf8");
      const crc = crc32(data);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(20, 4);
      local.writeUInt16LE(0x0800, 6); // noms en UTF-8
      local.writeUInt16LE(0, 8); // sans compression
      local.writeUInt16LE(time, 10);
      local.writeUInt16LE(date, 12);
      local.writeUInt32LE(crc, 14);
      local.writeUInt32LE(data.length, 18);
      local.writeUInt32LE(data.length, 22);
      local.writeUInt16LE(name.length, 26);
      const far = offset >= MAX32;
      const extra = Buffer.alloc(far ? 12 : 0);
      if (far) {
        extra.writeUInt16LE(1, 0);
        extra.writeUInt16LE(8, 2);
        extra.writeBigUInt64LE(BigInt(offset), 4);
      }
      const head = Buffer.alloc(46);
      head.writeUInt32LE(0x02014b50, 0);
      head.writeUInt16LE(far ? 45 : 20, 4);
      head.writeUInt16LE(far ? 45 : 20, 6);
      local.copy(head, 8, 6, 28); // indicateurs, méthode, date, empreinte, tailles, longueur du nom
      head.writeUInt16LE(extra.length, 30);
      head.writeUInt32LE(far ? MAX32 : offset, 42);
      central.push(head, name, extra);
      yield local;
      yield name;
      yield data;
      offset += local.length + name.length + data.length;
    }
    const directory = Buffer.concat(central);
    const count = central.length / 3;
    yield directory;
    if (offset + directory.length >= MAX32 || count >= 0xffff) {
      const end64 = Buffer.alloc(76);
      end64.writeUInt32LE(0x06064b50, 0);
      end64.writeBigUInt64LE(44n, 4);
      end64.writeUInt16LE(45, 12);
      end64.writeUInt16LE(45, 14);
      end64.writeBigUInt64LE(BigInt(count), 24);
      end64.writeBigUInt64LE(BigInt(count), 32);
      end64.writeBigUInt64LE(BigInt(directory.length), 40);
      end64.writeBigUInt64LE(BigInt(offset), 48);
      end64.writeUInt32LE(0x07064b50, 56);
      end64.writeBigUInt64LE(BigInt(offset + directory.length), 64);
      end64.writeUInt32LE(1, 72);
      yield end64;
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(Math.min(count, 0xffff), 8);
    end.writeUInt16LE(Math.min(count, 0xffff), 10);
    end.writeUInt32LE(Math.min(directory.length, MAX32), 12);
    end.writeUInt32LE(Math.min(offset, MAX32), 16);
    yield end;
  }
  return Readable.from(generate());
}
