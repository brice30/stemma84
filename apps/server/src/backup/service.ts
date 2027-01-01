/**
 * Backups of the database and the media files.
 *
 * Layout of the backup folder (STEMMA_BACKUP_DIR):
 *
 *   snapshots/<id>/stemma84.db      copy of the database at that moment
 *   snapshots/<id>/manifest.json    what the backup contains, with SHA-256 of every file
 *   media/<ab>/<sha256>             media files, stored once by content
 *   status.json                     last success, last failure (for the alert banner)
 *
 * Media files are stored by their content fingerprint (SHA-256): a photo kept
 * in 30 backups takes the space of one, and a nightly backup only copies the
 * files added since the previous one.
 *
 * The database copy uses SQLite's VACUUM INTO, which produces a consistent
 * copy while the application keeps working.
 *
 * Deux modes, au choix du propriétaire (status.json) :
 *   « full »   chaque image a sa copie dans media/ ;
 *   « light »  l'original du dossier des médias sert de copie. media/ ne garde que ce qui n'y
 *              est plus : une image effacée ou remplacée y est mise de côté (voir setAside).
 * Une image d'une sauvegarde se cherche donc dans media/, puis parmi les originaux.
 *
 * Operations run one at a time (a queue), so a nightly backup never overlaps
 * a manual one or a restore.
 *
 * Une archive téléchargée (voir archive.ts) peut être réimportée : elle devient
 * une sauvegarde de la liste, de type « imported », vérifiée empreinte par
 * empreinte, que l'on restaure ensuite comme les autres.
 */
import { createHash, randomBytes } from "node:crypto";
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { ServerConfig, BackupRetention } from "../config.ts";
import type { Store } from "../db/store.ts";
import { findOwner, keepCredentials, readAccess, writeAccess } from "../auth/accounts.ts";
import { audit } from "../auth/audit.ts";
import { knownMigrations } from "../db/database.ts";
import { extractEntry, readTarIndex } from "./archive.ts";
import { onErase } from "./set-aside.ts";

export type BackupKind = "daily" | "manual" | "before-operation" | "before-restore" | "imported";

/** Archive refusée à l'import ; `code` est traduit par l'application. */
export class ArchiveError extends Error {
  readonly code: "not_backup_archive" | "archive_damaged" | "archive_too_recent";
  constructor(code: ArchiveError["code"], message: string = code) {
    super(message);
    this.code = code;
  }
}

export interface BackupMediaEntry {
  /** Path inside the media folder, forward slashes. */
  path: string;
  sha256: string;
  size: number;
}

export interface BackupManifest {
  format: 1;
  id: string;
  createdAt: string;
  kind: BackupKind;
  /** Why it was made ("sauvegarde quotidienne", "avant import GEDCOM"...). */
  reason: string;
  database: { file: "stemma84.db"; sha256: string; size: number; migrations: string[] };
  counts: { persons: number; families: number; sources: number; media: number };
  media: BackupMediaEntry[];
  /** Problems that did not stop the backup (a media file missing on disk...). */
  warnings: string[];
  /** Verrouillée par le propriétaire : ni le ménage automatique ni « Supprimer » ne l'effacent. */
  locked?: boolean;
}

export interface BackupStatus {
  /** When the backup system first ran on this server (for the "no backup for 48 h" alert). */
  installedAt: string;
  lastSuccessAt: string | null;
  lastFailure: { at: string; message: string } | null;
  /** « full » par défaut (absent). */
  mode?: BackupMode;
  /** Rappel de télécharger une sauvegarde complète, « monthly » par défaut (absent). */
  reminder?: BackupReminder;
  /** Dernière sauvegarde complète entièrement envoyée au navigateur. */
  lastDownloadAt?: string | null;
  /** « Plus tard » ou « Passer cette fois » : pas de rappel avant cette date. */
  remindAfter?: string | null;
}

export type BackupMode = "full" | "light";
export type BackupReminder = "monthly" | "quarterly" | "never";
const REMINDER_DAYS = { monthly: 30, quarterly: 91 };
const REMIND_LATER_DAYS = 7;
const DAY_MS = 24 * 3600_000;
/** Raison donnée à la sauvegarde faite pour un téléchargement. */
export const DOWNLOAD_REASON = "archive téléchargée";

export interface VerifyReport {
  ok: boolean;
  problems: string[];
}

/** Dossiers et fichiers de la réserve des médias (le reste n'est pas à nous). */
const BLOB_PREFIX = /^[0-9a-f]{2}$/;
const BLOB_NAME = /^[0-9a-f]{64}(\.tmp)?$/;

/** Une sauvegarde n'a pas pu être supprimée (droits sur le dossier, fichier verrouillé…). */
export class BackupDeleteError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Suppression refusée : la sauvegarde est verrouillée. */
export class BackupLockedError extends Error {}

/** Number of "before an operation" backups kept, newest first. */
const KEEP_OPERATION_BACKUPS = 10;
/** Sauvegardes faites avant une restauration : les trois dernières suffisent pour revenir en arrière. */
const KEEP_RESTORE_BACKUPS = 3;
/** Une modification qui s'annule dans l'Historique (fusion…) se contente d'une sauvegarde de moins d'une heure. */
const RECENT_BACKUP_MS = 3600_000;
/** Hours without a successful backup before the alert is shown. */
export const STALE_AFTER_HOURS = 48;

