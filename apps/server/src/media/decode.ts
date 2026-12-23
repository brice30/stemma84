/**
 * Lecture et conversion des images d'actes en JavaScript pur. Le travail courant
 * (aperçus, conversion au classement) passe d'abord par sharp (sharp-ops.ts), plus
 * rapide et bien plus économe ; ce code sert quand sharp n'est pas disponible, pour
 * le BMP que sharp ne lit pas, et pour la conversion des anciens TIFF au démarrage.
 *
 * Formats « bons », gardés tels quels au classement : JPEG, PNG, WebP (et le PDF,
 * qui n'est pas une image). Les autres images sont converties en JPEG au moment
 * où elles sont rangées (storeSourceImage) :
 *   - TIFF (utif) : toutes les compressions courantes aux archives (aucune, LZW,
 *     PackBits, Deflate, CCITT Groupe 3 et 4, JPEG) ; un TIFF de plusieurs pages
 *     donne une image par page ; les vignettes incluses dans le fichier sont ignorées ;
 *   - BMP (bmp-js).
 * Le JPEG produit garde la pleine résolution, en qualité 90 : la différence ne se
 * voit pas, et le fichier est 5 à 10 fois plus léger. L'original n'est pas gardé :
 * la copie de qualité reste aux archives, à l'adresse du permalien.
 */
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import UTIF from "utif";
import bmp from "bmp-js";

/** Pixels d'une image : RGBA, 4 octets par pixel. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

export class ImageReadError extends Error {}

/** Formats que Stemma84 convertit en JPEG au classement. */
export const CONVERTED_TYPES = new Set(["image/tiff", "image/bmp"]);
/** Qualité du JPEG produit par la conversion. */
const CONVERSION_QUALITY = 90;
/** Au-delà (en millions de pixels), l'image n'est pas convertie : trop de mémoire. */
const MAX_MEGAPIXELS = 150;

/** Les pages d'un TIFF, une à une : une seule est en mémoire à la fois si l'appelant ne les garde pas. */
export function* tiffPageList(data: Buffer): Generator<Pixels> {
  let ifds: UTIF.IFD[];
  try {
    ifds = UTIF.decode(data);
  } catch {
    throw new ImageReadError("image_unreadable");
  }
  // Type de sous-fichier (balise 254) : 1 = image réduite (vignette), à ignorer.
  const pages = ifds.filter((ifd) => {
    const kind = ifd.t254 as number[] | undefined;
    return !(kind && (kind[0]! & 1) === 1);
  });
  let count = 0;
  for (const ifd of pages) {
    try {
      UTIF.decodeImage(data, ifd);
    } catch {
      throw new ImageReadError("image_unreadable");
    }
    if (!ifd.width || !ifd.height) continue;
    if (ifd.width * ifd.height > MAX_MEGAPIXELS * 1e6) throw new ImageReadError("image_too_large");
    const page = { width: ifd.width, height: ifd.height, data: UTIF.toRGBA8(ifd) };
    // Les données décodées de la page restent sinon attachées au TIFF lu.
    delete (ifd as { data?: unknown }).data;
    count++;
    yield page;
  }
  if (count === 0) throw new ImageReadError("image_unreadable");
}

function tiffPages(data: Buffer): Pixels[] {
  return [...tiffPageList(data)];
}

/**
 * La première page en RVB (3 octets par pixel) : un quart de mémoire de moins que
 * le RVBA pour les gros scans. null : format que l'on ne sait pas lire.
 */
export function decodeRgb(data: Buffer, mimeType: string): { width: number; height: number; data: Uint8Array; channels: 3 | 4 } | null {
  if (mimeType === "image/jpeg") {
    try {
      const image = jpeg.decode(data, { useTArray: true, maxResolutionInMP: MAX_MEGAPIXELS, maxMemoryUsageInMB: 1024, formatAsRGBA: false });
      return { width: image.width, height: image.height, data: image.data, channels: 3 };
    } catch {
      throw new ImageReadError("image_unreadable");
    }
  }
  if (mimeType === "image/tiff") {
    const first = tiffPageList(data).next();
    return first.done ? null : { ...first.value, channels: 4 };
  }
  const page = decodePages(data, mimeType)?.[0];
  return page ? { ...page, channels: 4 } : null;
}

function bmpPixels(data: Buffer): Pixels {
  let image: { width: number; height: number; data: Buffer };
  try {
    image = bmp.decode(data);
  } catch {
    throw new ImageReadError("image_unreadable");
  }
  if (image.width * image.height > MAX_MEGAPIXELS * 1e6) throw new ImageReadError("image_too_large");
  // bmp-js rend les octets dans l'ordre A, B, V, R : on les remet en R, V, B, A.
  const out = new Uint8Array(image.width * image.height * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = image.data[i + 3]!;
    out[i + 1] = image.data[i + 2]!;
    out[i + 2] = image.data[i + 1]!;
    out[i + 3] = 255;
  }
  return { width: image.width, height: Math.abs(image.height), data: out };
}

/** Les pages de l'image (une seule, sauf un TIFF de plusieurs pages) ; null : format que l'on ne sait pas lire. */
export function decodePages(data: Buffer, mimeType: string): Pixels[] | null {
  try {
    if (mimeType === "image/jpeg") {
      const image = jpeg.decode(data, { useTArray: true, maxResolutionInMP: MAX_MEGAPIXELS, maxMemoryUsageInMB: 1024, formatAsRGBA: true });
      return [{ width: image.width, height: image.height, data: image.data }];
    }
    if (mimeType === "image/png") {
      const image = PNG.sync.read(data);
      return [{ width: image.width, height: image.height, data: new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.length) }];
    }
  } catch {
    throw new ImageReadError("image_unreadable");
  }
  if (mimeType === "image/tiff") return tiffPages(data);
  if (mimeType === "image/bmp") return [bmpPixels(data)];
  return null;
}

export function encodeJpeg(image: Pixels, quality = CONVERSION_QUALITY): Buffer {
  return Buffer.from(jpeg.encode({ width: image.width, height: image.height, data: image.data }, quality).data);
}

/** Les pages en JPEG d'une image à convertir (TIFF, BMP) ; vide : le format est bon, le fichier est rangé tel quel. */
export function toStorable(data: Buffer, mimeType: string): { data: Buffer; mime: string; ext: string; convertedFrom?: string }[] {
  if (!CONVERTED_TYPES.has(mimeType)) return [];
  const pages = decodePages(data, mimeType);
  if (!pages) throw new ImageReadError("image_unreadable");
  return pages.map((page) => ({ data: encodeJpeg(page), mime: "image/jpeg", ext: "jpg", convertedFrom: mimeType }));
}
