/**
 * Vignettes des images de l'arbre : une petite copie JPEG de chaque image, pour
 * que la médiathèque et les fiches s'affichent vite. L'original n'est jamais
 * modifié : il s'ouvre toujours en pleine qualité.
 *
 * Rangées dans <données>/cache/vignettes, sous l'empreinte du fichier : une
 * image renommée ou déplacée garde la sienne, et deux copies n'en font qu'une.
 * Une vignette manquante est faite quand on la demande. Celles des images déjà
 * dans l'arbre se préparent aussi peu à peu, une à la fois avec une pause entre
 * chaque, et seulement quand personne n'en attend : le NAS reste disponible.
 */
import type { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { insideFolder } from "../backup/service.ts";
import { ServerBusy, type ImageJobs } from "./image-jobs.ts";

export const THUMB_SIDE = 400;
/** Formats dont on sait faire une vignette ; les autres (PDF) ont une icône. */
const REDUCIBLE = new Set(["image/jpeg", "image/png", "image/tiff", "image/bmp", "image/webp"]);
/** Avant de commencer les vignettes manquantes, puis entre deux (ms). */
const FILL_START = 60_000;
const FILL_PAUSE = 2_000;

export interface ThumbSource {
  sha256: string;
  path: string;
  mimeType: string;
}

export class Thumbnails {
  readonly #dir: string;
  readonly #mediaDir: string;
  readonly #images: ImageJobs;
  readonly #waiting: (() => void)[] = [];
  readonly #making = new Map<string, Promise<Buffer | null>>();
  /** Images dont la vignette ne se fait pas (fichier abîmé…) : pas réessayées avant le prochain démarrage. */
  readonly #failed = new Set<string>();
  #active = 0;
  #timer: NodeJS.Timeout | null = null;
  #closed = false;

  constructor(options: { cacheDir: string; mediaDir: string; images: ImageJobs }) {
    this.#dir = options.cacheDir;
    this.#mediaDir = options.mediaDir;
    this.#images = options.images;
  }

  #file(sha256: string): string | null {
    return /^[0-9a-f]{64}$/.test(sha256) ? path.join(this.#dir, sha256.slice(0, 2), `${sha256}.jpg`) : null;
  }

  /** La vignette (JPEG), faite au besoin ; null si cette image ne peut pas en avoir. */
  async get(media: ThumbSource): Promise<Buffer | null> {
    const target = this.#file(media.sha256);
    if (!target || !REDUCIBLE.has(media.mimeType) || this.#failed.has(media.sha256)) return null;
    if (existsSync(target)) return readFileSync(target);
    let job = this.#making.get(media.sha256);
    if (!job) {
      job = this.#make(media, target).finally(() => this.#making.delete(media.sha256));
      this.#making.set(media.sha256, job);
    }
    return job;
  }

  async #make(media: ThumbSource, target: string): Promise<Buffer | null> {
    // Pas plus de demandes à la fois que la file des images n'en traite : elle ne refuse alors personne.
    if (this.#active >= this.#images.slots) await new Promise<void>((resolve) => this.#waiting.push(resolve));
    else this.#active++;
    try {
      if (this.#closed) return null;
      const file = insideFolder(this.#mediaDir, media.path);
      if (!existsSync(file)) return null;
      const { data } = await this.#images.preview(file, media.mimeType, { maxSide: THUMB_SIDE });
      mkdirSync(path.dirname(target), { recursive: true });
      const partial = `${target}.${process.pid}.tmp`;
      writeFileSync(partial, data);
      renameSync(partial, target);
      return data;
    } catch (e) {
      // Occupé : une autre fois. Illisible : l'image elle-même sera montrée.
      if (!(e instanceof ServerBusy)) this.#failed.add(media.sha256);
      return null;
    } finally {
      const next = this.#waiting.shift();
      if (next) next();
      else this.#active--;
    }
  }

  /** Prépare peu à peu les vignettes manquantes ; `db` est relu à chaque image, les ajouts récents compris. */
  fillInBackground(db: () => DatabaseSync, start = FILL_START, pause = FILL_PAUSE): void {
    const step = async () => {
      if (this.#closed) return;
      let wait = pause;
      try {
        if (this.#making.size === 0) {
          const next = this.#missing(db());
          if (next) await this.get(next);
          // Tout est prêt : on regarde de nouveau dans une heure.
          else wait = 3_600_000;
        }
      } catch {
        wait = start;
      }
      schedule(wait);
    };
    const schedule = (delay: number) => {
      if (this.#closed) return;
      this.#timer = setTimeout(() => void step(), delay);
      this.#timer.unref();
    };
    schedule(start);
  }

  #ready = new Set<string>();
  #missing(db: DatabaseSync): ThumbSource | null {
    const rows = db.prepare("SELECT sha256, path, mime_type FROM media WHERE deleted_at IS NULL ORDER BY created_at DESC").all() as Record<string, string>[];
    for (const r of rows) {
      const sha256 = r.sha256!;
      if (this.#ready.has(sha256) || this.#failed.has(sha256) || !REDUCIBLE.has(r.mime_type!)) continue;
      const target = this.#file(sha256);
      if (!target) continue;
      if (existsSync(target)) {
        this.#ready.add(sha256);
        continue;
      }
      try {
        if (!existsSync(insideFolder(this.#mediaDir, r.path!))) continue;
      } catch {
        continue;
      }
      return { sha256, path: r.path!, mimeType: r.mime_type! };
    }
    return null;
  }

  close(): void {
    this.#closed = true;
    if (this.#timer) clearTimeout(this.#timer);
    for (const go of this.#waiting.splice(0)) go();
  }
}