const ID_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[a-f0-9]{4}$/;

/** SHA-256 and size of a file, read in chunks (media can be large). */
export async function hashFile(file: string): Promise<{ sha256: string; size: number }> {
  const hash = createHash("sha256");
  let size = 0;
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk as Buffer);
    size += (chunk as Buffer).length;
  }
  return { sha256: hash.digest("hex"), size };
}

/** Resolves a relative media path inside a folder, refusing any escape ("../"). */
export function insideFolder(folder: string, relative: string): string {
  const root = path.resolve(folder);
  const full = path.resolve(root, relative);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error(`Path outside the folder: ${relative}`);
  return full;
}

/**
 * Which backups to keep, "grandfather-father-son" style: the newest backup of
 * each of the last `daily` days, of each of the last `weekly` weeks and of each
 * of the last `monthly` months. The newest backup is always kept.
 */
export function selectToKeep(items: { id: string; createdAt: string }[], retention: BackupRetention): Set<string> {
  const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const keep = new Set<string>();
  if (sorted[0]) keep.add(sorted[0].id);
  const periods: [number, (d: Date) => string][] = [
    [retention.daily, (d) => d.toISOString().slice(0, 10)],
    [retention.weekly, isoWeek],
    [retention.monthly, (d) => d.toISOString().slice(0, 7)],
  ];
  for (const [count, keyOf] of periods) {
    const seen = new Set<string>();
    for (const item of sorted) {
      const key = keyOf(new Date(item.createdAt));
      if (seen.has(key)) continue;
      if (seen.size >= count) break;
      seen.add(key);
      keep.add(item.id);
    }
  }
  return keep;
}

