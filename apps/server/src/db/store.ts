/**
 * Holds the open database. Routes read `store.db` on every request instead of
 * keeping their own reference, so that a restore can swap the database file
 * while the server keeps running.
 *
 * Pendant une requête d'un lecteur, `store.db` est la copie expurgée de la base
 * (voir privacy/reader-view.ts et auth/guard.ts) : les routes n'ont rien à faire
 * pour ne pas lui montrer les personnes vivantes.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./database.ts";
import { deviceOf, setDevice } from "../tree/write.ts";

/** Base à utiliser pendant la requête en cours, quand ce n'est pas la vraie (lecteurs). */
export const requestDatabase = new AsyncLocalStorage<DatabaseSync>();

export class Store {
  #db: DatabaseSync;
  readonly file: string;
  /**
   * Appelé après chaque modification enregistrée par edit(), avec les sources
   * qu'elle a pu toucher (titre, personnes, cote…) : app.ts y renomme leurs images.
   */
  onSourcesChanged?: (ids: Set<string>) => void;

  constructor(file: string) {
    this.file = file;
    this.#db = openDatabase(file);
  }

  get db(): DatabaseSync {
    return requestDatabase.getStore() ?? this.#db;
  }

  /** La vraie base, même pendant une requête de lecteur (comptes, sessions). */
  get realDb(): DatabaseSync {
    return this.#db;
  }

  /**
   * Closes the database, lets `replace` put another file in its place, then
   * reopens it (applying migrations, so an older backup is brought up to date).
   */
  swap(replace: (file: string) => void): void {
    if (this.file === ":memory:") throw new Error("An in-memory database cannot be replaced");
    const device = deviceOf(this.#db);
    this.#db.close();
    try {
      // WAL side files belong to the old database: they must not be replayed on the new one.
      rmSync(`${this.file}-wal`, { force: true });
      rmSync(`${this.file}-shm`, { force: true });
      replace(this.file);
    } finally {
      this.#db = openDatabase(this.file);
      setDevice(device, this.#db);
      // Arbre remplacé d'un bloc : le portable devra le recopier (voir sync/hub.ts).
      this.#db
        .prepare("INSERT INTO sync_meta (key, value) VALUES ('epoch', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .run(randomUUID());
    }
  }

  close(): void {
    this.#db.close();
  }
}
