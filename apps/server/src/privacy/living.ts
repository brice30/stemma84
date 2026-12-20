/**
 * Qui est considéré comme vivant, pour le cacher aux lecteurs (voir reader-view.ts)
 * et pour les anniversaires du tableau de bord.
 *
 * Une personne est tenue pour décédée dès qu'on en a un indice :
 *   - un décès, une inhumation ou une crémation, même sans date ;
 *   - une naissance ou un baptême d'il y a 100 ans ou plus ;
 *   - un événement de l'une de ses unions (mariage, contrat…) d'il y a 80 ans ou plus ;
 *   - la naissance ou le baptême d'un de ses enfants d'il y a 80 ans ou plus.
 * Sans aucun de ces indices, elle est tenue pour vivante, même sans date :
 * dans le doute, on cache.
 */
import type { DatabaseSync } from "node:sqlite";
import { BIRTH, DEATH } from "../persons/record.ts";

/** Années après la naissance au-delà desquelles une personne est tenue pour décédée. */
export const LIVING_YEARS = 100;
/** Années après un mariage ou la naissance d'un enfant au-delà desquelles les parents sont tenus pour décédés. */
export const PARENT_YEARS = 80;

const list = (values: string[]) => values.map((v) => `'${v}'`).join(",");
const year = (alias: string) => `CAST(substr(${alias}.date_sort, 1, 4) AS INTEGER)`;

export function livingPersonIds(db: DatabaseSync, now = new Date()): Set<string> {
  const born = now.getFullYear() - LIVING_YEARS;
  const parent = now.getFullYear() - PARENT_YEARS;
  const rows = db
    .prepare(
      `SELECT p.id FROM persons p WHERE p.deleted_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM events e WHERE e.person_id = p.id AND e.deleted_at IS NULL AND e.type IN (${list(DEATH)}))
         AND NOT EXISTS (SELECT 1 FROM events e WHERE e.person_id = p.id AND e.deleted_at IS NULL AND e.type IN (${list(BIRTH)})
                           AND e.date_sort IS NOT NULL AND ${year("e")} <= ?)
         AND NOT EXISTS (SELECT 1 FROM families f JOIN events e ON e.family_id = f.id AND e.deleted_at IS NULL
                         WHERE f.deleted_at IS NULL AND (f.partner1_id = p.id OR f.partner2_id = p.id)
                           AND e.date_sort IS NOT NULL AND ${year("e")} <= ?)
         AND NOT EXISTS (SELECT 1 FROM families f
                           JOIN family_children c ON c.family_id = f.id AND c.deleted_at IS NULL
                           JOIN events e ON e.person_id = c.child_id AND e.deleted_at IS NULL AND e.type IN (${list(BIRTH)})
                         WHERE f.deleted_at IS NULL AND (f.partner1_id = p.id OR f.partner2_id = p.id)
                           AND e.date_sort IS NOT NULL AND ${year("e")} <= ?)`,
    )
    .all(born, parent, parent) as { id: string }[];
  return new Set(rows.map((r) => String(r.id)));
}