/** ISO 8601 week, "2026-W51". */
function isoWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Next time of the daily backup ("03:00", local time) after `now`. */
export function nextDailyRun(now: Date, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  const next = new Date(now);
  next.setHours(h!, m!, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next;
}

export class BackupService {
  readonly #store: Store;
  readonly #config: ServerConfig;
  readonly #log: (message: string) => void;
  #queue: Promise<unknown> = Promise.resolve();
  #timer: NodeJS.Timeout | null = null;
  #nextRun: Date | null = null;

  constructor(store: Store, config: ServerConfig, log: (message: string) => void = () => {}) {
    this.#store = store;
    this.#config = config;
    this.#log = log;
    mkdirSync(this.#snapshotsDir, { recursive: true });
    mkdirSync(this.#blobsDir, { recursive: true });
    if (!existsSync(this.#statusFile)) this.#writeStatus({ installedAt: new Date().toISOString(), lastSuccessAt: null, lastFailure: null });
    // Version précédente : la date du dernier téléchargement se lit dans la liste des sauvegardes.
    const s = this.#readStatus();
    if (s.lastDownloadAt === undefined) this.#writeStatus({ ...s, lastDownloadAt: this.list().find((m) => m.reason === DOWNLOAD_REASON)?.createdAt ?? null });
    onErase(config.mediaDir, (file) => this.#setAside(file));
  }

  get #snapshotsDir() {
    return path.join(this.#config.backupDir, "snapshots");
  }
  get #blobsDir() {
    return path.join(this.#config.backupDir, "media");
  }
  get #statusFile() {
    return path.join(this.#config.backupDir, "status.json");
  }

  /** Where the media file with this fingerprint is kept in the backups. */
  blobPath(sha256: string): string {
    return path.join(this.#blobsDir, sha256.slice(0, 2), sha256);
  }

  /** Dossier des archives envoyées depuis l'application, le temps de les importer. */
  incomingDir(): string {
    const dir = path.join(this.#config.backupDir, "incoming");
    mkdirSync(dir, { recursive: true });
    return dir;
  }

  /** Folder of one backup; refuses ids that are not ours. */
  snapshotDir(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error("Invalid backup id");
    return path.join(this.#snapshotsDir, id);
  }

  /**
   * Runs a change of the whole tree (GEDCOM import...) when no backup or
   * restore is running, so that a backup never catches it half done.
   */
  exclusive<T>(operation: () => T | Promise<T>): Promise<T> {
    return this.#enqueue(async () => operation());
  }

  /** Runs an operation after the ones already queued. */
  #enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.#queue.then(operation, operation);
    this.#queue = run.catch(() => {});
    return run;
  }

  // ---------------------------------------------------------------------------
  // Status
  // ---------------------------------------------------------------------------

  #readStatus(): BackupStatus {
    return JSON.parse(readFileSync(this.#statusFile, "utf8")) as BackupStatus;
  }

  #writeStatus(status: BackupStatus): void {
    writeFileSync(this.#statusFile, JSON.stringify(status, null, 2));
  }

  /**
   * State shown to the owner. `alert` is "failed" when the last attempt
   * failed, "stale" when no backup succeeded for STALE_AFTER_HOURS.
   */
  status(now = new Date()) {
    const s = this.#readStatus();
    const lastOk = s.lastSuccessAt ?? s.installedAt;
    let alert: "failed" | "stale" | null = null;
    if (s.lastFailure && (!s.lastSuccessAt || s.lastFailure.at > s.lastSuccessAt)) alert = "failed";
    else if (now.getTime() - Date.parse(lastOk) > STALE_AFTER_HOURS * 3600_000) alert = "stale";
    const reminder = s.reminder ?? "monthly";
    const reminderDue =
      reminder !== "never" &&
      // Copie d'un serveur (application Windows) : c'est au serveur de le rappeler.
      !(this.#config.desktop && this.#config.desktopMode === "server") &&
      now.getTime() - Date.parse(s.lastDownloadAt ?? s.installedAt) > REMINDER_DAYS[reminder] * DAY_MS &&
      (!s.remindAfter || now.toISOString() >= s.remindAfter);
    return { ...s, mode: s.mode ?? "full", reminder, reminderDue, lastDownloadAt: s.lastDownloadAt ?? null, alert, nextRunAt: this.#nextRun?.toISOString() ?? null, backupDir: this.#config.backupDir };
  }

  setReminder(reminder: BackupReminder): void {
    this.#writeStatus({ ...this.#readStatus(), reminder, remindAfter: null });
  }

  /**
   * Repousse le rappel d'une semaine, ou (`skip`) jusqu'à l'échéance suivante : un mois ou trois.
   * Il revient toujours : seul le réglage « jamais » l'arrête. Renvoie la date du prochain.
   */
  remindLater(skip = false, now = new Date()): string {
    const s = this.#readStatus();
    const reminder = s.reminder ?? "monthly";
    const days = skip && reminder !== "never" ? REMINDER_DAYS[reminder] : REMIND_LATER_DAYS;
    const remindAfter = new Date(now.getTime() + days * DAY_MS).toISOString();
    this.#writeStatus({ ...s, remindAfter });
    return remindAfter;
  }

  /** Une sauvegarde complète vient d'être entièrement envoyée. */
  downloaded(now = new Date()): void {
    this.#writeStatus({ ...this.#readStatus(), lastDownloadAt: now.toISOString(), remindAfter: null });
  }

  /**
   * Change de mode, et fait aussitôt une sauvegarde : elle recopie les images qui manquent
   * (« full »), ou efface les copies dont l'original vient d'être relu intact (« light »).
   * Si elle échoue, le mode d'avant est remis.
   */
  setMode(mode: BackupMode, by?: { userId: string; username: string }): Promise<void> {
    return this.#enqueue(async () => {
      const before = this.#readStatus().mode ?? "full";
      if (before === mode) return;
      this.#writeStatus({ ...this.#readStatus(), mode });
      try {
        await this.#backupNow("daily", "changement de mode", by);
      } catch (error) {
        this.#writeStatus({ ...this.#readStatus(), mode: before });
        throw error;
      }
      audit(this.#store.realDb, { action: "backup_mode", userId: by?.userId, username: by?.username, detail: { mode } });
    });
  }

  // ---------------------------------------------------------------------------
  // Listing
  // ---------------------------------------------------------------------------

  list(): BackupManifest[] {
    return readdirSync(this.#snapshotsDir)
      .filter((name) => ID_PATTERN.test(name))
      .map((name) => {
        try {
          return JSON.parse(readFileSync(path.join(this.#snapshotsDir, name, "manifest.json"), "utf8")) as BackupManifest;
        } catch {
          return null; // unreadable backup: ignored here, its folder stays for inspection
        }
      })
      .filter((m): m is BackupManifest => m !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id: string): BackupManifest | null {
    const file = path.join(this.snapshotDir(id), "manifest.json");
    return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as BackupManifest) : null;
  }

  // ---------------------------------------------------------------------------
  // Making a backup
  // ---------------------------------------------------------------------------

  /** Makes a backup now (after any operation already running). */
  backup(kind: BackupKind, reason: string, by?: { userId: string; username: string }): Promise<BackupManifest> {
    return this.#enqueue(() => this.#backupNow(kind, reason, by));
  }

  /**
   * To call before an operation that changes many things at once (GEDCOM
   * import, merges, mass deletion). The operation should not start if this fails.
   */
  beforeOperation(reason: string, by?: { userId: string; username: string }): Promise<BackupManifest> {
    return this.backup("before-operation", reason, by);
  }

  /**
   * Avant une modification étendue mais annulable dans l'Historique (fusion, remplacement,
   * suppression en masse) : une sauvegarde, sauf s'il y en a une de moins d'une heure. Un échec
   * n'empêche pas la modification : il est noté, et le bandeau d'alerte s'affiche.
   */
  async beforeChange(reason: string, by?: { userId: string; username: string }): Promise<void> {
    await this.#enqueue(async () => {
      const last = this.list()[0];
      if (last && Date.now() - Date.parse(last.createdAt) < RECENT_BACKUP_MS) return;
      await this.#backupNow("before-operation", reason, by);
    }).catch(() => {});
  }

  /**
   * `thorough` : relit aussi les copies d'images déjà rangées, et refait celles qui sont
   * abîmées. Fait chaque nuit, à la demande et avant une restauration ; trop long avant une saisie.
   * `inUse` : la sauvegarde en train d'être restaurée, que le ménage ne doit pas effacer.
   */
  async #backupNow(kind: BackupKind, reason: string, by?: { userId: string; username: string }, inUse?: string): Promise<BackupManifest> {
    const thorough = kind !== "before-operation";
    const createdAt = new Date();
    const id = `${createdAt.toISOString().slice(0, 19).replace(/:/g, "-")}Z-${randomBytes(2).toString("hex")}`;
    const finalDir = this.snapshotDir(id);
    const workDir = `${finalDir}.partial`;
    try {
      mkdirSync(workDir, { recursive: true });
      const dbCopy = path.join(workDir, "stemma84.db");
      // La vraie base : pendant la requête d'un compte limité, store.db n'en est qu'une copie réduite.
      this.#store.realDb.prepare("VACUUM INTO ?").run(dbCopy);

      // Everything else is read from the copy, so it matches it exactly.
      const copy = new DatabaseSync(dbCopy, { readOnly: true });
      let counts: BackupManifest["counts"];
      let migrations: string[];
      let mediaRows: { path: string; sha256: string }[];
      try {
        const check = String(copy.prepare("PRAGMA integrity_check").get()?.integrity_check);
        if (check !== "ok") throw new Error(`Database copy is damaged: ${check}`);
        const count = (table: string) =>
          Number(copy.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE deleted_at IS NULL`).get()?.n ?? 0);
        counts = { persons: count("persons"), families: count("families"), sources: count("sources"), media: count("media") };
        migrations = copy.prepare("SELECT name FROM schema_migrations ORDER BY name").all().map((r) => String(r.name));
        mediaRows = copy
          .prepare("SELECT path, sha256 FROM media WHERE deleted_at IS NULL ORDER BY path")
          .all()
          .map((r) => ({ path: String(r.path), sha256: String(r.sha256) }));
      } finally {
        copy.close();
      }

      const warnings: string[] = [];
      const media: BackupMediaEntry[] = [];
      const light = this.#readStatus().mode === "light";
      /** Originaux relus intacts, par empreinte : leur copie ne sert plus en mode léger. */
      const intact = new Map<string, string>();
      for (const row of mediaRows) {
        const source = insideFolder(this.#config.mediaDir, row.path);
        if (light) {
          const entry = await this.#checkOriginal(source, row.path, row.sha256, warnings, thorough, intact);
          if (entry) media.push(entry);
          continue;
        }
        if (!existsSync(source)) {
          warnings.push(`Fichier absent : ${row.path}`);
          continue;
        }
        media.push(await this.#storeBlob(source, row.path, row.sha256, warnings, thorough));
      }

      const database = await hashFile(dbCopy);
      const manifest: BackupManifest = {
        format: 1,
        id,
        createdAt: createdAt.toISOString(),
        kind,
        reason,
        database: { file: "stemma84.db", ...database, migrations },
        counts,
        media,
        warnings,
      };
      writeFileSync(path.join(workDir, "manifest.json"), JSON.stringify(manifest, null, 2));
      // The backup only appears under its final name once complete.
      renameSync(workDir, finalDir);

      this.#writeStatus({ ...this.#readStatus(), lastSuccessAt: new Date().toISOString() });
      audit(this.#store.realDb, {
        action: "backup",
        userId: by?.userId,
        username: by?.username,
        detail: { id, kind, reason, persons: counts.persons, media: media.length, warnings: warnings.length },
      });
      this.#log(`Backup ${id} done (${kind}: ${reason})`);
      this.#prune(inUse, intact);
      return manifest;
    } catch (error) {
      rmSync(workDir, { recursive: true, force: true });
      const message = (error as Error).message;
      this.#writeStatus({ ...this.#readStatus(), lastFailure: { at: new Date().toISOString(), message } });
      try {
        audit(this.#store.realDb, { action: "backup_failed", userId: by?.userId, username: by?.username, detail: { kind, reason, message } });
      } catch {
        // The database itself may be the problem; the status file still records the failure.
      }
      this.#log(`Backup failed: ${message}`);
      throw error;
    }
  }

  /** Copies a media file into the store if it is not there yet, or if the copy there is damaged. */
  async #storeBlob(source: string, relative: string, expected: string, warnings: string[], thorough: boolean): Promise<BackupMediaEntry> {
    const target = this.blobPath(expected);
    let damaged = false;
    if (existsSync(target)) {
      const { size } = statSync(target);
      damaged = thorough ? (await hashFile(target)).sha256 !== expected : size !== statSync(source).size;
      if (!damaged) return { path: relative, sha256: expected, size };
    }
    mkdirSync(path.dirname(target), { recursive: true });
    const temp = `${target}.tmp`;
    copyFileSync(source, temp);
    const actual = await hashFile(temp);
    if (actual.sha256 !== expected) {
      // The file changed on disk since it was recorded: keep what is there now, under its real fingerprint.
      warnings.push(`Contenu modifié depuis l'enregistrement : ${relative}`);
      const real = this.blobPath(actual.sha256);
      mkdirSync(path.dirname(real), { recursive: true });
      if (existsSync(real)) rmSync(temp);
      else renameSync(temp, real);
      return { path: relative, ...actual };
    }
    renameSync(temp, target);
    if (damaged) warnings.push(`Copie abîmée dans les sauvegardes, refaite : ${relative}`);
    return { path: relative, ...actual };
  }

  /** Mode léger : l'original sert de copie ; on le relit au lieu de le recopier. Null s'il n'y a plus rien. */
  async #checkOriginal(source: string, relative: string, expected: string, warnings: string[], thorough: boolean, intact: Map<string, string>): Promise<BackupMediaEntry | null> {
    const blob = this.blobPath(expected);
    if (!existsSync(source)) {
      warnings.push(`Fichier absent : ${relative}`);
      return existsSync(blob) ? { path: relative, sha256: expected, size: statSync(blob).size } : null;
    }
    if (!thorough) return { path: relative, sha256: expected, size: statSync(source).size };
    const actual = await hashFile(source);
    if (actual.sha256 === expected) {
      intact.set(expected, source);
      return { path: relative, ...actual };
    }
    warnings.push(`Contenu modifié depuis l'enregistrement : ${relative}`);
    // Une bonne copie existe encore : c'est elle que la sauvegarde désigne, et le ménage la garde.
    if (existsSync(blob) && (await hashFile(blob)).sha256 === expected) return { path: relative, sha256: expected, size: statSync(blob).size };
    return { path: relative, ...actual };
  }

  /**
   * Met de côté une image juste avant qu'elle soit effacée ou remplacée : une sauvegarde peut
   * n'avoir que cet original. Le ménage suivant l'efface si aucune n'en a besoin. Une erreur
   * (disque plein…) remonte : l'image ne doit alors pas être effacée.
   */
  #setAside(file: string): void {
    const blob = this.blobPath(createHash("sha256").update(readFileSync(file)).digest("hex"));
    if (existsSync(blob) && statSync(blob).size === statSync(file).size) return;
    mkdirSync(path.dirname(blob), { recursive: true });
    copyFileSync(file, `${blob}.tmp`);
    renameSync(`${blob}.tmp`, blob);
  }

  /** Où peut se trouver une image d'une sauvegarde : sa copie, puis les originaux (renommés depuis ou non). */
  #places(entry: BackupMediaEntry): string[] {
    const originals = [
      entry.path,
      ...this.#store.realDb.prepare("SELECT path FROM media WHERE sha256 = ?").all(entry.sha256).map((r) => String(r.path)),
    ].map((p) => insideFolder(this.#config.mediaDir, p));
    return [...new Set([this.blobPath(entry.sha256), ...originals])].filter((f) => existsSync(f));
  }

  /** Fichier d'une image à mettre dans une archive (la taille seule est vérifiée), ou null s'il n'y en a plus. */
  mediaFile(entry: BackupMediaEntry): string | null {
    return this.#places(entry).find((f) => statSync(f).size === entry.size) ?? null;
  }

  /** La même, relue et conforme à son empreinte. */
  async #goodFile(entry: BackupMediaEntry): Promise<string | null> {
    for (const file of this.#places(entry)) if ((await hashFile(file)).sha256 === entry.sha256) return file;
    return null;
  }

  // ---------------------------------------------------------------------------
  // Retention
  // ---------------------------------------------------------------------------

  /**
   * Deletes the backups no longer needed, then the media files no backup refers to.
   * Une sauvegarde verrouillée reste toujours, et ne prend la place d'aucune autre.
   */
  #prune(inUse?: string, intact?: Map<string, string>): void {
    const all = this.list().filter((m) => !m.locked);
    const keep = selectToKeep(all.filter((m) => m.kind === "daily"), this.#config.backupRetention);
    for (const m of all.filter((m) => m.kind === "manual" || m.kind === "imported")) keep.add(m.id);
    for (const m of all.filter((m) => m.kind === "before-operation").slice(0, KEEP_OPERATION_BACKUPS)) keep.add(m.id);
    for (const m of all.filter((m) => m.kind === "before-restore").slice(0, KEEP_RESTORE_BACKUPS)) keep.add(m.id);
    if (inUse) keep.add(inUse);
    // Le ménage ne doit jamais faire échouer la sauvegarde qui vient de réussir :
    // ce qui ne peut pas être supprimé est signalé dans le journal et réessayé la fois suivante.
    for (const m of all) {
      if (keep.has(m.id)) continue;
      try {
        rmSync(this.snapshotDir(m.id), { recursive: true, force: true });
      } catch (error) {
        this.#log(`Old backup ${m.id} not deleted: ${(error as Error).message}`);
      }
    }
    this.#collectBlobs(intact);
  }

  /**
   * Supprime les copies de médias qu'aucune sauvegarde n'utilise plus. Ne touche qu'à
   * ses propres fichiers (dossiers « ab », fichiers nommés par leur empreinte, restes
   * « .tmp ») : un NAS dépose parfois les siens dans les dossiers (Synology : @eaDir).
   * Un fichier qui résiste est laissé et signalé, sans arrêter le reste.
   * En mode léger, `intact` donne les originaux qui viennent d'être relus : leur copie part
   * aussi, à condition que l'original soit encore là à cet instant.
   * Renvoie le nombre de fichiers qui n'ont pas pu être supprimés.
   */
  #collectBlobs(intact?: Map<string, string>): number {
    const used = new Set(this.list().flatMap((m) => m.media.map((e) => e.sha256)));
    let failures = 0;
    for (const prefix of readdirSync(this.#blobsDir)) {
      if (!BLOB_PREFIX.test(prefix)) continue;
      const dir = path.join(this.#blobsDir, prefix);
      let names: string[];
      try {
        names = readdirSync(dir);
      } catch {
        continue; // pas un dossier
      }
      for (const name of names) {
        // Une copie utilisée reste ; un reste « .tmp » (copie interrompue) part toujours.
        const original = intact?.get(name);
        const needed = used.has(name) && !(original && existsSync(original));
        if (!BLOB_NAME.test(name) || (!name.endsWith(".tmp") && needed)) continue;
        try {
          rmSync(path.join(dir, name), { force: true });
        } catch (error) {
          failures++;
          this.#log(`Backup media copy ${prefix}/${name} not deleted: ${(error as Error).message}`);
        }
      }
    }
    return failures;
  }

  /** Verrouille ou déverrouille une sauvegarde (noté dans son manifest.json). */
  setLocked(id: string, locked: boolean): Promise<BackupManifest | null> {
    return this.#enqueue(async () => {
      const manifest = this.get(id);
      if (!manifest) return null;
      if (locked) manifest.locked = true;
      else delete manifest.locked;
      // Écrit à côté puis renommé : une coupure ne laisse jamais un manifeste incomplet.
      const file = path.join(this.snapshotDir(id), "manifest.json");
      writeFileSync(`${file}.tmp`, JSON.stringify(manifest, null, 2));
      renameSync(`${file}.tmp`, file);
      return manifest;
    });
  }

  /** Deletes one backup (owner's decision). */
  delete(id: string): Promise<boolean> {
    return this.#enqueue(async () => {
      const dir = this.snapshotDir(id);
      if (!existsSync(dir)) return false;
      if (this.list().some((m) => m.id === id && m.locked)) throw new BackupLockedError("Backup is locked");
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch (error) {
        const e = error as NodeJS.ErrnoException;
        this.#log(`Backup ${id} not deleted: ${e.message}`);
        throw new BackupDeleteError(e.code ?? "unknown", e.message);
      }
      // Les copies de médias devenues inutiles : un échec ici n'empêche pas la suppression.
      this.#collectBlobs();
      return true;
    });
  }

  // ---------------------------------------------------------------------------
  // Importing a downloaded archive
  // ---------------------------------------------------------------------------

  /**
   * Turns a downloaded archive (TAR file, already decrypted) into a backup of
   * the list. Every file is checked against the fingerprints of the archive's
   * manifest; the database must be readable and not come from a newer version
   * of Stemma84. Nothing of the current tree is changed: the owner restores
   * the imported backup afterwards, like any other.
   */
  importArchive(tarFile: string, by?: { userId: string; username: string }): Promise<BackupManifest> {
    return this.#enqueue(async () => {
      let entries;
      try {
        entries = await readTarIndex(tarFile);
      } catch {
        throw new ArchiveError("not_backup_archive");
      }
      const manifestEntry = entries.find(
        (e) => /(^|\/)manifest\.json$/.test(e.name) && entries.some((d) => d.name === e.name.replace(/manifest\.json$/, "stemma84.db")),
      );
      if (!manifestEntry || manifestEntry.size > 64 * 1024 * 1024) throw new ArchiveError("not_backup_archive");
      const root = manifestEntry.name.slice(0, -"manifest.json".length);
      const byName = new Map(entries.map((e) => [e.name, e]));

      const createdAt = new Date();
      const id = `${createdAt.toISOString().slice(0, 19).replace(/:/g, "-")}Z-${randomBytes(2).toString("hex")}`;
      const finalDir = this.snapshotDir(id);
      const workDir = `${finalDir}.partial`;
      mkdirSync(workDir, { recursive: true });
      try {
        const manifestFile = path.join(workDir, "archive-manifest.json");
        await extractEntry(tarFile, manifestEntry, manifestFile);
        let original: BackupManifest;
        try {
          original = JSON.parse(readFileSync(manifestFile, "utf8")) as BackupManifest;
        } catch {
          throw new ArchiveError("not_backup_archive");
        }
        rmSync(manifestFile);
        if (original?.format !== 1 || typeof original.database?.sha256 !== "string" || !Array.isArray(original.media)) {
          throw new ArchiveError("not_backup_archive");
        }

        // La base : empreinte, lecture complète, version.
        const dbCopy = path.join(workDir, "stemma84.db");
        await extractEntry(tarFile, byName.get(`${root}stemma84.db`)!, dbCopy);
        const database = await hashFile(dbCopy);
        if (database.sha256 !== original.database.sha256) throw new ArchiveError("archive_damaged", "Base de données modifiée ou abîmée");
        let counts: BackupManifest["counts"];
        let migrations: string[];
        const copy = new DatabaseSync(dbCopy, { readOnly: true });
        try {
          const check = String(copy.prepare("PRAGMA integrity_check").get()?.integrity_check);
          if (check !== "ok") throw new ArchiveError("archive_damaged", `Base de données abîmée : ${check}`);
          migrations = copy.prepare("SELECT name FROM schema_migrations ORDER BY name").all().map((r) => String(r.name));
          const known = new Set(knownMigrations());
          if (migrations.some((m) => !known.has(m))) throw new ArchiveError("archive_too_recent");
          const count = (table: string) =>
            Number(copy.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE deleted_at IS NULL`).get()?.n ?? 0);
          counts = { persons: count("persons"), families: count("families"), sources: count("sources"), media: count("media") };
        } catch (error) {
          if (error instanceof ArchiveError) throw error;
          throw new ArchiveError("archive_damaged", (error as Error).message);
        } finally {
          copy.close();
        }

        // Les médias : chacun vérifié, rangé par son empreinte.
        const warnings: string[] = [];
        const media: BackupMediaEntry[] = [];
        for (const item of original.media) {
          if (typeof item?.path !== "string" || typeof item.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(item.sha256)) continue;
          try {
            insideFolder(workDir, item.path); // refuse les chemins qui sortent du dossier
          } catch {
            warnings.push(`Chemin refusé : ${item.path}`);
            continue;
          }
          const entry = byName.get(`${root}media/${item.path}`);
          if (!entry) {
            warnings.push(`Fichier absent de l'archive : ${item.path}`);
            continue;
          }
          const target = this.blobPath(item.sha256);
          if (!existsSync(target) || (await hashFile(target)).sha256 !== item.sha256) {
            mkdirSync(path.dirname(target), { recursive: true });
            const temp = `${target}.tmp`;
            await extractEntry(tarFile, entry, temp);
            if ((await hashFile(temp)).sha256 !== item.sha256) {
              rmSync(temp, { force: true });
              warnings.push(`Fichier abîmé dans l'archive : ${item.path}`);
              continue;
            }
            renameSync(temp, target);
          }
          media.push({ path: item.path, sha256: item.sha256, size: entry.size });
        }

        const manifest: BackupManifest = {
          format: 1,
          id,
          createdAt: createdAt.toISOString(),
          kind: "imported",
          // « archive du 20/12/2026 » : la date où elle a été faite, à la française.
          reason: `archive du ${String(original.createdAt ?? "").slice(0, 10).split("-").reverse().join("/")}`,
          database: { file: "stemma84.db", ...database, migrations },
          counts,
          media,
          warnings,
        };
        writeFileSync(path.join(workDir, "manifest.json"), JSON.stringify(manifest, null, 2));
        renameSync(workDir, finalDir);
        audit(this.#store.realDb, {
          action: "backup_imported",
          userId: by?.userId,
          username: by?.username,
          detail: { id, originalDate: original.createdAt, persons: counts.persons, media: media.length, warnings: warnings.length },
        });
        this.#log(`Archive imported as backup ${id}`);
        return manifest;
      } catch (error) {
        rmSync(workDir, { recursive: true, force: true });
        throw error;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Checking and restoring
  // ---------------------------------------------------------------------------

  /** Reads a backup back entirely and checks every fingerprint. Changes nothing. */
  verify(id: string): Promise<VerifyReport> {
    return this.#enqueue(() => this.#verifyNow(id));
  }

  async #verifyNow(id: string): Promise<VerifyReport> {
    const manifest = this.get(id);
    if (!manifest) return { ok: false, problems: ["Sauvegarde introuvable"] };
    const problems = [...(await this.#databaseProblems(id, manifest)), ...(await this.#damagedMedia(manifest)).map((m) => m.problem)];
    return { ok: problems.length === 0, problems };
  }

  async #databaseProblems(id: string, manifest: BackupManifest): Promise<string[]> {
    const problems: string[] = [];
    const dbFile = path.join(this.snapshotDir(id), "stemma84.db");
    if (!existsSync(dbFile)) problems.push("Base de données absente");
    else {
      const actual = await hashFile(dbFile);
      if (actual.sha256 !== manifest.database.sha256) problems.push("Base de données modifiée ou abîmée");
      else {
        const copy = new DatabaseSync(dbFile, { readOnly: true });
        try {
          const check = String(copy.prepare("PRAGMA integrity_check").get()?.integrity_check);
          if (check !== "ok") problems.push(`Base de données abîmée : ${check}`);
        } finally {
          copy.close();
        }
      }
    }
    return problems;
  }

  /** Images de la sauvegarde dont la copie est absente ou abîmée. */
  async #damagedMedia(manifest: BackupManifest): Promise<{ path: string; problem: string }[]> {
    const out: { path: string; problem: string }[] = [];
    for (const entry of manifest.media) {
      const blob = this.blobPath(entry.sha256);
      if (!existsSync(blob)) {
        if (!(await this.#goodFile(entry))) out.push({ path: entry.path, problem: `Média absent ou modifié : ${entry.path}` });
      } else if ((await hashFile(blob)).sha256 !== entry.sha256) out.push({ path: entry.path, problem: `Média abîmé : ${entry.path}` });
    }
    return out;
  }

  /**
   * Puts the database and the media files back as they were in a backup.
   * The current state is backed up first, so a restore can itself be undone.
   * Media files that are not in the backup are not deleted: they are moved to
   * a "media-retires-<date>" folder next to the media folder.
   *
   * Une image dont la copie est abîmée n'empêche pas de retrouver l'arbre : elle est
   * reprise dans les médias actuels si elle y est encore, sinon elle est rendue dans
   * `missingMedia`. Seule une base abîmée arrête tout, avant d'avoir rien changé.
   *
   * Les accès (comptes, liens, jetons, portables) restent ceux d'aujourd'hui quand la
   * sauvegarde est du même propriétaire : un lien supprimé depuis ne redevient pas valable.
   */
  restore(id: string, by?: { userId: string; username: string }): Promise<{ restored: BackupManifest; safetyBackup: BackupManifest; missingMedia: string[] }> {
    return this.#enqueue(async () => {
      const manifest = this.get(id);
      if (!manifest) throw new Error("Sauvegarde introuvable");
      const problems = await this.#databaseProblems(id, manifest);
      const known = new Set(knownMigrations());
      if (manifest.database.migrations.some((m) => !known.has(m))) problems.push("elle vient d'une version plus récente de Stemma84");
      if (problems.length) throw new Error(`Sauvegarde invalide : ${problems.join(" ; ")}`);

      const safetyBackup = await this.#backupNow("before-restore", `avant restauration de la sauvegarde du ${manifest.createdAt}`, by, id);
      // Après cette sauvegarde, qui a refait les copies abîmées des images encore présentes.
      // Ce qui n'existe que parmi les originaux est d'abord copié à l'abri : la suite les déplace.
      const missingMedia: string[] = [];
      for (const entry of manifest.media) {
        const good = await this.#goodFile(entry);
        if (!good) {
          missingMedia.push(entry.path);
          continue;
        }
        const blob = this.blobPath(entry.sha256);
        if (good === blob || good === insideFolder(this.#config.mediaDir, entry.path)) continue;
        mkdirSync(path.dirname(blob), { recursive: true });
        copyFileSync(good, `${blob}.tmp`);
        renameSync(`${blob}.tmp`, blob);
      }

      const ownerBefore = findOwner(this.#store.realDb);
      const access = readAccess(this.#store.realDb);
      this.#store.swap((file) => copyFileSync(path.join(this.snapshotDir(id), "stemma84.db"), file));
      if (ownerBefore && findOwner(this.#store.realDb)?.id === ownerBefore.id) writeAccess(this.#store.realDb, access);
      else keepCredentials(this.#store.realDb, ownerBefore);

      const media = this.#config.mediaDir;
      mkdirSync(media, { recursive: true });
      const lost = new Set(missingMedia);
      const wanted = new Map(manifest.media.filter((e) => !lost.has(e.path)).map((e) => [e.path, e]));
      for (const entry of wanted.values()) {
        const target = insideFolder(media, entry.path);
        if (existsSync(target) && statSync(target).size === entry.size && (await hashFile(target)).sha256 === entry.sha256) continue;
        mkdirSync(path.dirname(target), { recursive: true });
        // Le fichier qui occupe cette place peut être le seul exemplaire d'une autre sauvegarde.
        if (existsSync(target)) this.#setAside(target);
        copyFileSync(this.blobPath(entry.sha256), target);
      }
      const retired = path.join(path.dirname(media), `media-retires-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}`);
      for (const relative of listFiles(media)) {
        if (wanted.has(relative)) continue;
        const target = insideFolder(retired, relative);
        mkdirSync(path.dirname(target), { recursive: true });
        this.#setAside(insideFolder(media, relative));
        renameSync(insideFolder(media, relative), target);
      }

      audit(this.#store.db, {
        action: "restore",
        userId: by?.userId,
        username: by?.username,
        detail: { id, createdAt: manifest.createdAt, safetyBackup: safetyBackup.id, missingMedia: missingMedia.length },
      });
      this.#log(`Restored backup ${id} (safety backup ${safetyBackup.id})`);
      return { restored: manifest, safetyBackup, missingMedia };
    });
  }

  // ---------------------------------------------------------------------------
  // Schedule
  // ---------------------------------------------------------------------------

  /**
   * Starts the daily backup. If the last successful backup is more than a day
   * old (server switched off at night, for example), one is made a minute
   * after start-up.
   */
  start(): void {
    const s = this.#readStatus();
    const last = s.lastSuccessAt ? Date.parse(s.lastSuccessAt) : 0;
    if (Date.now() - last > 26 * 3600_000) this.#schedule(new Date(Date.now() + 60_000 + this.#config.backupOffsetMinutes * 60_000), true);
    else this.#schedule(this.#nextDaily());
  }

  /** L'heure réglée, plus le décalage de cet arbre. */
  #nextDaily(): Date {
    const offset = this.#config.backupOffsetMinutes * 60_000;
    return new Date(nextDailyRun(new Date(Date.now() - offset), this.#config.backupTime).getTime() + offset);
  }

  #schedule(at: Date, catchUp = false): void {
    this.#nextRun = at;
    this.#timer = setTimeout(() => {
      const last = this.#readStatus().lastSuccessAt;
      if (catchUp && last && Date.now() - Date.parse(last) < 26 * 3600_000) {
        // A backup was made in the meantime (by hand): no need to catch up.
        this.#schedule(this.#nextDaily());
        return;
      }
      this.backup("daily", "sauvegarde quotidienne")
        .catch(() => {}) // recorded in status.json and the activity log
        .finally(() => this.#schedule(this.#nextDaily()));
    }, Math.max(0, at.getTime() - Date.now()));
    this.#timer.unref();
  }

  /** Stops the schedule and waits for a running backup to finish. */
  async stop(): Promise<void> {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
    this.#nextRun = null;
    await this.#queue;
    onErase(this.#config.mediaDir, null);
  }
}

/** Every file under a folder, as relative paths with forward slashes. */
export function listFiles(folder: string, prefix = ""): string[] {
  if (!existsSync(folder)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...listFiles(path.join(folder, entry.name), relative));
    else if (entry.isFile()) out.push(relative);
  }
  return out;
}
