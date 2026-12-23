/**
 * Travail sur les images d'actes, fait dans un processus à part (image-worker.ts,
 * lancé et surveillé par image-jobs.ts) : aperçus pour l'IA (view_image) et
 * conversion TIFF/BMP → JPEG au classement.
 *
 * Économe en mémoire, parce que Stemma84 tourne souvent sur un NAS qui fait autre
 * chose à côté :
 *   - un scan n'est décodé qu'une fois : ses pixels sont gardés sur disque en RVB
 *     brut (cache « raw », environ 83 Mo pour 5 400 × 5 100 pixels), et le décodé
 *     est libéré aussitôt écrit ;
 *   - chaque aperçu relit ensuite du fichier brut, ligne par ligne, seulement la
 *     partie demandée, et la réduit au fil de la lecture : quelques Mo en mémoire,
 *     quelle que soit la taille du scan ;
 *   - un TIFF de plusieurs pages est converti page par page.
 * Avec sharp (sharp-ops.ts, le cas normal), le scan est réduit dès le décodage et
 * lu en flux : rien de tout cela n'est nécessaire, seul le cache des aperçus sert.
 * Sans sharp, en JavaScript pur (jpeg-js), il n'y a pas de réduction au décodage :
 * le premier aperçu d'un scan coûte un décodage complet, une seule fois.
 *
 * Les fichiers d'origine ne sont jamais modifiés : tout est écrit dans le dossier
 * de cache (puis renommé, pour qu'un fichier à moitié écrit ne serve jamais).
 */
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, writeFileSync, writeSync } from "node:fs";
import path from "node:path";
import { decodePages, decodeRgb, encodeJpeg, ImageReadError, tiffPageList, type Pixels } from "./decode.ts";
import { DEFAULT_SIDE, enhance, PreviewError, rotate, type PreviewOptions } from "./preview.ts";
import { imageSize } from "./capacity.ts";
import { loadSharp, SHARP_TYPES, sharpConvert, sharpFinish, sharpRender } from "./sharp-ops.ts";

/** En-tête du fichier brut : « S84R », largeur, hauteur, puis les pixels en RVB. */
const MAGIC = 0x52343853;
const HEADER = 16;

export type ImageJob =
  | { op: "preview"; file: string; mime: string; rawPath: string; outPath: string; options: PreviewOptions; maxMegapixels: number }
  | { op: "convert"; file: string; mime: string; outDir: string; maxMegapixels: number };

/** Refuse avant de décoder une image trop grande pour la mémoire de cette machine (voir capacity.ts). */
function checkSize(data: Buffer, mime: string, maxMegapixels: number) {
  const size = imageSize(data, mime);
  if (size && size.width * size.height > maxMegapixels * 1e6) throw new PreviewError("image_too_large_for_server");
}

export interface PreviewResult {
  width: number;
  height: number;
  original: { width: number; height: number };
}
export interface ConvertResult {
  pages: string[];
}

