/**
 * Les personnes derrière un chiffre du tableau de bord : un clic sur « Claude,
 * 12 » ouvre la liste des 12 Claude, un clic sur la 5e génération les ancêtres de
 * cette génération (GET /api/dashboard/people?kind=…&value=…&from=&to=).
 *
 * Chaque ligne porte ce qui l'a fait retenir (numéro Sosa, événement, âge,
 * conjoint…), que l'écran écrit sous le nom. Les règles de comptage sont celles
 * du tableau de bord (tree-figures.ts), pour que la liste corresponde au chiffre.
 *
 *   generation   value : 1, 2, 3… ou « all » (tous les ancêtres)
 *   surname, given, occupation   value : le nom, le premier prénom, la profession
 *   anyGiven     value : un prénom, à n'importe quelle place
 *   maleGiven, femaleGiven   le même, chez les hommes ou chez les femmes
 *   sex          value : M, F, U
 *   recent, living
 *   event        value : BIRT, BAPM, DEAT, BURI
 *   union        value : all, married, pacs, free, other (les deux conjoints)
 *   origin       value : la région (ou le pays) de naissance d'un ancêtre
 *   unsourced    value : la génération, pour ses actes sans source
 *   unionAge     value : M, F
 *   spouseGap    value : all, man, woman (l'aîné des deux)
 *   births       value : all, boys, girls, mixed, unknown, father, mother, own,
 *                other, repeated ou un demi-siècle (« 1800 », « undated »)
 *   siblings     value : l'identifiant du couple, pour ses enfants
 *   census       value : all ou une année ; les personnes recensées
 *   censusFound, censusMissing   value : une année ; les ancêtres trouvés dans ce
 *                recensement, ou ceux qui devraient y être (census/figures.ts)
 */
import type { DatabaseSync } from "node:sqlite";
import { fold } from "@stemma84/core";
import { ancestorCensuses } from "../census/figures.ts";
import { readHouseholds } from "../census/households.ts";
import { livingPersonIds } from "../privacy/living.ts";
import { describeBirths, multipleBirths } from "./births.ts";
import { words } from "./rare-names.ts";
import { ancestorActs, ancestorOrigins, ancestry, firstUnionAges, FIRST_GIVEN, FREE_UNION, inList, PACS, periodSql, recentSince, siblingGroups, spouseGaps, UNION_EVENT, within, yearOf, type Period } from "./tree-figures.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

/** Ce qui a fait retenir une personne ; l'écran en fait une ligne sous son nom. */
export interface ListedPerson {
  id: string;
  sosa?: number;
  /** Places occupées dans la génération, si plus d'une (implexe). */
  times?: number;
  events?: { type: string; label: string | null; year: number | null; place: string | null }[];
  age?: number;
  /** Âge au recensement où on cherche la personne. */
  censusAge?: number;
  /** Année de l'union. */
  unionYear?: number;
  /** Années d'écart avec le conjoint, toujours positif ; `elder` : la personne est l'aînée. */
  gap?: number;
  elder?: boolean;
  /** Conjoint, ou frères et sœurs nés ensemble. */
  withIds?: string[];
}
export interface PeopleList {
  /** « list » : l'ordre de la liste a un sens (Sosa, couples, jumeaux) ; « name » : ordre alphabétique. */
  order: "name" | "list";
  people: ListedPerson[];
  /** Places trouvées sur les places possibles d'une génération. */
  places?: { found: number; possible: number };
}
interface Query {
  kind: string;
  value: string;
  period: Period;
  rootId: string | null;
  living: boolean;
}

const EVENTS: Record<string, string[]> = { BIRT: ["BIRT"], BAPM: ["BAPM", "CHR"], DEAT: ["DEAT"], BURI: ["BURI", "CREM"] };
const NAMES = "FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL WHERE n.position = 0 AND n.deleted_at IS NULL";

