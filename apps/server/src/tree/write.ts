/**
 * Every change to the family tree goes through here, so that each one:
 * - sets updated_at and a new version (hybrid logical clock);
 * - is written to change_log, the journal the offline synchronisation will
 *   read ("everything after sequence N", see docs/architecture.md);
 * - deletes by marking (deleted_at), so that a deletion can be synchronised.
 *
 * Callers group several changes in one transaction with `transaction()`.
 *
 * Révisions (historique des modifications) : entre beginRevision et
 * endRevision, chaque changement est rattaché à une révision (qui, quand,
 * pourquoi), créée au premier changement ; le journal garde aussi les valeurs
 * d'avant des colonnes changées (colonne previous), pour l'avant / après et
 * l'annulation (routes/revisions.ts). Hors révision (import GEDCOM, rattrapages
 * au démarrage), les changements sont journalisés sans révision.
 */
import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";

/**
 * Nom de cet appareil dans les versions et le journal : « server » sur le serveur,
 * « desktop-… » dans l'application Windows une fois reliée (voir sync/client.ts).
 */
let DEVICE = "server";
/** Plusieurs arbres dans le même programme : chacun peut être relié sous un autre nom. */
const devices = new WeakMap<DatabaseSync, string>();
export const deviceOf = (db: DatabaseSync): string => devices.get(db) ?? DEVICE;
/** Donne le nom de l'appareil pour une base, ou pour toutes celles qui n'ont pas le leur. */
export function setDevice(name: string, db?: DatabaseSync): void {
  if (!/^[a-z0-9-]{1,40}$/.test(name)) throw new Error(`Bad device name: ${name}`);
  if (db) devices.set(db, name);
  else DEVICE = name;
}

let lastTime = "";
let counter = 0;

/**
 * Hybrid logical clock: ISO time, then a counter for changes made in the same
 * millisecond (or while the clock went back), then the device. Versions sort
 * as text in the order the changes were made.
 */
export function nextVersion(db: DatabaseSync, now = new Date().toISOString()): string {
  if (now > lastTime) {
    lastTime = now;
    counter = 0;
  } else {
    counter++;
  }
  return `${lastTime}-${String(counter).padStart(8, "0")}-${deviceOf(db)}`;
}

export type Values = Record<string, SQLInputValue>;

export interface RevisionInfo {
  userId?: string | null;
  username?: string | null;
  kind?: "edit" | "proposal" | "undo" | "sync";
  summary?: string | null;
  undoes?: string | null;
}

/** La révision en cours : ses informations, et son identifiant une fois créée. */
let revision: { info: RevisionInfo; id: string | null } | null = null;

/** La révision en cours, si elle a déjà changé quelque chose : pour proposer « Annuler » aussitôt. */
export const currentRevisionId = (): string | null => revision?.id ?? null;

/** Les changements qui suivent appartiennent à une même révision (créée au premier). */
export function beginRevision(info: RevisionInfo): void {
  revision = { info, id: null };
}
/** Fin de la révision ; renvoie son identifiant, ou null si rien n'a changé. */
export function endRevision(): string | null {
  const id = revision?.id ?? null;
  revision = null;
  return id;
}

function currentRevision(db: DatabaseSync): string | null {
  if (!revision) return null;
  if (!revision.id) {
    const { info } = revision;
    revision.id = randomUUID();
    db.prepare("INSERT INTO revisions (id, created_at, user_id, username, kind, summary, undoes) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      revision.id,
      new Date().toISOString(),
      info.userId ?? null,
      info.username ?? null,
      info.kind ?? "edit",
      info.summary ?? null,
      info.undoes ?? null,
    );
  }
  return revision.id;
}

function log(db: DatabaseSync, table: string, id: string, version: string, payload: Values | null, device = deviceOf(db), previous: Values | null = null): void {
  db.prepare("INSERT INTO change_log (table_name, row_id, version, device_id, payload, revision_id, previous) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    table,
    id,
    version,
    device,
    payload === null ? null : JSON.stringify(payload),
    currentRevision(db),
    previous === null ? null : JSON.stringify(previous),
  );
}
/** Inscrit au journal une modification venue d'un autre appareil (synchronisation). */
export const logChange = log;

/** Only plain column names reach the SQL text. */
function columns(values: Values): string[] {
  const names = Object.keys(values);
  for (const name of names) if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Bad column name: ${name}`);
  return names;
}

/** Inserts a row; returns its new id. */
export function insertRow(db: DatabaseSync, table: string, values: Values): string {
  const now = new Date().toISOString();
  const id = typeof values.id === "string" ? values.id : randomUUID();
  const version = nextVersion(db, now);
  const row: Values = { ...values, id, created_at: now, updated_at: now, version, deleted_at: null };
  const names = columns(row);
  db.prepare(`INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`).run(...names.map((n) => row[n]!));
  log(db, table, id, version, values);
  return id;
}

/** Changes some columns of a living row. Returns false when there is no such row. */
export function updateRow(db: DatabaseSync, table: string, id: string, changes: Values): boolean {
  const names = columns(changes);
  if (names.length === 0) return exists(db, table, id);
  // Les valeurs d'avant, pour l'historique et l'annulation.
  const before = db.prepare(`SELECT ${names.join(", ")} FROM ${table} WHERE id = ? AND deleted_at IS NULL`).get(id) as Values | undefined;
  if (!before) return false;
  const now = new Date().toISOString();
  const version = nextVersion(db, now);
  const result = db
    .prepare(`UPDATE ${table} SET ${names.map((n) => `${n} = ?`).join(", ")}, updated_at = ?, version = ? WHERE id = ? AND deleted_at IS NULL`)
    .run(...names.map((n) => changes[n]!), now, version, id);
  if (result.changes === 0) return false;
  log(db, table, id, version, changes, deviceOf(db), { ...before });
  return true;
}

/** Marks a row as deleted. Returns false when there is no such living row. */
export function deleteRow(db: DatabaseSync, table: string, id: string): boolean {
  const now = new Date().toISOString();
  const version = nextVersion(db, now);
  const result = db.prepare(`UPDATE ${table} SET deleted_at = ?, updated_at = ?, version = ? WHERE id = ? AND deleted_at IS NULL`).run(now, now, version, id);
  if (result.changes === 0) return false;
  log(db, table, id, version, null);
  return true;
}

/** Remet une ligne supprimée (annulation d'une suppression). Returns false when there is no such deleted row. */
export function restoreRow(db: DatabaseSync, table: string, id: string): boolean {
  const before = db.prepare(`SELECT deleted_at FROM ${table} WHERE id = ? AND deleted_at IS NOT NULL`).get(id) as Values | undefined;
  if (!before) return false;
  const now = new Date().toISOString();
  const version = nextVersion(db, now);
  db.prepare(`UPDATE ${table} SET deleted_at = NULL, updated_at = ?, version = ? WHERE id = ?`).run(now, version, id);
  log(db, table, id, version, { deleted_at: null }, deviceOf(db), { ...before });
  return true;
}

export function exists(db: DatabaseSync, table: string, id: string): boolean {
  return db.prepare(`SELECT 1 FROM ${table} WHERE id = ? AND deleted_at IS NULL`).get(id) !== undefined;
}

/** Runs `work` in one transaction: all its changes are kept, or none. */
export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