/** Écrit sous un nom provisoire, puis renomme : le fichier final est complet ou absent. */
function atomicWrite(target: string, write: (fd: number) => void) {
  mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.tmp`;
  const fd = openSync(tmp, "w");
  try {
    write(fd);
  } catch (e) {
    closeSync(fd);
    rmSync(tmp, { force: true });
    throw e;
  }
  closeSync(fd);
  renameSync(tmp, target);
}

/** Les pixels décodés, en RVB brut sur disque (par morceaux, sans copie complète). */
export function writeRaw(target: string, image: { width: number; height: number; data: Uint8Array; channels: 3 | 4 }) {
  atomicWrite(target, (fd) => {
    const header = Buffer.alloc(HEADER);
    header.writeUInt32LE(MAGIC, 0);
    header.writeUInt32LE(image.width, 4);
    header.writeUInt32LE(image.height, 8);
    header.writeUInt32LE(3, 12);
    writeSync(fd, header);
    const rowBytes = image.width * image.channels;
    const rowsPerChunk = Math.max(1, Math.floor((8 << 20) / rowBytes));
    const out = image.channels === 3 ? null : Buffer.alloc(rowsPerChunk * image.width * 3);
    for (let y = 0; y < image.height; y += rowsPerChunk) {
      const rows = Math.min(rowsPerChunk, image.height - y);
      const chunk = image.data.subarray(y * rowBytes, (y + rows) * rowBytes);
      if (!out) {
        writeSync(fd, chunk);
        continue;
      }
      const pixels = rows * image.width;
      for (let p = 0; p < pixels; p++) {
        out[p * 3] = chunk[p * 4]!;
        out[p * 3 + 1] = chunk[p * 4 + 1]!;
        out[p * 3 + 2] = chunk[p * 4 + 2]!;
      }
      writeSync(fd, out, 0, pixels * 3);
    }
  });
}

/**
 * La partie demandée du fichier brut, réduite à maxSide au plus, en RVBA. Lue
 * ligne par ligne : chaque pixel d'arrivée est la moyenne du bloc qu'il couvre
 * (comme shrink dans preview.ts), et seule une ligne de la source est en mémoire.
 */
export function renderRaw(rawPath: string, options: PreviewOptions): { image: Pixels; original: { width: number; height: number } } {
  const fd = openSync(rawPath, "r");
  try {
    const header = Buffer.alloc(HEADER);
    readSync(fd, header, 0, HEADER, 0);
    if (header.readUInt32LE(0) !== MAGIC) throw new Error("raw cache damaged");
    const W = header.readUInt32LE(4);
    const H = header.readUInt32LE(8);
    const r = options.region;
    const x0 = r ? Math.floor(r.left * W) : 0;
    const y0 = r ? Math.floor(r.top * H) : 0;
    const cw = r ? Math.max(1, Math.min(W - x0, Math.round(r.width * W))) : W;
    const ch = r ? Math.max(1, Math.min(H - y0, Math.round(r.height * H))) : H;
    const maxSide = Math.round(Math.min(2000, Math.max(400, options.maxSide ?? DEFAULT_SIDE)));
    const scale = Math.min(1, maxSide / Math.max(cw, ch));
    const width = scale === 1 ? cw : Math.max(1, Math.round(cw * scale));
    const height = scale === 1 ? ch : Math.max(1, Math.round(ch * scale));
    const xStart = new Int32Array(width + 1);
    for (let x = 0; x <= width; x++) xStart[x] = Math.min(cw, Math.round((x * cw) / width));
    const row = Buffer.alloc(cw * 3);
    const sums = new Float64Array(width * 3);
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      const sy0 = Math.round((y * ch) / height);
      const sy1 = Math.max(sy0 + 1, Math.min(ch, Math.round(((y + 1) * ch) / height)));
      sums.fill(0);
      for (let sy = sy0; sy < sy1; sy++) {
        readSync(fd, row, 0, cw * 3, HEADER + ((y0 + sy) * W + x0) * 3);
        for (let x = 0; x < width; x++) {
          const sx1 = Math.max(xStart[x]! + 1, xStart[x + 1]!);
          let rr = 0, g = 0, b = 0;
          for (let i = xStart[x]! * 3, end = sx1 * 3; i < end; i += 3) {
            rr += row[i]!;
            g += row[i + 1]!;
            b += row[i + 2]!;
          }
          sums[x * 3] = sums[x * 3]! + rr;
          sums[x * 3 + 1] = sums[x * 3 + 1]! + g;
          sums[x * 3 + 2] = sums[x * 3 + 2]! + b;
        }
      }
      for (let x = 0; x < width; x++) {
        const n = (sy1 - sy0) * (Math.max(xStart[x]! + 1, xStart[x + 1]!) - xStart[x]!);
        const o = (y * width + x) * 4;
        data[o] = sums[x * 3]! / n;
        data[o + 1] = sums[x * 3 + 1]! / n;
        data[o + 2] = sums[x * 3 + 2]! / n;
        data[o + 3] = 255;
      }
    }
    return { image: { width, height, data }, original: { width: W, height: H } };
  } finally {
    closeSync(fd);
  }
}

/** Avec sharp : réduit dès le décodage, en flux ; pas besoin du scan décodé sur disque. */
async function sharpPreviewJob(job: Extract<ImageJob, { op: "preview" }>): Promise<PreviewResult> {
  const { image, original } = await sharpRender(job.file, job.options);
  const out = await sharpFinish(image, job.options);
  atomicWrite(job.outPath, (fd) => writeSync(fd, out.data));
  writeFileSync(`${job.outPath}.json`, JSON.stringify({ width: out.width, height: out.height, original }));
  return { width: out.width, height: out.height, original };
}

function previewJob(job: Extract<ImageJob, { op: "preview" }>): PreviewResult {
  if (!existsSync(job.rawPath)) {
    const data = readFileSync(job.file);
    checkSize(data, job.mime, job.maxMegapixels);
    let decoded = decodeRgb(data, job.mime);
    if (!decoded) throw new PreviewError("preview_unsupported");
    writeRaw(job.rawPath, decoded);
    decoded = null;
  }
  const { image, original } = renderRaw(job.rawPath, job.options);
  let out = rotate(image, job.options.rotate ?? 0);
  if (job.options.enhance) out = enhance(out);
  const jpeg = encodeJpeg(out, 85);
  atomicWrite(job.outPath, (fd) => writeSync(fd, jpeg));
  writeFileSync(`${job.outPath}.json`, JSON.stringify({ width: out.width, height: out.height, original }));
  return { width: out.width, height: out.height, original };
}

function convertJob(job: Extract<ImageJob, { op: "convert" }>): ConvertResult {
  const data = readFileSync(job.file);
  checkSize(data, job.mime, job.maxMegapixels);
  const pages: string[] = [];
  const save = (page: Pixels) => {
    const target = path.join(job.outDir, `p${pages.length + 1}.jpg`);
    const jpeg = encodeJpeg(page);
    atomicWrite(target, (fd) => writeSync(fd, jpeg));
    pages.push(target);
  };
  if (job.mime === "image/tiff") for (const page of tiffPageList(data)) save(page);
  else {
    const decoded = decodePages(data, job.mime);
    if (!decoded) throw new ImageReadError("image_unreadable");
    decoded.forEach(save);
  }
  return { pages };
}

/** Fait un travail ; une erreur connue (PreviewError, ImageReadError) porte son code dans message. */
export async function runJob(job: ImageJob): Promise<PreviewResult | ConvertResult> {
  const withSharp = loadSharp() !== null && SHARP_TYPES.has(job.mime);
  if (job.op === "preview") return withSharp ? sharpPreviewJob(job) : previewJob(job);
  return withSharp ? { pages: await sharpConvert(job.file, job.mime, job.outDir) } : convertJob(job);
}

/** Moteur utilisé pour les images : sharp, ou JavaScript pur s'il n'est pas disponible. */
export const imageEngine = () => (loadSharp() ? "sharp" : "js");
