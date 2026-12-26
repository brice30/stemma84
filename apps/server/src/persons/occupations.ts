/**
 * Un métier, un événement : « Menuisier, Cultivateur » dans une même profession
 * devient deux événements. Le premier garde ce qui a été écrit sur l'ensemble (détails,
 * notes) ; les autres reprennent sa date, son lieu et ses sources.
 */
import type { DatabaseSync } from "node:sqlite";
import { fold, splitOccupations } from "@stemma84/core";
import { insertRow, transaction, updateRow, type Values } from "../tree/write.ts";

/** Ce que les autres métiers ne reprennent pas : écrit une seule fois, sur le premier. */
const FIRST_ONLY = ["details", "notes"];
/** Colonnes propres à chaque ligne, données par insertRow. */
const OWN = ["id", "created_at", "updated_at", "version", "deleted_at"];

const copyOf = (row: Values, without: string[], changes: Values): Values => ({
  ...Object.fromEntries(Object.entries(row).filter(([column]) => !OWN.includes(column) && !without.includes(column))),
  ...changes,
});

/** Sépare les métiers d'une profession ; renvoie faux s'il n'y en avait qu'un. */
export function splitOccupationEvent(db: DatabaseSync, id: string): boolean {
  const event = db.prepare("SELECT * FROM events WHERE id = ? AND type = 'OCCU' AND deleted_at IS NULL").get(id) as Values | undefined;
  const found = splitOccupations(event?.label as string | null | undefined);
  if (!event || found.length < 2) return false;
  // Un métier que la personne a déjà, à la même date et au même lieu, n'est pas créé une seconde fois.
  const present = new Set(
    (
      db
        .prepare(
          `SELECT label FROM events WHERE type = 'OCCU' AND deleted_at IS NULL AND id <> ? AND label IS NOT NULL
             AND person_id IS ? AND family_id IS ? AND date_gedcom IS ? AND place_id IS ?`,
        )
        .all(id, event.person_id!, event.family_id!, event.date_gedcom!, event.place_id!) as { label: string }[]
    ).map((e) => fold(e.label).trim()),
  );
  const first = found.find((o) => !present.has(fold(o))) ?? found[0]!;
  updateRow(db, "events", id, { label: first });
  const linked = ["citations", "media_links"].flatMap((table) =>
    (db.prepare(`SELECT * FROM ${table} WHERE event_id = ? AND deleted_at IS NULL ORDER BY created_at`).all(id) as Values[]).map((row) => ({ table, row })),
  );
  for (const label of found) {
    if (label === first || present.has(fold(label))) continue;
    const copy = insertRow(db, "events", copyOf(event, FIRST_ONLY, { label }));
    for (const { table, row } of linked) insertRow(db, table, copyOf(row, [], { event_id: copy }));
  }
  return true;
}

/** Au démarrage : les professions enregistrées avant la 0.28.1 ; renvoie combien ont été séparées. */
export function splitStoredOccupations(db: DatabaseSync): number {
  const several = (db.prepare("SELECT id, label FROM events WHERE type = 'OCCU' AND deleted_at IS NULL AND label IS NOT NULL").all() as { id: string; label: string }[]).filter(
    (e) => splitOccupations(e.label).length > 1,
  );
  if (!several.length) return 0;
  return transaction(db, () => several.filter((e) => splitOccupationEvent(db, e.id)).length);
}
