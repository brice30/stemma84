/**
 * Les actes avec image d'une personne, pour le bouton « Documents » de sa fiche.
 *
 * Tout part de son identifiant et suit les liens déjà enregistrés, jamais les
 * noms (deux homonymes ne se mélangent pas) : sources citées par elle, ses
 * événements et ses unions ; actes où elle est nommée (témoin, parrain…),
 * actes notariés et recensements où une ligne porte sa fiche.
 * Une source trouvée par plusieurs chemins n'est donnée qu'une fois.
 */
import type { DatabaseSync } from "node:sqlite";
import { actType } from "../sources/titles.ts";

export interface PersonDocument {
  sourceId: string;
  title: string;
  transcription: string | null;
  /** Type d'acte (BIRT, MARR, PRESS…), sinon « kind: » et le genre de la source (kind:notarial). */
  type: string;
  images: { id: string; fileName: string; mimeType: string }[];
}

/** Sources liées à la personne ?1, avec la date de l'événement qui y mène. */
const LINKED = `
  WITH unions AS (SELECT id FROM families WHERE (partner1_id = ?1 OR partner2_id = ?1) AND deleted_at IS NULL),
  acts AS (
    SELECT id, date_sort FROM events WHERE deleted_at IS NULL AND (person_id = ?1 OR family_id IN (SELECT id FROM unions)
      OR id IN (SELECT event_id FROM event_participants WHERE person_id = ?1 AND deleted_at IS NULL))
  ),
  linked AS (
    SELECT c.source_id, a.date_sort FROM citations c JOIN acts a ON a.id = c.event_id WHERE c.deleted_at IS NULL
    UNION ALL SELECT source_id, NULL FROM citations WHERE deleted_at IS NULL AND (person_id = ?1 OR family_id IN (SELECT id FROM unions))
    UNION ALL SELECT d.source_id, NULL FROM deed_people p JOIN deeds d ON d.id = p.deed_id AND d.deleted_at IS NULL WHERE p.person_id = ?1 AND p.deleted_at IS NULL
    UNION ALL SELECT h.source_id, h.date_sort FROM census_lines l JOIN census_households h ON h.id = l.household_id AND h.deleted_at IS NULL WHERE l.person_id = ?1 AND l.deleted_at IS NULL
  )
  SELECT s.id, s.title, s.kind, s.transcription, COALESCE(s.document_date_sort, MIN(l.date_sort)) AS day
  FROM linked l JOIN sources s ON s.id = l.source_id AND s.deleted_at IS NULL
  WHERE EXISTS (SELECT 1 FROM media m WHERE m.source_id = s.id AND m.deleted_at IS NULL)
  GROUP BY s.id`;

/** Nombre d'actes avec image : ce que montre le bouton. */
export function countDocuments(db: DatabaseSync, personId: string): number {
  return Number(db.prepare(`SELECT COUNT(*) AS n FROM (${LINKED})`).get(personId)!.n);
}

/** Les mêmes actes avec leurs images, par date ; ceux sans date à la fin. */
export function documentsOfPerson(db: DatabaseSync, personId: string): PersonDocument[] {
  const images = db.prepare("SELECT id, path, mime_type FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position, created_at, rowid");
  return db
    .prepare(`${LINKED} ORDER BY day IS NULL, day, s.title, s.id`)
    .all(personId)
    .map((s) => ({
      sourceId: String(s.id),
      title: String(s.title),
      transcription: s.transcription === null ? null : String(s.transcription),
      type: actType(db, String(s.id), String(s.kind)) ?? `kind:${s.kind}`,
      images: images.all(String(s.id)).map((m) => ({ id: String(m.id), fileName: String(m.path).split("/").pop()!, mimeType: String(m.mime_type) })),
    }));
}
