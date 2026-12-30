/**
 * Une saisie envoyée deux fois (la réponse s'est perdue dans une coupure, on clique
 * à nouveau) ne s'enregistre qu'une fois : la seconde reçoit la réponse de la première.
 *
 * Il faut le même compte, le même contenu exactement, et un arbre qui n'a pas changé
 * depuis : annuler puis recommencer enregistre bien une nouvelle fois.
 */
import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { lastChangeSeq } from "../sources/titles.ts";

export class RepeatedEntries {
  #last = new Map<string, { hash: string; seq: number; epoch: string; result: unknown }>();

  static hash(body: Record<string, unknown>): string {
    // L'empreinte de l'aperçu change dès que l'arbre contient la première saisie.
    const { fingerprint: _, ...content } = body;
    return createHash("sha256").update(JSON.stringify(content)).digest("hex");
  }
  #epoch(db: DatabaseSync): string {
    return String(db.prepare("SELECT value FROM sync_meta WHERE key = 'epoch'").get()?.value ?? "");
  }
  /** La réponse déjà donnée à cette même saisie, ou undefined. */
  find(db: DatabaseSync, userId: string, hash: string): unknown {
    const last = this.#last.get(userId);
    return last && last.hash === hash && last.seq === lastChangeSeq(db) && last.epoch === this.#epoch(db) ? last.result : undefined;
  }
  keep(db: DatabaseSync, userId: string, hash: string, result: unknown): void {
    this.#last.set(userId, { hash, seq: lastChangeSeq(db), epoch: this.#epoch(db), result });
  }
}
