/**
 * Pièces communes à la synchronisation, côté serveur (sync/hub.ts) et côté
 * application Windows (sync/client.ts). Fonctionnement : docs/synchronisation.md.
 */
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { insideFolder } from "../backup/service.ts";
import { sha256 } from "../security/crypto.ts";

/** Début des clés de synchronisation (distinctes des jetons de l'IA). */
export const SYNC_KEY_PREFIX = "stemma84sync_";

export interface SyncDevice {
  id: string;
  name: string;
  userId: string;
  /** Nom de l'appareil dans le journal et les versions. */
  tag: string;
}
export const deviceTag = (id: string) => `desktop-${id.replace(/[^a-z0-9]/gi, "").slice(0, 12).toLowerCase()}`;

/** Portable correspondant à une clé, ou null (clé inconnue ou retirée). */
export function findSyncDevice(db: DatabaseSync, key: string): SyncDevice | null {
  const row = db.prepare("SELECT id, name, user_id FROM sync_devices WHERE token_hash = ? AND revoked_at IS NULL").get(sha256(key));
  if (!row) return null;
  return { id: String(row.id), name: String(row.name), userId: String(row.user_id), tag: deviceTag(String(row.id)) };
}

/**
 * Tables de l'arbre échangées, parents avant enfants (lieux avant événements…).
 * Les comptes, sessions, jetons, sauvegardes et propositions restent propres à chaque appareil.
 */
export const SYNC_TABLES = [
  "places",
  "repositories",
  "sources",
  "media",
  "persons",
  "person_names",
  "families",
  "family_children",
  "events",
  "event_participants",
  "citations",
  "notes",
  "media_links",
  "research_tasks",
  "corrections",
  "dictionary_entries",
  "gedcom_extras",
  "multiple_births",
  "search_log",
  "local_facts",
  "surname_links",
  "stories",
  "conclusions",
  "census_households",
  "census_lines",
  "deeds",
  "deed_people",
  "deed_assets",
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];
export const isSyncTable = (t: unknown): t is SyncTable => SYNC_TABLES.includes(t as SyncTable);

export type Row = Record<string, SQLInputValue>;

/** Colonnes de chaque table, lues une fois par base. */
const columnCache = new WeakMap<DatabaseSync, Map<string, string[]>>();
export function tableColumns(db: DatabaseSync, table: SyncTable): string[] {
  let byTable = columnCache.get(db);
  if (!byTable) columnCache.set(db, (byTable = new Map()));
  let list = byTable.get(table);
  if (!list) {
    list = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => String(c.name));
    byTable.set(table, list);
  }
  return list;
}
/** Oublie les colonnes lues (après une migration ou un remplacement de la base). */
export const forgetColumns = (db: DatabaseSync) => columnCache.delete(db);

export function getMeta(db: DatabaseSync, key: string): string | null {
  const row = db.prepare("SELECT value FROM sync_meta WHERE key = ?").get(key);
  return row ? String(row.value) : null;
}
export function setMeta(db: DatabaseSync, key: string, value: string | null): void {
  if (value === null) db.prepare("DELETE FROM sync_meta WHERE key = ?").run(key);
  else db.prepare("INSERT INTO sync_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

/** Colonnes de l'arbre qui désignent une ligne de chaque table, d'après les clés étrangères du schéma. */
export function referencesTo(db: DatabaseSync): Map<string, { table: string; column: string }[]> {
  const out = new Map<string, { table: string; column: string }[]>();
  const tables = db
    .prepare("SELECT m.name FROM sqlite_master m WHERE m.type = 'table' AND EXISTS (SELECT 1 FROM pragma_table_info(m.name) WHERE name = 'deleted_at')")
    .all() as { name: string }[];
  for (const { name } of tables)
    for (const k of db.prepare("SELECT \"table\" AS target, \"from\" AS source FROM pragma_foreign_key_list(?)").all(name) as { target: string; source: string }[])
      out.set(k.target, [...(out.get(k.target) ?? []), { table: name, column: k.source }]);
  return out;
}

/** Époque de l'arbre : change quand il est remplacé d'un bloc (restauration, import GEDCOM). */
export function treeEpoch(db: DatabaseSync): string {
  let epoch = getMeta(db, "epoch");
  if (!epoch) {
    epoch = randomUUID();
    setMeta(db, "epoch", epoch);
  }
  return epoch;
}
export function newTreeEpoch(db: DatabaseSync): void {
  setMeta(db, "epoch", randomUUID());
}

/** Dernier numéro du journal des modifications (0 s'il est vide). */
export function lastSeq(db: DatabaseSync): number {
  return Number(db.prepare("SELECT COALESCE(MAX(seq), 0) AS n FROM change_log").get()?.n ?? 0);
}

/** Toutes les lignes (supprimées comprises) des tables échangées. */
export function readTables(db: DatabaseSync): Record<SyncTable, Row[]> {
  const out = {} as Record<SyncTable, Row[]>;
  for (const table of SYNC_TABLES) out[table] = db.prepare(`SELECT * FROM ${table}`).all() as Row[];
  return out;
}

/** Insère ou remplace une ligne entière, sans passer par le journal (elle vient d'ailleurs). */
export function upsertRow(db: DatabaseSync, table: SyncTable, row: Row): void {
  const known = new Set(tableColumns(db, table));
  const names = Object.keys(row).filter((c) => known.has(c));
  if (!names.includes("id")) throw new Error("row without id");
  const updates = names.filter((c) => c !== "id");
  db.prepare(
    `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})
     ON CONFLICT(id) DO UPDATE SET ${updates.map((c) => `${c} = excluded.${c}`).join(", ")}`,
  ).run(...names.map((c) => row[c] ?? null));
}

/**
 * Quand le chemin d'une image change (sa source a été renommée sur l'autre appareil),
 * le fichier est déplacé à la nouvelle place s'il est encore à l'ancienne.
 */
export function followMediaPath(mediaDir: string, oldPath: string | null, newPath: string | null): void {
  if (!oldPath || !newPath || oldPath === newPath) return;
  try {
    const from = insideFolder(mediaDir, oldPath);
    const to = insideFolder(mediaDir, newPath);
    if (existsSync(from) && !existsSync(to)) {
      mkdirSync(path.dirname(to), { recursive: true });
      renameSync(from, to);
    }
  } catch {
    // Chemin refusé ou déplacement impossible : le fichier sera redemandé.
  }
}

/** Chemin du fichier d'un média dans le dossier des médias, ou null s'il est refusé. */
export function mediaFile(mediaDir: string, relative: unknown): string | null {
  if (typeof relative !== "string" || !relative) return null;
  try {
    return insideFolder(mediaDir, relative);
  } catch {
    return null;
  }
}
