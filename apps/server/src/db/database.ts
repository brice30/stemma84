/**
 * Opening the SQLite database and applying migrations.
 *
 * We use `node:sqlite`, built into Node.js, rather than a native npm module:
 * nothing to compile, which keeps the Docker image and the Windows desktop
 * build simple. The same database file format is used on the server and in
 * the desktop app (offline mode).
 *
 * Migrations are plain SQL files in ./migrations, applied once each, in the
 * order of their file names (001_..., 002_...). Never edit a migration that
 * has been released: add a new one.
 */
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

// L'application Windows embarque le serveur en un seul fichier : elle donne le dossier des migrations.
const MIGRATIONS_DIR = process.env.STEMMA_MIGRATIONS_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");

/** Opens (and creates if needed) the database file, then brings its schema up to date. */
export function openDatabase(file: string): DatabaseSync {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  // WAL lets the web app read while an import writes; foreign keys are off by
  // default in SQLite.
  try {
    db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    migrate(db);
  } catch (error) {
    // Fichier abîmé : le rendre, pour pouvoir le remplacer sans arrêter le serveur.
    db.close();
    throw error;
  }
  return db;
}

/** Names of the migrations this version of the server knows. */
export function knownMigrations(): string[] {
  return readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
}

/** Applies the migrations not yet recorded in the schema_migrations table. */
export function migrate(db: DatabaseSync): string[] {
  db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const applied = new Set(
    db
      .prepare("SELECT name FROM schema_migrations")
      .all()
      .map((row) => String(row.name)),
  );
  const known = knownMigrations();
  const newer = [...applied].filter((name) => !known.includes(name));
  // Une version plus ancienne ne connaît pas ces colonnes ni leurs règles : elle abîmerait l'arbre.
  if (newer.length)
    throw new Error(
      `Cette base vient d'une version plus récente de Stemma84 (${newer.join(", ")}). Installez cette version ou une plus récente, ou remettez la copie du dossier « avant-mise-a-jour ». Rien n'a été modifié.`,
    );
  const pending = known.filter((f) => !applied.has(f));

  for (const name of pending) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, name), "utf8");
    // Each migration is all-or-nothing.
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)").run(
        name,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw new Error(`Migration ${name} failed: ${(error as Error).message}`);
    }
  }
  return pending;
}
