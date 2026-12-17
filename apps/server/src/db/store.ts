/**
 * Holds the open database. Routes read `store.db` on every request instead of
 * keeping their own reference, so that a restore can swap the database file
 * while the server keeps running.
 */
import { rmSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./database.ts";

export class Store {
  #db: DatabaseSync;
  readonly file: string;

  constructor(file: string) {
    this.file = file;
    this.#db = openDatabase(file);
  }

  get db(): DatabaseSync {
    return this.#db;
  }

  /**
   * Closes the database, lets `replace` put another file in its place, then
   * reopens it (applying migrations, so an older backup is brought up to date).
   */
  swap(replace: (file: string) => void): void {
    if (this.file === ":memory:") throw new Error("An in-memory database cannot be replaced");
    this.#db.close();
    try {
      // WAL side files belong to the old database: they must not be replayed on the new one.
      rmSync(`${this.file}-wal`, { force: true });
      rmSync(`${this.file}-shm`, { force: true });
      replace(this.file);
    } finally {
      this.#db = openDatabase(this.file);
    }
  }

  close(): void {
    this.#db.close();
  }
}
