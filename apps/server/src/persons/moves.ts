/**
 * Ce qui, hors de l'arbre, désigne une personne : l'individu principal des
 * préférences, la personne de départ des accès limités à une branche, les
 * messages de la famille et les recherches de l'IA.
 * Une fusion les fait suivre ; la révision le retient (colonne `moves`), et
 * l'annulation remet l'ancienne personne.
 */
import type { DatabaseSync } from "node:sqlite";

export interface Move {
  kind: "root" | "branch" | "contribution" | "search";
  /** Le compte ou le lien (branch). */
  user?: string;
  /** Le message (contribution). */
  message?: string;
  /** La recherche de l'IA (search). */
  search?: string;
  from: string;
  to: string;
}

/** Applique ces changements, là où l'ancienne personne est encore désignée, et les note dans la révision. */
export function moveAccess(db: DatabaseSync, moves: Move[], revisionId: string | null): void {
  const now = new Date().toISOString();
  const done = moves.filter((m) =>
    m.kind === "branch"
      ? db.prepare("UPDATE users SET branch_person_id = ?, updated_at = ? WHERE id = ? AND branch_person_id = ?").run(m.to, now, m.user!, m.from).changes > 0
      : m.kind === "contribution"
        ? db.prepare("UPDATE contributions SET person_id = ? WHERE id = ? AND person_id = ?").run(m.to, m.message!, m.from).changes > 0
      : m.kind === "search"
        ? db.prepare("UPDATE ai_searches SET person_id = ? WHERE id = ? AND person_id = ?").run(m.to, m.search!, m.from).changes > 0
        : db
          .prepare("UPDATE preferences SET value = json_set(value, '$.general.rootPersonId', ?), updated_at = ? WHERE id = 1 AND json_extract(value, '$.general.rootPersonId') = ?")
          .run(m.to, now, m.from).changes > 0,
  );
  if (done.length && revisionId) db.prepare("UPDATE revisions SET moves = ? WHERE id = ?").run(JSON.stringify(done), revisionId);
}

/** Défait ceux d'une révision, au profit de celle qui l'annule. */
export function undoMoves(db: DatabaseSync, undone: string, revisionId: string): void {
  const row = db.prepare("SELECT moves FROM revisions WHERE id = ?").get(undone) as { moves: string | null } | undefined;
  if (!row?.moves) return;
  moveAccess(db, (JSON.parse(row.moves) as Move[]).map((m) => ({ ...m, from: m.to, to: m.from })), revisionId);
}
