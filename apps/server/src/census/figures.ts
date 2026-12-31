/**
 * Les chiffres des recensements pour le tableau de bord, et les personnes derrière
 * (persons/people-lists.ts) : un chiffre et sa liste viennent des mêmes règles.
 *
 * Un ancêtre est attendu à un recensement français s'il était né, et pas encore mort
 * (sans décès connu : 90 ans au plus), comme dans missingCensuses. Sans naissance
 * connue, il n'est pas attendu ; il compte quand même s'il a été trouvé.
 */
import type { DatabaseSync } from "node:sqlite";
import { expectedCensusYears, lifeYears, readHouseholds, type Household } from "./households.ts";
import { within, type Period } from "../persons/tree-figures.ts";

type Row = Record<string, unknown>;

export interface CensusYear {
  year: number;
  households: number;
  /** Personnes différentes qui ont une fiche. */
  people: number;
  /** Ancêtres trouvés dans ce recensement, et ceux qui devraient y être. */
  found: number;
  missing: number;
}

const peopleOf = (list: Household[]) => new Set(list.flatMap((h) => h.members.map((m) => m.personId)).filter((id): id is string => id !== null));

/** Année par année, les ancêtres trouvés et ceux qui manquent, avec leur âge. */
export function ancestorCensuses(db: DatabaseSync, ancestorIds: Iterable<string>, list: Household[] = readHouseholds(db)) {
  const found = new Map<number, Set<string>>();
  for (const h of list) for (const id of peopleOf([h])) found.set(h.year, (found.get(h.year) ?? new Set()).add(id));
  const events = db.prepare("SELECT type, date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL AND date_gedcom IS NOT NULL");
  const years = new Map<number, { found: string[]; missing: { id: string; age: number }[] }>();
  const at = (year: number) => years.get(year) ?? years.set(year, { found: [], missing: [] }).get(year)!;
  for (const id of new Set(ancestorIds)) {
    for (const [year, people] of found) if (people.has(id)) at(year).found.push(id);
    const { birth, death } = lifeYears(events.all(id) as Row[]);
    if (birth === null) continue;
    for (const year of expectedCensusYears(birth, death)) if (!found.get(year)?.has(id)) at(year).missing.push({ id, age: year - birth });
  }
  return years;
}

export function censusFigures(db: DatabaseSync, ancestorIds: string[], period: Period) {
  const bounded = period.from !== null || period.to !== null;
  const list = readHouseholds(db);
  const kept = list.filter((h) => !bounded || within(period, h.year));
  const ancestors = ancestorCensuses(db, ancestorIds, list);
  const years: CensusYear[] = [...new Set([...kept.map((h) => h.year), ...ancestors.keys()])]
    .filter((y) => !bounded || within(period, y))
    .sort((a, b) => a - b)
    .map((year) => {
      const households = kept.filter((h) => h.year === year);
      const a = ancestors.get(year);
      return { year, households: households.length, people: peopleOf(households).size, found: a?.found.length ?? 0, missing: a?.missing.length ?? 0 };
    });
  return { households: kept.length, people: peopleOf(kept).size, toEnter: censusesToEnter(db), years };
}

/** Actes de recensement rangés dans l'arbre, dont le foyer n'est pas saisi (écran Recensements). */
function censusesToEnter(db: DatabaseSync): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM sources s WHERE s.kind = 'census' AND s.deleted_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM census_households h WHERE h.source_id = s.id AND h.deleted_at IS NULL)`,
    )
    .get() as Row;
  return Number(row.n);
}
