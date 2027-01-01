/**
 * Supprimer un foyer recensé, par exemple saisi en double : le foyer et ses lignes
 * seulement. Les fiches, les événements (CENS, OCCU, RESI), les citations, la source
 * et ses images restent. Un foyer plus récent qui l'avait pour « recensement
 * précédent » perd ce lien. Tout s'annule depuis l'historique.
 */
import type { DatabaseSync } from "node:sqlite";
import { deleteRow, exists, updateRow } from "../tree/write.ts";
import { householdOf, memberName, readHouseholds } from "./households.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

/** Le foyer part aussi avec sa source (routes/sources.ts). */
export function deleteHousehold(db: DatabaseSync, id: string): boolean {
  if (!exists(db, "census_households", id)) return false;
  for (const l of db.prepare("SELECT id FROM census_lines WHERE household_id = ? AND deleted_at IS NULL ORDER BY position").all(id)) deleteRow(db, "census_lines", String(l.id));
  for (const h of db.prepare("SELECT id FROM census_households WHERE previous_id = ? AND deleted_at IS NULL").all(id)) updateRow(db, "census_households", String(h.id), { previous_id: null });
  return deleteRow(db, "census_households", id);
}

/** Ce que montre la confirmation avant de supprimer un foyer ; null s'il n'existe pas (ou plus). */
export function householdRemoval(db: DatabaseSync, id: string) {
  if (!exists(db, "census_households", id)) return null;
  const h = householdOf(readHouseholds(db), `h:${id}`);
  const row = db
    .prepare(
      `SELECT h.date_gedcom, h.place_detail, s.id AS source_id, s.title, s.call_number, s.view,
              (SELECT COUNT(*) FROM media m WHERE m.source_id = s.id AND m.deleted_at IS NULL) AS images
       FROM census_households h LEFT JOIN sources s ON s.id = h.source_id AND s.deleted_at IS NULL WHERE h.id = ?`,
    )
    .get(id) as Row;
  // Les événements qu'aucun autre foyer ne porte : ils resteront affichés comme un recensement saisi fiche par fiche.
  const alone = db
    .prepare(
      `SELECT COUNT(*) AS n FROM census_lines l JOIN events e ON e.id = l.event_id AND e.deleted_at IS NULL
       WHERE l.household_id = ?1 AND l.deleted_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM census_lines o JOIN census_households x ON x.id = o.household_id AND x.deleted_at IS NULL
                         WHERE o.event_id = l.event_id AND o.household_id <> ?1 AND o.deleted_at IS NULL)`,
    )
    .get(id) as Row;
  return {
    id,
    date: String(row.date_gedcom),
    place: h?.place ?? null,
    placeDetail: str(row.place_detail),
    members: (h?.members ?? []).map((m) => ({ name: memberName(m), age: m.age, relation: m.relation })),
    source: row.source_id ? { id: String(row.source_id), title: String(row.title), callNumber: str(row.call_number), view: str(row.view), images: Number(row.images) } : null,
    eventsLeftAlone: Number(alone.n),
  };
}
