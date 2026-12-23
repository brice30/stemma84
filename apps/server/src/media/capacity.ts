/**
 * Ce que la machine permet pour les images, mesuré au démarrage : la mémoire
 * réellement disponible (limite du conteneur Docker s'il y en a une, sinon la
 * mémoire de la machine) et le nombre de cœurs.
 *
 * Pourquoi : décoder un JPEG en JavaScript (jpeg-js) demande environ 20 octets par
 * à 35 octets par pixel (1,2 Go pour un scan de 61 millions de pixels). Sur un petit NAS, une
 * image trop grande pour la mémoire disponible ferait tomber le processus des
 * images ; mieux vaut le savoir avant et le dire (image_too_large_for_server).
 *
 * STEMMA_IMAGE_MEMORY_MB impose la mémoire réservée aux images (en Mo), à la place
 * du calcul automatique.
 */
import { readFileSync } from "node:fs";
import os from "node:os";
import UTIF from "utif";
import { loadSharp } from "./sharp-ops.ts";

/** Mémoire de pointe du décodage, par pixel, avec de la marge (mesuré : 20 sur un scan réel, jusqu'à 35 sur un scan fabriqué). */
export const BYTES_PER_PIXEL = 30;

export interface ImageCapacity {
  /** Mémoire vue par le serveur (Mo) : limite du conteneur ou mémoire de la machine. */
  memoryMb: number;
  /** D'où vient memoryMb. */
  memorySource: "container" | "machine" | "setting";
  /** Mémoire laissée au traitement d'une image (Mo). */
  imageMemoryMb: number;
  /** Plus grande image décodable (millions de pixels). */
  maxMegapixels: number;
  /** Tas JavaScript du processus des images (Mo). */
  workerHeapMb: number;
  cpus: number;
  /** Moteur des images : sharp (réduit dès le décodage) ou JavaScript pur. */
  engine: "sharp" | "js";
  /**
   * Images traitées en même temps. Avec sharp, chacune ne demande qu'une centaine
   * de Mo : autant que de cœurs moins un (un cœur reste au site, à la base et aux
   * autres applications de la machine), 4 au plus, dans la limite de la mémoire.
   * En JavaScript pur, une seule (près d'un Go chacune).
   */
  slots: number;
}

/** Limite de mémoire du conteneur (cgroup v2 puis v1), en octets, ou null. */
function containerLimit(): number | null {
  for (const file of ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"]) {
    try {
      const text = readFileSync(file, "utf8").trim();
      const n = Number(text);
      // « max » ou une valeur immense : pas de limite.
      if (Number.isFinite(n) && n > 0 && n < 2 ** 60) return n;
    } catch {
      // Pas de cgroup (Windows, macOS) ou pas de limite.
    }
  }
  return null;
}

/** Mémoire de pointe d'une image traitée avec sharp (mesuré : 130 Mo pour un scan de 28 Mpx), avec de la marge. */
const SHARP_JOB_MB = 200;

export function imageCapacity(env: NodeJS.ProcessEnv = process.env, engine: "sharp" | "js" = loadSharp() ? "sharp" : "js"): ImageCapacity {
  const machine = os.totalmem();
  const limit = containerLimit();
  const memory = limit !== null ? Math.min(limit, machine) : machine;
  const memoryMb = Math.round(memory / 1048576);
  const setting = Number(env.STEMMA_IMAGE_MEMORY_MB);
  // Le serveur lui-même garde environ 200 Mo ; sans limite de conteneur, la machine fait autre chose
  // à côté (Plex, Drive…) : on ne compte que la moitié de sa mémoire.
  const imageMemoryMb =
    setting > 0 ? Math.round(setting) : Math.max(256, Math.round(limit !== null ? memoryMb - 250 : Math.min(memoryMb / 2, memoryMb - 1024)));
  return {
    memoryMb,
    memorySource: setting > 0 ? "setting" : limit !== null ? "container" : "machine",
    imageMemoryMb,
    // sharp lit en flux : la taille de l'image ne compte presque pas. jpeg-js la décode en entier.
    maxMegapixels: engine === "sharp" ? 150 : Math.min(150, Math.floor((imageMemoryMb * 1048576) / BYTES_PER_PIXEL / 1e6)),
    // jpeg-js garde une partie de son travail dans le tas : environ 40 % de la pointe.
    workerHeapMb: Math.min(2048, Math.max(256, Math.round(imageMemoryMb * 0.5))),
    cpus: os.availableParallelism(),
    engine,
    slots: engine === "sharp" ? Math.max(1, Math.min(4, os.availableParallelism() - 1, Math.floor(imageMemoryMb / SHARP_JOB_MB))) : 1,
  };
}

/** Largeur et hauteur d'un JPEG lues dans son en-tête (marqueur SOF), sans le décoder ; null si introuvables. */
export function jpegSize(data: Buffer): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < data.length) {
    if (data[i] !== 0xff) return null;
    const marker = data[i + 1]!;
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2;
      continue;
    }
    const length = data.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
      return { height: data.readUInt16BE(i + 5), width: data.readUInt16BE(i + 7) };
    i += 2 + length;
  }
  return null;
}

/** Taille en pixels de la plus grande page, lue dans l'en-tête ; null si on ne sait pas la lire sans décoder. */
export function imageSize(data: Buffer, mimeType: string): { width: number; height: number } | null {
  try {
    if (mimeType === "image/jpeg") return jpegSize(data);
    if (mimeType === "image/png" && data.length > 24) return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
    if (mimeType === "image/bmp" && data.length > 26) return { width: Math.abs(data.readInt32LE(18)), height: Math.abs(data.readInt32LE(22)) };
    if (mimeType === "image/tiff") {
      let best: { width: number; height: number } | null = null;
      for (const ifd of UTIF.decode(data)) {
        const width = (ifd.t256 as number[] | undefined)?.[0] ?? 0;
        const height = (ifd.t257 as number[] | undefined)?.[0] ?? 0;
        if (!best || width * height > best.width * best.height) best = { width, height };
      }
      return best;
    }
  } catch {
    // Laissé au décodeur, qui dira image_unreadable.
  }
  return null;
}
