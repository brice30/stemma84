/**
 * Unions vides : un seul conjoint (ou aucun), pas d'enfant, et rien de rattaché.
 * Une seule règle pour la fiche, la suppression d'une union, celle d'une
 * personne, le retrait d'un lien et l'écran Vérifications.
 *
 * Le type d'union (mariés…) ne compte pas : il est rempli d'office à la création.
 */
import type { DatabaseSync } from "node:sqlite";

/** Tables dont une ligne peut être rattachée à une union, en dehors de ses enfants. */
const ATTACHED = ["events", "notes", "citations", "research_tasks", "corrections"];

const PEOPLE = `(SELECT COUNT(*) FROM persons p WHERE p.id IN (f.partner1_id, f.partner2_id) AND p.deleted_at IS NULL)`;
// « NOT IN » d'une liste lue une fois : family_id n'a pas d'index dans toutes ces tables.
const NOTHING_ATTACHED = [
  ...ATTACHED.map((table) => `f.id NOT IN (SELECT family_id FROM ${table} WHERE family_id IS NOT NULL AND deleted_at IS NULL)`),
  "f.id NOT IN (SELECT owner_id FROM gedcom_extras WHERE owner_table = 'families' AND deleted_at IS NULL)",
].join(" AND ");
const EMPTY = `f.deleted_at IS NULL AND ${PEOPLE} < 2
  AND f.id NOT IN (SELECT family_id FROM family_children WHERE deleted_at IS NULL) AND ${NOTHING_ATTACHED}`;

/** Les unions vides de l'arbre. */
export const emptyUnions = (db: DatabaseSync): Set<string> =>
  new Set((db.prepare(`SELECT f.id FROM families f WHERE ${EMPTY}`).all() as { id: string }[]).map((f) => f.id));

/** Cette union est-elle vide ? */
export const isEmptyUnion = (db: DatabaseSync, id: string): boolean => db.prepare(`SELECT 1 FROM families f WHERE f.id = ? AND ${EMPTY}`).get(id) !== undefined;

/** Rien n'est-il rattaché à cette union, sans compter les personnes ? */
export const nothingAttached = (db: DatabaseSync, id: string): boolean => db.prepare(`SELECT 1 FROM families f WHERE f.id = ? AND ${NOTHING_ATTACHED}`).get(id) !== undefined;
