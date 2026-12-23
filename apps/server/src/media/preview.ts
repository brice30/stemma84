/**
 * Aperçu d'une image d'acte pour l'IA (outil MCP view_image) : l'image entière
 * réduite, ou une partie agrandie (une ligne difficile, une signature), tournée
 * ou contrastée au besoin, renvoyée en JPEG.
 *
 * Pourquoi : une vue d'archives fait souvent 3 000 à 6 000 pixels et plusieurs
 * mégaoctets ; l'assistant ne lit qu'une image d'environ 1 500 pixels de côté.
 * Réduire l'image entière permet de la situer ; recadrer une partie puis la
 * réduire revient à zoomer, ce qu'il faut pour lire une écriture ancienne.
 *
 * Décodage et encodage en JavaScript pur (decode.ts), sans module natif. Le JPEG,
 * le PNG, le TIFF (première page) et le BMP sont transformés ; un WebP ou un GIF
 * assez léger est renvoyé tel quel ; le PDF ne l'est pas (preview_unsupported).
 * Un fichier illisible donne image_unreadable.
 */
import { decodePages, encodeJpeg, ImageReadError, type Pixels } from "./decode.ts";

/** Partie de l'image, en fractions de sa largeur et de sa hauteur (0 à 1), avant rotation. */
export interface Region {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PreviewOptions {
  /** Plus grand côté de l'image renvoyée, en pixels (400 à 2 000). */
  maxSide?: number;
  region?: Region | null;
  /** Rotation dans le sens des aiguilles d'une montre. */
  rotate?: 0 | 90 | 180 | 270;
  /** Niveaux de gris et contraste étiré : une encre pâle devient plus lisible. */
  enhance?: boolean;
}

export interface Preview {
  data: Buffer;
  mimeType: string;
  /** Taille de l'image d'origine, et de celle renvoyée. */
  original: { width: number; height: number };
  width: number;
  height: number;
}

export const DEFAULT_SIDE = 1568;
/** Au-delà, un fichier renvoyé tel quel serait trop lourd pour l'assistant. */
export const MAX_PASSTHROUGH_BYTES = 3.5 * 1024 * 1024;

export class PreviewError extends Error {}

function decode(data: Buffer, mimeType: string): Pixels | null {
  try {
    return decodePages(data, mimeType)?.[0] ?? null;
  } catch (e) {
    if (e instanceof ImageReadError) throw new PreviewError(e.message);
    throw e;
  }
}

/** Lit la partie demandée, en bornant chaque valeur (une région hors de l'image est ramenée dedans). */
export function parseRegion(value: unknown): Region | null {
  if (value === undefined || value === null || value === "") return null;
  const parts = (Array.isArray(value) ? value : String(value).split(",")).map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) throw new PreviewError("invalid_region");
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const [left, top] = [clamp(parts[0]!), clamp(parts[1]!)];
  const width = Math.min(1 - left, clamp(parts[2]!));
  const height = Math.min(1 - top, clamp(parts[3]!));
  if (width < 0.02 || height < 0.02) throw new PreviewError("invalid_region");
  return { left, top, width, height };
}

function crop(src: Pixels, region: Region): Pixels {
  const x0 = Math.floor(region.left * src.width);
  const y0 = Math.floor(region.top * src.height);
  const width = Math.max(1, Math.min(src.width - x0, Math.round(region.width * src.width)));
  const height = Math.max(1, Math.min(src.height - y0, Math.round(region.height * src.height)));
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = ((y0 + y) * src.width + x0) * 4;
    data.set(src.data.subarray(from, from + width * 4), y * width * 4);
  }
  return { width, height, data };
}

/**
 * Réduction par moyenne des pixels couverts (chaque pixel d'arrivée est la
 * moyenne d'un bloc de la source) : nette et sans crénelage pour du texte.
 * Une image plus petite que la taille demandée n'est pas agrandie.
 */
