/**
 * File d'attente du travail sur les images (aperçus view_image, conversion TIFF/BMP).
 *
 * Pourquoi : décoder un scan de 25 à 30 millions de pixels en JavaScript prend
 * plusieurs secondes et plus de 300 Mo. Fait dans le serveur lui-même, il figeait
 * tout (web, MCP, autres outils) et la mémoire montait d'un appel à l'autre,
 * jusqu'à faire tomber le conteneur sur un petit NAS.
 *
 * Désormais :
 *   - une seule image est traitée à la fois, tous clients confondus ; les autres
 *     demandes attendent leur tour (MAX_WAIT au plus, file de MAX_QUEUE au plus),
 *     puis reçoivent « server_busy » (réessayer) au lieu d'une coupure ;
 *   - le travail se fait dans un processus à part (image-worker.ts), relancé
 *     après quelques images ou s'il grossit trop, et arrêté quand il n'a plus
 *     rien à faire : sa mémoire est rendue au système. S'il tombe ou dépasse
 *     JOB_TIMEOUT, seule la demande en cours échoue (image_failed, image_timeout) ;
 *   - un cache sur disque (<données>/cache/images) garde les scans décodés et les
 *     aperçus déjà faits : redemander la même partie est immédiat, et une autre
 *     partie du même scan ne le décode pas à nouveau. Clé : fichier, date de
 *     modification, taille, partie, rotation, contraste, taille demandée. Taille
 *     totale bornée (cacheMb, 1 Go par défaut) : les plus anciens sont effacés.
 * Les fichiers d'origine ne sont jamais modifiés.
 *
 * Sans le fichier du processus à part (cas imprévu), le travail se fait dans le
 * serveur, toujours un à la fois.
 */
import { fork, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONVERTED_TYPES } from "./decode.ts";
import { runJob, type ConvertResult, type ImageJob, type PreviewResult } from "./image-ops.ts";
import type { PreviewOptions } from "./preview.ts";
import { imageCapacity, type ImageCapacity } from "./capacity.ts";

/** Trop de demandes en attente, ou attente trop longue : réessayer dans un moment. */
export class ServerBusy extends Error {
  constructor() {
    super("server_busy");
  }
}
/** Le travail a échoué ; message : image_failed, image_timeout, ou le code d'une image illisible. */
export class ImageJobError extends Error {}

export interface ImageJobsOptions {
  cacheDir: string;
  /** Attente maximale d'une demande avant son tour (ms). */
  maxWait?: number;
  /** Demandes en attente au plus ; au-delà, server_busy tout de suite. */
  maxQueue?: number;
  /** Durée maximale d'un travail (ms) : au-delà, le processus est arrêté. */
  jobTimeout?: number;
  /** Processus arrêté après ce temps sans travail (ms). */
  idle?: number;
  /** Processus remplacé après ce nombre de travaux, ou au-delà de cette mémoire (Mo). */
  jobsPerWorker?: number;
  workerMaxRssMb?: number;
  /** Taille totale du cache sur disque (Mo). */
  cacheMb?: number;
  /** Faire le travail dans ce processus (sans processus à part). */
  inProcess?: boolean;
  /** Ce que la machine permet (mesuré au démarrage par défaut). */
  capacity?: ImageCapacity;
  /** Images traitées en même temps (par défaut : capacity.slots). */
  slots?: number;
}

export interface PreviewImage extends PreviewResult {
  data: Buffer;
  mimeType: string;
}
export interface StorablePage {
  data: Buffer;
  mime: string;
  ext: string;
  convertedFrom: string;
}

/** Le fichier du processus à part : à côté de ce module (sources), ou du serveur en un fichier (application Windows). */
function workerFile(): string | null {
  for (const name of ["./image-worker.mjs", "./image-worker.ts"]) {
    const file = fileURLToPath(new URL(name, import.meta.url));
    if (existsSync(file)) return file;
  }
  return null;
}

const sha = (text: string) => createHash("sha1").update(text).digest("hex");

/** Un processus des images, et le travail qu'il fait. */
interface Worker {
  child: ChildProcess;
  jobs: number;
  current: { id: number; resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout } | null;
  idleTimer: NodeJS.Timeout | null;
}

export class ImageJobs {
  readonly #o: Required<ImageJobsOptions>;
  /** Ce que la machine permet : mémoire réservée aux images, taille maximale, tas du processus. */
  readonly capacity: ImageCapacity;
  readonly #worker: string | null;
  /** Images traitées en même temps au plus (voir capacity.ts : cœurs et mémoire). */
  readonly slots: number;
  #active = 0;
  readonly #waiting: { resolve: () => void; timer: NodeJS.Timeout }[] = [];
  /** Processus qui attendent du travail, et tous ceux en service. */
  readonly #idleWorkers: Worker[] = [];
  readonly #workers = new Set<Worker>();
  #seq = 0;
  #closed = false;
  /** Pour les tests et les journaux. */
  readonly stats = { workersStarted: 0, jobs: 0, cacheHits: 0, busy: 0, failures: 0 };