/** null : liste inconnue. */
export function peopleList(db: DatabaseSync, { kind, value, period, rootId, living }: Query): PeopleList | null {
  const ids = (sql: string, ...params: (string | number)[]): PeopleList => ({
    order: "name",
    people: (db.prepare(sql).all(...params) as Row[]).map((r) => ({ id: String(r.id) })),
  });
  /** Une ligne par personne, avec tous ses événements retenus. */
  const byEvent = (rows: Row[]): PeopleList => {
    const people = new Map<string, ListedPerson>();
    for (const r of rows) {
      const id = String(r.person_id);
      const p = people.get(id) ?? { id, events: [] };
      p.events!.push({ type: String(r.type), label: str(r.label), year: yearOf(r.date_sort), place: str(r.place) });
      people.set(id, p);
    }
    return { order: "name", people: [...people.values()] };
  };
  const events = (where: string, ...params: (string | number)[]) =>
    byEvent(
      db
        .prepare(
          `SELECT e.person_id, e.type, e.label, e.date_sort, pl.name AS place FROM events e
             JOIN persons p ON p.id = e.person_id AND p.deleted_at IS NULL
             LEFT JOIN places pl ON pl.id = e.place_id AND pl.deleted_at IS NULL
           WHERE e.deleted_at IS NULL AND ${where} ORDER BY e.date_sort IS NULL, e.date_sort`,
        )
        .all(...params) as Row[],
    );

  switch (kind) {
    case "generation": {
      const generations = rootId ? ancestry(db, rootId) : [];
      if (value === "all") {
        // Un ancêtre présent à plusieurs générations n'est cité qu'à la plus proche.
        const people = new Map<string, ListedPerson>();
        for (const g of generations) for (const a of g.ancestors) if (!people.has(a.id)) people.set(a.id, { id: a.id, sosa: a.sosa });
        return { order: "list", people: [...people.values()] };
      }
      if (value === "1") return { order: "list", people: rootId ? [{ id: rootId, sosa: 1 }] : [], places: { found: rootId ? 1 : 0, possible: 1 } };
      const g = generations.find((x) => String(x.generation) === value);
      return {
        order: "list",
        people: (g?.ancestors ?? []).map(({ id, sosa, times }) => ({ id, sosa, ...(times > 1 ? { times } : {}) })),
        ...(g ? { places: { found: g.found, possible: g.theoretical } } : {}),
      };
    }
    case "surname":
      return ids(`SELECT p.id ${NAMES} AND UPPER(n.surname) = ?`, value);
    case "given":
      return ids(`SELECT p.id ${NAMES} AND ${FIRST_GIVEN} = ?`, value);
    case "anyGiven":
    case "maleGiven":
    case "femaleGiven": {
      const sex = kind === "maleGiven" ? " AND p.sex = 'M'" : kind === "femaleGiven" ? " AND p.sex = 'F'" : "";
      const rows = db.prepare(`SELECT p.id, n.given ${NAMES} AND n.given <> ''${sex}`).all() as Row[];
      return { order: "name", people: rows.filter((r) => words(String(r.given)).some((w) => fold(w) === fold(value))).map((r) => ({ id: String(r.id) })) };
    }
    case "sex":
      return ids("SELECT id FROM persons WHERE deleted_at IS NULL AND sex = ?", value);
    case "recent":
      return ids("SELECT id FROM persons WHERE deleted_at IS NULL AND created_at >= ?", recentSince());
    case "living":
      return { order: "name", people: living ? [...livingPersonIds(db)].map((id) => ({ id })) : [] };
    case "occupation":
      return events("e.type = 'OCCU' AND e.label = ?", value);
    case "event": {
      const types = EVENTS[value];
      if (!types) return null;
      const p = periodSql(period);
      return events(`e.type IN (${inList(types)})${p.sql}`, ...types, ...p.params);
    }
    case "union": {
      const having: Record<string, string> = { all: "1", married: "married", pacs: "NOT married AND pacs", free: "NOT married AND NOT pacs AND free", other: "NOT married AND NOT pacs AND NOT free" };
      if (!having[value]) return null;
      const p = periodSql(period);
      const rows = db
        .prepare(
          `SELECT * FROM (SELECT f.partner1_id, f.partner2_id, MIN(e.date_sort) AS sort, MAX(e.type = 'MARR') AS married,
                    MAX(COALESCE(${PACS("e")}, 0)) AS pacs, MAX(COALESCE(${FREE_UNION("e")}, 0)) AS free
                  FROM events e JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL
                  WHERE e.deleted_at IS NULL AND ${UNION_EVENT("e")}${p.sql} GROUP BY f.id)
           WHERE ${having[value]} ORDER BY sort IS NULL, sort`,
        )
        .all(...p.params) as Row[];
      return couples(rows.map((r) => ({ a: str(r.partner1_id), b: str(r.partner2_id), year: yearOf(r.sort) })));
    }
    case "origin": {
      if (!rootId) return { order: "list", people: [] };
      const origin = ancestorOrigins(db);
      const bounded = period.from !== null || period.to !== null;
      const all = peopleList(db, { kind: "generation", value: "all", period, rootId, living })!.people;
      return {
        order: "list",
        people: all.flatMap((a) => {
          const o = origin(a.id);
          if (o.region !== value || (bounded && !within(period, o.year))) return [];
          return [{ ...a, events: [{ type: "BIRT", label: null, year: o.year, place: o.place }] }];
        }),
      };
    }
    case "unsourced": {
      const generation = peopleList(db, { kind: "generation", value, period, rootId, living })!.people;
      const acts = ancestorActs(db, generation.map((a) => a.id)).filter((x) => !x.sourced);
      return {
        order: "list",
        people: generation.flatMap((a) => {
          const own = acts.filter((x) => x.people.includes(a.id));
          return own.length ? [{ ...a, events: own.map(({ type, year, place }) => ({ type, label: null, year, place })) }] : [];
        }),
      };
    }
    case "unionAge":
      return {
        order: "list",
        people: firstUnionAges(db)
          .filter((r) => r.sex === value && within(period, r.year))
          .sort((a, b) => a.age - b.age || a.year - b.year)
          .map((r) => ({ id: r.id, age: r.age, unionYear: r.year })),
      };
    case "spouseGap": {
      if (!["all", "man", "woman"].includes(value)) return null;
      const list = spouseGaps(db)
        .filter((c) => within(period, c.year) && (value === "all" || (value === "man" ? c.gap > 0 : c.gap < 0)))
        .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap) || a.year - b.year);
      return couples(list.map((c) => ({ a: c.man, b: c.woman, year: c.year, gap: c.gap })));
    }
    case "births": {
      const all = describeBirths(db, multipleBirths(db), rootId);
      const times = new Map<string, number>();
      for (const d of all) times.set(d.couple, (times.get(d.couple) ?? 0) + 1);
      const kept = all
        .filter((d) => value === "all" || value === d.sexes || value === d.branch || (value === "repeated" && times.get(d.couple)! > 1) || value === (d.from === null ? "undated" : String(d.from)))
        .sort((a, b) => (a.from ?? 9999) - (b.from ?? 9999) || a.couple.localeCompare(b.couple));
      return { order: "list", people: kept.flatMap(({ birth }) => birth.members.map((id) => ({ id, withIds: birth.members.filter((x) => x !== id) }))) };
    }
    case "siblings":
      return {
        order: "list",
        people: (siblingGroups(db, value)[0]?.children ?? []).map((c) => ({ id: c.id, events: c.year === null ? [] : [{ type: "BIRT", label: null, year: c.year, place: null }] })),
      };
    case "census": {
      const bounded = period.from !== null || period.to !== null;
      const people = new Map<string, ListedPerson>();
      for (const h of readHouseholds(db)) {
        if (value === "all" ? bounded && !within(period, h.year) : String(h.year) !== value) continue;
        for (const id of new Set(h.members.map((m) => m.personId))) {
          if (!id) continue;
          const p = people.get(id) ?? { id, events: [] };
          p.events!.push({ type: "CENS", label: null, year: h.year, place: h.place });
          people.set(id, p);
        }
      }
      return { order: "name", people: [...people.values()] };
    }
    case "censusFound":
    case "censusMissing": {
      const all = peopleList(db, { kind: "generation", value: "all", period, rootId, living })!.people;
      const year = ancestorCensuses(db, all.map((a) => a.id)).get(Number(value));
      const found = new Set(year?.found);
      const ages = new Map(year?.missing.map((m) => [m.id, m.age]));
      return {
        order: "list",
        people: kind === "censusFound" ? all.filter((a) => found.has(a.id)) : all.filter((a) => ages.has(a.id)).map((a) => ({ ...a, censusAge: ages.get(a.id)! })),
      };
    }
    default:
      return null;
  }
}

/** Les deux conjoints l'un sous l'autre ; quelqu'un qui s'est uni deux fois revient à chaque union. */
function couples(list: { a: string | null; b: string | null; year: number | null; gap?: number }[]): PeopleList {
  return {
    order: "list",
    people: list.flatMap(({ a, b, year, gap }) =>
      [a, b].flatMap((id, i) => {
        if (!id) return [];
        const other = i === 0 ? b : a;
        return [
          {
            id,
            ...(other ? { withIds: [other] } : {}),
            ...(year !== null ? { unionYear: year } : {}),
            ...(gap !== undefined ? { gap: Math.abs(gap), elder: i === 0 ? gap > 0 : gap < 0 } : {}),
          },
        ];
      }),
    ),
  };
}
