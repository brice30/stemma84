/**
 * Contexte historique d'une personne ou de l'arbre : le catalogue des grands
 * faits (core/history.ts) et les faits locaux de l'utilisateur (local_facts),
 * réduits à ce qui s'est passé là où il y a des événements.
 *
 * Un fait local d'une commune ne concerne que ceux qui y ont un événement ;
 * d'un département, ceux qui y ont vécu ; sans lieu, tout le monde.
 */
import type { DatabaseSync } from "node:sqlite";
import { factConcerns, fold, HISTORY, type HistoryArea, type HistoryFact } from "@stemma84/core";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export interface LocalFact extends HistoryFact {
  commune: string | null;
  isPrivate: boolean;
}

export function localFacts(db: DatabaseSync): LocalFact[] {
  return (db.prepare("SELECT * FROM local_facts WHERE deleted_at IS NULL ORDER BY date_sort, title").all() as Row[]).map((r) => {
    const text = { title: String(r.title), text: str(r.description) ?? "" };
    const department = str(r.department_code);
    const commune = str(r.commune);
    return {
      id: String(r.id),
      category: "local",
      date: String(r.date_gedcom),
      end: str(r.end_gedcom),
      sort: String(r.date_sort),
      endSort: str(r.end_sort),
      major: true,
      fr: text,
      en: text,
      source: str(r.source),
      url: str(r.url),
      place: commune ? (department ? `${commune} (${department})` : commune) : department,
      departments: department ? [department] : [],
      world: false,
      commune,
      isPrivate: r.is_private === 1,
    };
  });
}

const area = (rows: Row[]): HistoryArea => ({
  departments: new Set(rows.map((r) => str(r.department_code)).filter((d): d is string => d !== null)),
  communes: new Set(rows.map((r) => fold(String(r.name)).trim())),
  // Sans aucun lieu, on ne sait pas : l'histoire de France reste montrée.
  abroad: rows.length > 0 && rows.every((r) => !["france", ""].includes(fold(String(r.country ?? "")).trim()) && !r.department_code),
});

const PLACE = "SELECT DISTINCT p.name, p.department_code, p.country FROM events e JOIN places p ON p.id = e.place_id";

/** Les lieux de tout l'arbre. */
export const treeArea = (db: DatabaseSync): HistoryArea => area(db.prepare(`${PLACE} WHERE e.deleted_at IS NULL`).all() as Row[]);

/** Les lieux de ces personnes : leurs événements et ceux de leurs unions. */
export function peopleArea(db: DatabaseSync, ids: Iterable<string>): HistoryArea {
  return area(
    db
      .prepare(
        `WITH ids AS (SELECT value AS id FROM json_each(?))
         ${PLACE} WHERE e.deleted_at IS NULL AND (e.person_id IN (SELECT id FROM ids)
           OR e.family_id IN (SELECT id FROM families WHERE deleted_at IS NULL AND (partner1_id IN (SELECT id FROM ids) OR partner2_id IN (SELECT id FROM ids))))`,
      )
      .all(JSON.stringify([...ids])) as Row[],
  );
}

/** Un seul lieu. */
export const placeArea = (db: DatabaseSync, id: string): HistoryArea => area(db.prepare("SELECT name, department_code, country FROM places WHERE id = ?").all(id) as Row[]);

/** Les faits de ces lieux, du plus ancien au plus récent. */
export function historyOf(where: HistoryArea, local: LocalFact[]): HistoryFact[] {
  return [...HISTORY.filter((f) => factConcerns(f, where)), ...local.filter((f) => factConcerns(f, where, f.commune ? fold(f.commune).trim() : null))].sort((a, b) => a.sort.localeCompare(b.sort));
}