  constructor(options: ImageJobsOptions) {
    const capacity = options.capacity ?? imageCapacity();
    this.capacity = capacity;
    this.#o = {
      capacity,
      // Sous le délai habituel d'un reverse proxy (60 s), travail compris : la réponse « occupé » arrive avant la coupure.
      maxWait: 30_000,
      maxQueue: 16,
      jobTimeout: 120_000,
      idle: 20_000,
      jobsPerWorker: 20,
      // Au-delà, le processus est remplacé après l'image en cours : sa mémoire revient au système.
      workerMaxRssMb: Math.max(200, Math.round(capacity.imageMemoryMb * 0.4)),
      cacheMb: 1024,
      inProcess: false,
      slots: capacity.slots,
      ...options,
    };
    this.#worker = this.#o.inProcess ? null : workerFile();
    // Sans processus à part, le travail bloquerait le serveur ; en JavaScript pur, chaque image prend
    // près d'un Go et le scan décodé est partagé sur disque : un à la fois dans ces deux cas.
    this.slots = this.#worker && capacity.engine === "sharp" ? (options.slots ?? capacity.slots) : 1;
  }

  /** L'aperçu demandé (JPEG), depuis le cache s'il existe, sinon à son tour. */
  async preview(file: string, mime: string, options: PreviewOptions): Promise<PreviewImage> {
    const st = statSync(file);
    const rawKey = sha(`${path.resolve(file)}|${st.mtimeMs}|${st.size}`);
    const r = options.region;
    const wanted = {
      region: r ? [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10000) / 10000) : null,
      rotate: options.rotate ?? 0,
      enhance: Boolean(options.enhance),
      maxSide: Math.round(Math.min(2000, Math.max(400, options.maxSide ?? 1568))),
    };
    const outPath = path.join(this.#o.cacheDir, "out", `${sha(`${rawKey}|${JSON.stringify(wanted)}`)}.jpg`);
    const rawPath = path.join(this.#o.cacheDir, "raw", `${rawKey}.rgb`);
    const cached = this.#cached(outPath);
    if (cached) return cached;
    await this.#acquire();
    try {
      // Faite entre-temps par une demande identique ?
      const again = this.#cached(outPath);
      if (again) return again;
      await this.#run({ op: "preview", file, mime, rawPath, outPath, options, maxMegapixels: this.capacity.maxMegapixels });
      if (existsSync(rawPath)) utimesSync(rawPath, new Date(), new Date());
      const done = this.#cached(outPath, false);
      if (!done) throw new ImageJobError("image_failed");
      this.#purge();
      return done;
    } finally {
      this.#release();
    }
  }

  /** Un TIFF ou un BMP converti en JPEG, une image par page ; vide : le format est bon tel quel. */
  async storable(data: Buffer, mime: string): Promise<StorablePage[]> {
    if (!CONVERTED_TYPES.has(mime)) return [];
    await this.#acquire();
    const dir = path.join(this.#o.cacheDir, "tmp", randomUUID());
    try {
      mkdirSync(dir, { recursive: true });
      const input = path.join(dir, "input");
      writeFileSync(input, data);
      const { pages } = (await this.#run({ op: "convert", file: input, mime, outDir: dir, maxMegapixels: this.capacity.maxMegapixels })) as ConvertResult;
      return pages.map((page) => ({ data: readFileSync(page), mime: "image/jpeg", ext: "jpg", convertedFrom: mime }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
      this.#release();
    }
  }

  close() {
    this.#closed = true;
    for (const w of this.#waiting.splice(0)) clearTimeout(w.timer);
    for (const worker of [...this.#workers]) this.#stop(worker);
  }

  #cached(outPath: string, count = true): PreviewImage | null {
    try {
      const meta = JSON.parse(readFileSync(`${outPath}.json`, "utf8")) as PreviewResult;
      const data = readFileSync(outPath);
      const now = new Date();
      utimesSync(outPath, now, now);
      if (count) this.stats.cacheHits++;
      return { ...meta, data, mimeType: "image/jpeg" };
    } catch {
      return null;
    }
  }

  #acquire(): Promise<void> {
    if (this.#closed) return Promise.reject(new ServerBusy());
    if (this.#active < this.slots) {
      this.#active++;
      return Promise.resolve();
    }
    if (this.#waiting.length >= this.#o.maxQueue) {
      this.stats.busy++;
      return Promise.reject(new ServerBusy());
    }
    return new Promise((resolve, reject) => {
      const entry = {
        resolve,
        timer: setTimeout(() => {
          const at = this.#waiting.indexOf(entry);
          if (at >= 0) this.#waiting.splice(at, 1);
          this.stats.busy++;
          reject(new ServerBusy());
        }, this.#o.maxWait),
      };
      this.#waiting.push(entry);
    });
  }

  /** Place libérée : elle passe à la demande suivante, s'il y en a une. */
  #release() {
    const next = this.#waiting.shift();
    if (next) {
      clearTimeout(next.timer);
      next.resolve();
    } else this.#active--;
  }

  async #run(job: ImageJob): Promise<unknown> {
    this.stats.jobs++;
    if (!this.#worker) {
      try {
        return await runJob(job);
      } catch (e) {
        this.stats.failures++;
        throw new ImageJobError(e instanceof Error && /^[a-z_]+$/.test(e.message) ? e.message : "image_failed");
      }
    }
    const worker = this.#idleWorkers.pop() ?? this.#spawn();
    if (worker.idleTimer) clearTimeout(worker.idleTimer);
    worker.idleTimer = null;
    return new Promise((resolve, reject) => {
      const id = ++this.#seq;
      const timer = setTimeout(() => {
        this.#fail(worker, "image_timeout");
        this.#stop(worker);
      }, this.#o.jobTimeout);
      worker.current = { id, resolve, reject, timer };
      worker.child.send({ id, job });
    });
  }

  #spawn(): Worker {
    const child = fork(this.#worker!, [], {
      // Tas JavaScript borné d'après la mémoire de la machine ; gc() appelé après chaque image.
      execArgv: ["--expose-gc", `--max-old-space-size=${this.capacity.workerHeapMb}`],
      // Dans l'application Windows, le serveur tourne dans Electron : son exécutable doit agir comme Node.
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    const worker: Worker = { child, jobs: 0, current: null, idleTimer: null };
    this.stats.workersStarted++;
    this.#workers.add(worker);
    child.on("message", (m: { id: number; ok: boolean; result?: unknown; error?: string; detail?: string; rss: number }) => {
      const current = worker.current;
      if (!current || current.id !== m.id) return;
      clearTimeout(current.timer);
      worker.current = null;
      worker.jobs++;
      if (m.ok) current.resolve(m.result);
      else {
        this.stats.failures++;
        if (m.detail && process.env.NODE_ENV !== "test") console.error(`Image : ${m.detail}`);
        current.reject(new ImageJobError(m.error ?? "image_failed"));
      }
      if (worker.jobs >= this.#o.jobsPerWorker || m.rss > this.#o.workerMaxRssMb * 1048576) this.#stop(worker);
      else {
        worker.idleTimer = setTimeout(() => this.#stop(worker), this.#o.idle);
        this.#idleWorkers.push(worker);
      }
    });
    // Un processus arrêté exprès a déjà quitté la liste : sa sortie ne fait rien échouer.
    const gone = () => {
      if (!this.#workers.has(worker)) return;
      this.#forget(worker);
      this.#fail(worker, "image_failed");
    };
    child.on("exit", gone);
    child.on("error", gone);
    return worker;
  }

  #fail(worker: Worker, code: string) {
    const current = worker.current;
    if (!current) return;
    clearTimeout(current.timer);
    worker.current = null;
    this.stats.failures++;
    if (process.env.NODE_ENV !== "test") console.error(`Image : le traitement a échoué (${code}).`);
    current.reject(new ImageJobError(code));
  }

  #forget(worker: Worker) {
    this.#workers.delete(worker);
    const at = this.#idleWorkers.indexOf(worker);
    if (at >= 0) this.#idleWorkers.splice(at, 1);
    if (worker.idleTimer) clearTimeout(worker.idleTimer);
    worker.idleTimer = null;
  }

  #stop(worker: Worker) {
    this.#forget(worker);
    if (worker.child.exitCode === null) worker.child.kill();
  }

  /** Cache au-delà de sa taille : les fichiers les moins récemment servis sont effacés, jusqu'aux trois quarts. */
  #purge() {
    const files: { file: string; size: number; time: number }[] = [];
    for (const dir of ["raw", "out"]) {
      const folder = path.join(this.#o.cacheDir, dir);
      if (!existsSync(folder)) continue;
      for (const name of readdirSync(folder)) {
        if (name.endsWith(".json") || name.endsWith(".tmp")) continue;
        const file = path.join(folder, name);
        try {
          const st = statSync(file);
          files.push({ file, size: st.size, time: st.mtimeMs });
        } catch {
          // Effacé entre-temps.
        }
      }
    }
    let total = files.reduce((n, f) => n + f.size, 0);
    const cap = this.#o.cacheMb * 1048576;
    if (total <= cap) return;
    for (const f of files.sort((a, b) => a.time - b.time)) {
      if (total <= cap * 0.75) break;
      try {
        rmSync(f.file, { force: true });
        rmSync(`${f.file}.json`, { force: true });
      } catch {
        // En cours de lecture par une autre image (Windows) : effacé une autre fois.
        continue;
      }
      total -= f.size;
    }
  }
}