function shrink(src: Pixels, maxSide: number): Pixels {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  if (scale === 1) return src;
  const width = Math.max(1, Math.round(src.width * scale));
  const height = Math.max(1, Math.round(src.height * scale));
  const data = new Uint8Array(width * height * 4);
  const xStart = new Int32Array(width + 1);
  for (let x = 0; x <= width; x++) xStart[x] = Math.min(src.width, Math.round((x * src.width) / width));
  for (let y = 0; y < height; y++) {
    const sy0 = Math.round((y * src.height) / height);
    const sy1 = Math.max(sy0 + 1, Math.min(src.height, Math.round(((y + 1) * src.height) / height)));
    for (let x = 0; x < width; x++) {
      const sx0 = xStart[x]!;
      const sx1 = Math.max(sx0 + 1, xStart[x + 1]!);
      let r = 0, g = 0, b = 0, n = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        let i = (sy * src.width + sx0) * 4;
        for (let sx = sx0; sx < sx1; sx++, i += 4) {
          r += src.data[i]!;
          g += src.data[i + 1]!;
          b += src.data[i + 2]!;
          n++;
        }
      }
      const o = (y * width + x) * 4;
      data[o] = r / n;
      data[o + 1] = g / n;
      data[o + 2] = b / n;
      data[o + 3] = 255;
    }
  }
  return { width, height, data };
}

export function rotate(src: Pixels, angle: 0 | 90 | 180 | 270): Pixels {
  if (angle === 0) return src;
  const turned = angle !== 180;
  const width = turned ? src.height : src.width;
  const height = turned ? src.width : src.height;
  const data = new Uint8Array(src.data.length);
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++) {
      const [nx, ny] = angle === 90 ? [src.height - 1 - y, x] : angle === 180 ? [src.width - 1 - x, src.height - 1 - y] : [y, src.width - 1 - x];
      const from = (y * src.width + x) * 4;
      data.set(src.data.subarray(from, from + 4), (ny * width + nx) * 4);
    }
  return { width, height, data };
}

/** Niveaux de gris, puis étirement entre le 1 % le plus sombre et le 1 % le plus clair. */
export function enhance(src: Pixels): Pixels {
  const count = src.width * src.height;
  const grey = new Uint8Array(count);
  const histogram = new Uint32Array(256);
  for (let p = 0; p < count; p++) {
    const i = p * 4;
    const v = Math.round(0.299 * src.data[i]! + 0.587 * src.data[i + 1]! + 0.114 * src.data[i + 2]!);
    grey[p] = v;
    histogram[v]!++;
  }
  const bound = (fromDark: boolean) => {
    let seen = 0;
    for (let k = 0; k < 256; k++) {
      const v = fromDark ? k : 255 - k;
      seen += histogram[v]!;
      if (seen >= count * 0.01) return v;
    }
    return fromDark ? 0 : 255;
  };
  const low = bound(true);
  const high = Math.max(low + 1, bound(false));
  const data = new Uint8Array(count * 4);
  for (let p = 0; p < count; p++) {
    const v = Math.max(0, Math.min(255, Math.round(((grey[p]! - low) * 255) / (high - low))));
    data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = v;
    data[p * 4 + 3] = 255;
  }
  return { width: src.width, height: src.height, data };
}

/** L'aperçu demandé, en JPEG ; un format qu'on ne sait pas transformer est renvoyé tel quel s'il est assez léger. */
export function makePreview(data: Buffer, mimeType: string, options: PreviewOptions = {}): Preview {
  const pixels = decode(data, mimeType);
  if (!pixels) {
    const plain = !options.region && !options.rotate && !options.enhance;
    if (plain && (mimeType === "image/webp" || mimeType === "image/gif") && data.length <= MAX_PASSTHROUGH_BYTES)
      return { data, mimeType, original: { width: 0, height: 0 }, width: 0, height: 0 };
    throw new PreviewError("preview_unsupported");
  }
  const maxSide = Math.round(Math.min(2000, Math.max(400, options.maxSide ?? DEFAULT_SIDE)));
  let image = options.region ? crop(pixels, options.region) : pixels;
  image = shrink(image, maxSide);
  image = rotate(image, options.rotate ?? 0);
  if (options.enhance) image = enhance(image);
  return { data: encodeJpeg(image, 85), mimeType: "image/jpeg", original: { width: pixels.width, height: pixels.height }, width: image.width, height: image.height };
}
