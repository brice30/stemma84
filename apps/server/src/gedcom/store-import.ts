/**
 * Writes the result of a GEDCOM import (packages/core/src/gedcom/import.ts)
 * into the database, in one transaction: either everything is stored, or
 * nothing is.
 *
 * Two modes:
 * - into an empty tree;
 * - "replace": the current tree is deleted first. The caller takes a backup
 *   just before (see routes/gedcom.ts), so this can be undone by restoring it.
 */
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { IMPORT_TABLES, type ImportResult, type TableName } from "@stemma84/core";

/** Tables of the family tree, children first: the order in which they can be emptied. */
const TREE_TABLES_DELETE_ORDER = [
  "gedcom_extras",
  "multiple_births",
  "conclusions",
  "census_lines",
  "census_households",
  "deed_people",
  "deed_assets",
  "deeds",
  "change_log",
  // L'historique va avec le journal : sans lui, il ne sait plus rien montrer ni annuler.
  "revisions",
  "corrections",
  "research_tasks",
  "media_links",
  "media",
  "citations",
  "event_participants",
  "events",
  "notes",
  "family_children",
  "families",
  "person_names",
  "persons",
  "dictionary_entries",
  "sources",
  "repositories",
  "places",
] as const;

/** Number of living (not deleted) persons in the tree. */
export function treeSize(db: DatabaseSync): number {
  const row = db.prepare("SELECT COUNT(*) AS n FROM persons WHERE deleted_at IS NULL").get();
  return Number(row?.n ?? 0);
}

export function storeImport(db: DatabaseSync, result: ImportResult, replace: boolean): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    if (replace) {
      // Les portraits relient les personnes aux médias, effacés avant elles.
      db.exec("UPDATE persons SET portrait_media_id = NULL WHERE portrait_media_id IS NOT NULL");
      for (const table of TREE_TABLES_DELETE_ORDER) db.exec(`DELETE FROM ${table}`);
    } else if (treeSize(db) > 0) {
      throw new Error("tree_not_empty");
    }
    // Parents before children (places before events...), as listed in IMPORT_TABLES.
    for (const table of IMPORT_TABLES) insertRows(db, table, result.rows[table]);
    // Nouvel arbre : un portable relié devra le recopier (voir sync/hub.ts).
    db.prepare("INSERT INTO sync_meta (key, value) VALUES ('epoch', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(randomUUID());
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function insertRows(db: DatabaseSync, table: TableName, rows: ImportResult["rows"][TableName]): void {
  if (rows.length === 0) return;
  // Table and column names come from our own code, never from the file.
  const columns = Object.keys(rows[0]!);
  const statement = db.prepare(
    `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
  );
  for (const row of rows) statement.run(...columns.map((c) => row[c] ?? null));
}
