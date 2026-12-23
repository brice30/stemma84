/**
 * Aperçus et conversions avec sharp (libvips), dans le processus des images.
 *
 * Pourquoi sharp : il réduit un JPEG dès le décodage (« shrink-on-load ») et lit
 * l'image en flux, par bandes. Un scan de 28 millions de pixels se réduit en une
 * fraction de seconde avec quelques dizaines de Mo, là où jpeg-js (JavaScript pur)
 * prenait plusieurs secondes et près d'un Go.
 *
 * sharp est un module natif, livré tout compilé pour Docker (Linux Intel et ARM,
 * Alpine) et pour Windows. S'il ne se charge pas (machine imprévue), ou si
 * STEMMA_IMAGE_ENGINE=js, le travail se fait comme avant en JavaScript pur
 * (image-ops.ts). Le BMP, que sharp ne lit pas, passe toujours par là.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { readFileSync } from "node:fs";
import UTIF from "utif";
import type SharpType from "sharp";
import type { Metadata, OutputInfo } from "sharp";
import { enhance, rotate, DEFAULT_SIDE, type PreviewOptions } from "./preview.ts";
import { ImageReadError, type Pixels } from "./decode.ts";

type Sharp = typeof SharpType;
let loaded: Sharp | null | undefined;

/** sharp, réglé pour un petit serveur (un fil, pas de cache en mémoire) ; null s'il n'est pas utilisable ici. */
export function loadSharp(): Sharp | null {
  if (loaded !== undefined) return loaded;
  if (process.env.STEMMA_IMAGE_ENGINE === "js") return (loaded = null);
  try {
    const sharp = createRequire(import.meta.url)("sharp") as Sharp;
    sharp.cache(false);
    sharp.concurrency(1);
    loaded = sharp;
  } catch {
    loaded = null;
  }
  return loaded;
}

/** Formats lus par sharp ici (le BMP ne l'est pas). */
export const SHARP_TYPES = new Set(["image/jpeg", "image/png", "image/tiff", "image/webp"]);
const MAX_PIXELS = 150e6;

/** Erreur de sharp → code connu. */
function readError(e: unknown): Error {
  const text = String(e instanceof Error ? e.message : e);
  if (/pixel limit/i.test(text)) return new ImageReadError("image_too_large");
  return new ImageReadError("image_unreadable");
}

/** La partie demandée, réduite, en RVBA (petite : 2 000 pixels de côté au plus). */
export async function sharpRender(file: string, options: PreviewOptions): Promise<{ image: Pixels; original: { width: number; height: number } }> {
  const sharp = loadSharp()!;
  let meta: Metadata;
  try {
    meta = await sharp(file, { limitInputPixels: MAX_PIXELS }).metadata();
  } catch (e) {
    throw readError(e);
  }
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  if (!W || !H) throw new ImageReadError("image_unreadable");
  // Mêmes arrondis que la version JavaScript (image-ops.ts), pour les mêmes tailles renvoyées.
  const r = options.region;
  const x0 = r ? Math.floor(r.left * W) : 0;
  const y0 = r ? Math.floor(r.top * H) : 0;
  const cw = r ? Math.max(1, Math.min(W - x0, Math.round(r.width * W))) : W;
  const ch = r ? Math.max(1, Math.min(H - y0, Math.round(r.height * H))) : H;
  const maxSide = Math.round(Math.min(2000, Math.max(400, options.maxSide ?? DEFAULT_SIDE)));
  const scale = Math.min(1, maxSide / Math.max(cw, ch));
  const width = scale === 1 ? cw : Math.max(1, Math.round(cw * scale));
  const height = scale === 1 ? ch : Math.max(1, Math.round(ch * scale));
  let pipeline = sharp(file, { limitInputPixels: MAX_PIXELS, sequentialRead: true, page: 0 });
  if (r) pipeline = pipeline.extract({ left: x0, top: y0, width: cw, height: ch });
  if (scale < 1) pipeline = pipeline.resize(width, height, { fit: "fill" });
  let raw: { data: Buffer; info: OutputInfo };
  try {
    raw = await pipeline.toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  } catch (e) {
    throw readError(e);
  }
  const { data, info } = raw;
  const out = new Uint8Array(info.width * info.height * 4);
  for (let p = 0, n = info.width * info.height; p < n; p++) {
    out[p * 4] = data[p * info.channels]!;
    out[p * 4 + 1] = data[p * info.channels + 1]!;
    out[p * 4 + 2] = data[p * info.channels + 2]!;
    out[p * 4 + 3] = 255;
  }
  return { image: { width: info.width, height: info.height, data: out }, original: { width: W, height: H } };
}

/** Rotation et contraste (comme la version JavaScript), puis JPEG. */
export async function sharpFinish(image: Pixels, options: PreviewOptions, quality = 85): Promise<{ data: Buffer; width: number; height: number }> {
  let out = rotate(image, options.rotate ?? 0);
  if (options.enhance) out = enhance(out);
  const data = await loadSharp()!(Buffer.from(out.data.buffer, out.data.byteOffset, out.data.length), { raw: { width: out.width, height: out.height, channels: 4 } })
    .removeAlpha()
    .jpeg({ quality })
    .toBuffer();
  return { data, width: out.width, height: out.height };
}

/** Les pages d'un TIFF (sans les vignettes incluses) ou l'image PNG/JPEG, en JPEG de qualité 90, écrites dans outDir. */
export async function sharpConvert(file: string, mime: string, outDir: string): Promise<string[]> {
  const sharp = loadSharp()!;
  let pages = [0];
  if (mime === "image/tiff") {
    try {
      // Balise 254 = 1 : image réduite (vignette), à ignorer.
      pages = UTIF.decode(readFileSync(file))
        .map((ifd, i) => ({ i, kind: (ifd.t254 as number[] | undefined)?.[0] ?? 0 }))
        .filter((p) => (p.kind & 1) === 0)
        .map((p) => p.i);
    } catch {
      throw new ImageReadError("image_unreadable");
    }
    if (pages.length === 0) throw new ImageReadError("image_unreadable");
  }
  const out: string[] = [];
  for (const page of pages) {
    const target = path.join(outDir, `p${out.length + 1}.jpg`);
    try {
      await sharp(file, { limitInputPixels: MAX_PIXELS, sequentialRead: true, page }).toColourspace("srgb").removeAlpha().jpeg({ quality: 90 }).toFile(target);
    } catch (e) {
      throw readError(e);
    }
    out.push(target);
  }
  return out;
}
