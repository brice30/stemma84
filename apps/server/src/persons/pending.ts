/** Open research and corrections of the persons: the badge ("pastille") of the list, the record and, later, the tree. */
import type { DatabaseSync } from "node:sqlite";

/**
 * Research tasks and corrections still open (to do or in progress) of each
 * person: their own, those of their couples, and those of their events.
 */
export function pendingByPerson(db: DatabaseSync, personId?: string): Map<string, { research: number; corrections: number }> {
  const result = new Map<string, { research: number; corrections: number }>();
  // Owner of a task: the person, the partners of the couple, or the owners of the event.
  const owners = (table: string) => `
    SELECT x.person_id AS pid FROM ${table} x WHERE x.person_id IS NOT NULL AND x.status IN ('todo', 'in_progress') AND x.deleted_at IS NULL
    UNION ALL SELECT f.partner1_id FROM ${table} x JOIN families f ON f.id = x.family_id WHERE x.status IN ('todo', 'in_progress') AND x.deleted_at IS NULL AND f.partner1_id IS NOT NULL
    UNION ALL SELECT f.partner2_id FROM ${table} x JOIN families f ON f.id = x.family_id WHERE x.status IN ('todo', 'in_progress') AND x.deleted_at IS NULL AND f.partner2_id IS NOT NULL`;
  const eventOwners = `
    UNION ALL SELECT e.person_id FROM corrections x JOIN events e ON e.id = x.event_id WHERE x.status IN ('todo', 'in_progress') AND x.deleted_at IS NULL AND e.person_id IS NOT NULL AND x.person_id IS NULL
    UNION ALL SELECT f.partner1_id FROM corrections x JOIN events e ON e.id = x.event_id JOIN families f ON f.id = e.family_id WHERE x.status IN ('todo', 'in_progress') AND x.deleted_at IS NULL AND x.family_id IS NULL AND f.partner1_id IS NOT NULL
    UNION ALL SELECT f.partner2_id FROM corrections x JOIN events e ON e.id = x.event_id JOIN families f ON f.id = e.family_id WHERE x.status IN ('todo', 'in_progress') AND x.deleted_at IS NULL AND x.family_id IS NULL AND f.partner2_id IS NOT NULL`;
  const filter = personId ? "WHERE pid = ?" : "";
  const params = personId ? [personId] : [];
  for (const [kind, sql] of [
    ["research", owners("research_tasks")],
    ["corrections", owners("corrections") + eventOwners],
  ] as const) {
    for (const row of db.prepare(`SELECT pid, COUNT(*) AS n FROM (${sql}) ${filter} GROUP BY pid`).all(...params)) {
      const entry = result.get(String(row.pid)) ?? { research: 0, corrections: 0 };
      entry[kind] = Number(row.n);
      result.set(String(row.pid), entry);
    }
  }
  return result;
}
