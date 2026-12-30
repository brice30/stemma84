/**
 * Ce que l'arbre a appris d'une personne depuis une date : ses noms, ses
 * événements, ses proches et les leurs, les actes qui les citent, ses notes.
 * Sert au journal des recherches de l'IA : une recherche sans résultat ne se
 * refait que si quelque chose de nouveau la rend utile.
 */
import type { DatabaseSync } from "node:sqlite";

export interface News {
  kind: "name" | "event" | "relative" | "source" | "note";
  /** Ajouté depuis, ou seulement modifié. */
  added: boolean;
  /** De qui il s'agit (la personne ou un proche) ; null pour un couple ou un acte. */
  person: string | null;
  /** Type de l'événement (BIRT, MARR…), titre de l'acte ou de la note. */
  label: string | null;
  date: string | null;
}

/** Au-delà, le détail n'aide plus : la fiche se relit. */
const MOST = 20;

const NEAR = `
  WITH fam(id) AS (
    SELECT id FROM families WHERE (partner1_id = :p OR partner2_id = :p) AND deleted_at IS NULL
    UNION SELECT family_id FROM family_children WHERE child_id = :p AND deleted_at IS NULL
  ), near(id) AS (
    SELECT :p
    UNION SELECT partner1_id FROM families WHERE id IN (SELECT id FROM fam) AND partner1_id IS NOT NULL
    UNION SELECT partner2_id FROM families WHERE id IN (SELECT id FROM fam) AND partner2_id IS NOT NULL
    UNION SELECT child_id FROM family_children WHERE family_id IN (SELECT id FROM fam) AND deleted_at IS NULL
  ), ev(id) AS (
    SELECT id FROM events WHERE deleted_at IS NULL AND (person_id IN (SELECT id FROM near) OR family_id IN (SELECT id FROM fam))
  )`;
const nameOf = (column: string) =>
  `(SELECT trim(coalesce(surname, '') || ' ' || coalesce(given, '')) FROM person_names WHERE person_id = ${column} AND position = 0 AND deleted_at IS NULL)`;

export function newsSince(db: DatabaseSync, personId: string, since: string): { total: number; items: News[] } {
  const rows = db
    .prepare(
      `${NEAR}
       SELECT 'relative' AS kind, 1 AS added, ${nameOf("c.child_id")} AS person, NULL AS label, NULL AS date, c.created_at AS at
         FROM family_children c JOIN persons p ON p.id = c.child_id AND p.deleted_at IS NULL WHERE c.family_id IN (SELECT id FROM fam) AND c.child_id <> :p AND c.deleted_at IS NULL AND c.created_at > :since
       UNION ALL
       SELECT 'relative', 1, ${nameOf("p.id")}, NULL, NULL, f.updated_at
         FROM families f JOIN persons p ON p.id IN (f.partner1_id, f.partner2_id) AND p.id <> :p AND p.deleted_at IS NULL
         WHERE f.id IN (SELECT id FROM fam) AND (f.created_at > :since OR p.created_at > :since)
       UNION ALL
       SELECT 'relative', 1, ${nameOf("p.id")}, NULL, NULL, c.created_at
         FROM family_children c JOIN families f ON f.id = c.family_id JOIN persons p ON p.id IN (f.partner1_id, f.partner2_id) AND p.deleted_at IS NULL
         WHERE c.child_id = :p AND c.deleted_at IS NULL AND c.created_at > :since AND f.created_at <= :since AND p.created_at <= :since
       UNION ALL
       SELECT 'name', n.created_at > :since, trim(coalesce(n.surname, '') || ' ' || coalesce(n.given, '')), NULL, NULL, n.updated_at
         FROM person_names n WHERE n.person_id = :p AND n.deleted_at IS NULL AND n.updated_at > :since
       UNION ALL
       SELECT 'event', e.created_at > :since, CASE WHEN e.person_id IS NULL THEN NULL ELSE ${nameOf("e.person_id")} END, e.type, e.date_gedcom, e.updated_at
         FROM events e WHERE e.id IN (SELECT id FROM ev) AND e.updated_at > :since AND (e.date_gedcom IS NOT NULL OR e.place_id IS NOT NULL OR e.details IS NOT NULL OR e.created_at <= :since)
       UNION ALL
       SELECT 'source', MIN(c.created_at) > :since, NULL, s.title, s.document_date_gedcom, MAX(s.updated_at, MAX(c.created_at))
         FROM citations c JOIN sources s ON s.id = c.source_id AND s.deleted_at IS NULL
         WHERE c.deleted_at IS NULL AND (c.event_id IN (SELECT id FROM ev) OR c.person_id = :p OR c.family_id IN (SELECT id FROM fam))
         GROUP BY s.id HAVING MAX(c.created_at) > :since OR s.updated_at > :since
       UNION ALL
       SELECT 'note', n.created_at > :since, NULL, n.title, NULL, n.updated_at
         FROM notes n WHERE n.deleted_at IS NULL AND (n.person_id = :p OR n.family_id IN (SELECT id FROM fam)) AND n.updated_at > :since
       ORDER BY at DESC`,
    )
    .all({ p: personId, since }) as Record<string, string | number | null>[];
  const text = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
  return {
    total: rows.length,
    items: rows.slice(0, MOST).map((r) => ({ kind: r.kind as News["kind"], added: r.added === 1, person: text(r.person), label: text(r.label), date: text(r.date) })),
  };
}
