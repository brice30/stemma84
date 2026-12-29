/**
 * Chiffres du tableau de bord partagés avec les listes de personnes qui sont
 * derrière (people-lists.ts) : un chiffre et sa liste viennent des mêmes règles.
 */
import type { DatabaseSync } from "node:sqlite";
import { regionOfDepartment } from "@stemma84/core";
import { couple, parentFamily } from "../routes/tree.ts";
import { BIRTH } from "./record.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
/** « Récent » : ajouté depuis moins de 30 jours. */
export const recentSince = (now = new Date()) => new Date(now.getTime() - 30 * 24 * 3600_000).toISOString();
/** Premier prénom d'une fiche (alias n : person_names). */
export const FIRST_GIVEN = "CASE WHEN instr(n.given, ' ') > 0 THEN substr(n.given, 1, instr(n.given, ' ') - 1) ELSE n.given END";
/** Actes comptés pour « non sourcés » : naissance, baptême, mariage, décès, inhumation. */
export const ACTS = ["BIRT", "CHR", "BAPM", "MARR", "DEAT", "BURI"];

export const inList = (list: string[]) => list.map(() => "?").join(",");
/**
 * Ce qui fait compter un couple parmi les unions (tuile, âge à la première
 * union, écart entre conjoints) : un mariage, un PACS ou une union libre, même
 * sans source ; et tout autre événement du couple daté et sourcé, quel que soit
 * son type ou son libellé, sauf ce qui dit la fin du couple (divorce,
 * séparation). PACS et union libre n'ont pas de balise GEDCOM : ce sont des
 * événements « EVEN » dont le type (TYPE PACS chez Heredis) donne le libellé.
 */
export const PACS = (e: string) => `(${e}.type = 'EVEN' AND (lower(${e}.label) LIKE '%pacs%' OR lower(${e}.label) LIKE '%pacte civil%'))`;
export const FREE_UNION = (e: string) => `(${e}.type = 'EVEN' AND (lower(${e}.label) LIKE '%union libre%' OR lower(${e}.label) LIKE '%concubinage%'))`;
const ENDING = (e: string) =>
  `(${e}.type IN ('DIV', 'DIVF', 'ANUL') OR lower(COALESCE(${e}.label, '')) LIKE '%divorce%' OR lower(COALESCE(${e}.label, '')) LIKE '%paration%' OR lower(COALESCE(${e}.label, '')) LIKE '%dissolution%')`;
const SOURCED = (e: string) => `EXISTS (SELECT 1 FROM citations uc JOIN sources us ON us.id = uc.source_id AND us.deleted_at IS NULL WHERE uc.event_id = ${e}.id AND uc.deleted_at IS NULL)`;
export const UNION_EVENT = (e: string) =>
  `(NOT ${ENDING(e)} AND (${e}.type = 'MARR' OR ${PACS(e)} OR ${FREE_UNION(e)} OR (${e}.date_sort IS NOT NULL AND ${SOURCED(e)})))`;
export const yearOf = (sort: unknown) => {
  const y = Number(String(sort ?? "").slice(0, 4));
  return Number.isFinite(y) && y > 0 ? y : null;
};

/** Années de la période choisie ; null : pas de limite de ce côté. */
export interface Period {
  from: number | null;
  to: number | null;
}
const yearParam = (v: unknown) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isInteger(n) && n >= 1 && n <= 3000 ? n : null;
};
export const within = (period: Period, y: number | null) => y !== null && (period.from === null || y >= period.from) && (period.to === null || y <= period.to);
/** Période demandée (?from=&to=), remise dans l'ordre. */
export function readPeriod(query: { from?: string; to?: string }): Period {
  const p: Period = { from: yearParam(query.from), to: yearParam(query.to) };
  if (p.from !== null && p.to !== null && p.from > p.to) [p.from, p.to] = [p.to, p.from];
  return p;
}
/** Morceau de requête qui garde les événements datés dans la période (colonne date_sort de `alias`). */
export function periodSql(period: Period, alias = "e"): { sql: string; params: number[] } {
  const parts: string[] = [];
  const params: number[] = [];
  const year = `CAST(substr(${alias}.date_sort, 1, 4) AS INTEGER)`;
  if (period.from !== null) {
    parts.push(`${alias}.date_sort IS NOT NULL AND ${year} >= ?`);
    params.push(period.from);
  }
  if (period.to !== null) {
    parts.push(`${alias}.date_sort IS NOT NULL AND ${year} <= ?`);
    params.push(period.to);
  }
  return { sql: parts.map((x) => ` AND ${x}`).join(""), params };
}


/**
 * Ascendants génération par génération : `found` compte chaque place de
 * l'arbre (un ancêtre qui revient deux fois compte deux fois), `distinct` les
 * personnes différentes ; l'écart montre les implexes. `ancestors` : le plus petit
 * numéro Sosa de chacun, et combien de places il occupe à cette génération.
 */
export function ancestry(db: DatabaseSync, rootId: string) {
  const generations: { generation: number; theoretical: number; found: number; distinct: number; ids: string[]; ancestors: { id: string; sosa: number; times: number }[] }[] = [];
  let current = new Map<string, { sosa: number; times: number }>([[rootId, { sosa: 1, times: 1 }]]);
  for (let g = 1; g <= 40 && current.size > 0; g++) {
    const next: typeof current = new Map();
    for (const [id, { sosa, times }] of current) {
      const familyId = parentFamily(db, id);
      if (!familyId) continue;
      const c = couple(db, familyId);
      [c.fatherId, c.motherId].forEach((pid, i) => {
        if (!pid) return;
        const before = next.get(pid);
        const own = sosa * 2 + i;
        next.set(pid, { sosa: Math.min(before?.sosa ?? own, own), times: (before?.times ?? 0) + times });
      });
    }
    if (next.size === 0) break;
    generations.push({
      generation: g + 1,
      theoretical: 2 ** g,
      found: [...next.values()].reduce((n, a) => n + a.times, 0),
      distinct: next.size,
      ids: [...next.keys()],
      ancestors: [...next].map(([id, a]) => ({ id, ...a })).sort((a, b) => a.sosa - b.sosa),
    });
    current = next;
  }
  return generations;
}


/** Âge de chacun à sa première union (voir UNION_EVENT), quand les deux années sont connues. */
export function firstUnionAges(db: DatabaseSync): { id: string; sex: "M" | "F"; year: number; age: number }[] {
  const rows = db
        .prepare(
          `SELECT p.id, p.sex, MIN(e.date_sort) AS married,
                  (SELECT MIN(b.date_sort) FROM events b WHERE b.person_id = p.id AND b.deleted_at IS NULL AND b.type = 'BIRT' AND b.date_sort IS NOT NULL) AS born
           FROM persons p JOIN families f ON (f.partner1_id = p.id OR f.partner2_id = p.id) AND f.deleted_at IS NULL
             JOIN events e ON e.family_id = f.id AND e.deleted_at IS NULL AND ${UNION_EVENT("e")} AND e.date_sort IS NOT NULL
           WHERE p.deleted_at IS NULL AND p.sex IN ('M', 'F') GROUP BY p.id`,
        )
        .all() as Row[];
  return rows.flatMap((r) => {
    const year = yearOf(r.married);
    const born = yearOf(r.born);
    const age = year === null || born === null ? null : year - born;
    return year === null || age === null || age < 10 || age > 90 ? [] : [{ id: String(r.id), sex: r.sex as "M" | "F", year, age }];
  });
}

/** Une fratrie est grande à partir de ce nombre d'enfants. */
export const LARGE_SIBLINGS = 5;

export interface Siblings {
  familyId: string;
  parents: string[];
  /** Les enfants, du premier né au dernier ; ceux sans date de naissance à la fin. */
  children: { id: string; year: number | null }[];
  /** Années de la première et de la dernière naissance connues. */
  from: number | null;
  to: number | null;
}

/**
 * Les enfants connus de chaque couple (ou d'un parent seul), les fratries les
 * plus nombreuses d'abord. Les enfants recueillis ne comptent pas ; les
 * demi-frères et demi-sœurs, nés d'une autre union, font une autre fratrie.
 */
export function siblingGroups(db: DatabaseSync, familyId?: string): Siblings[] {
  const rows = db
    .prepare(
      `SELECT f.id AS family, a.id AS a, b.id AS b, p.id AS child,
              (SELECT MIN(e.date_sort) FROM events e WHERE e.person_id = p.id AND e.deleted_at IS NULL AND e.type = 'BIRT') AS birth,
              (SELECT MIN(e.date_sort) FROM events e WHERE e.person_id = p.id AND e.deleted_at IS NULL AND e.type IN ('BAPM', 'CHR')) AS baptism
       FROM family_children c
         JOIN families f ON f.id = c.family_id AND f.deleted_at IS NULL
         JOIN persons p ON p.id = c.child_id AND p.deleted_at IS NULL
         LEFT JOIN persons a ON a.id = f.partner1_id AND a.deleted_at IS NULL
         LEFT JOIN persons b ON b.id = f.partner2_id AND b.deleted_at IS NULL
       WHERE c.deleted_at IS NULL AND c.relation <> 'foster'${familyId === undefined ? "" : " AND f.id = ?"}
       GROUP BY f.id, p.id ORDER BY COALESCE(birth, baptism) IS NULL, COALESCE(birth, baptism), MIN(c.position)`,
    )
    .all(...(familyId === undefined ? [] : [familyId])) as Row[];
  const groups = new Map<string, Siblings>();
  for (const r of rows) {
    const id = String(r.family);
    const g = groups.get(id) ?? { familyId: id, parents: [r.a, r.b].filter(Boolean).map(String), children: [], from: null, to: null };
    const year = yearOf(r.birth ?? r.baptism);
    g.children.push({ id: String(r.child), year });
    if (year !== null) {
      g.from = Math.min(g.from ?? year, year);
      g.to = Math.max(g.to ?? year, year);
    }
    groups.set(id, g);
  }
  return [...groups.values()].sort((x, y) => y.children.length - x.children.length || (x.from ?? 9999) - (y.from ?? 9999));
}

/** Écart d'âge des couples homme-femme : de combien d'années l'homme est l'aîné. */
export function spouseGaps(db: DatabaseSync): { man: string; woman: string; year: number; gap: number }[] {
  const rows = db
        .prepare(
          `SELECT m.id AS man_id, w.id AS woman_id,
                  (SELECT MIN(e.date_sort) FROM events e WHERE e.family_id = f.id AND e.deleted_at IS NULL AND ${UNION_EVENT("e")} AND e.date_sort IS NOT NULL) AS married,
                  (SELECT MIN(b.date_sort) FROM events b WHERE b.person_id = m.id AND b.deleted_at IS NULL AND b.type = 'BIRT' AND b.date_sort IS NOT NULL) AS man,
                  (SELECT MIN(b.date_sort) FROM events b WHERE b.person_id = w.id AND b.deleted_at IS NULL AND b.type = 'BIRT' AND b.date_sort IS NOT NULL) AS woman
           FROM families f
             JOIN persons m ON m.id IN (f.partner1_id, f.partner2_id) AND m.sex = 'M' AND m.deleted_at IS NULL
             JOIN persons w ON w.id IN (f.partner1_id, f.partner2_id) AND w.sex = 'F' AND w.deleted_at IS NULL
           WHERE f.deleted_at IS NULL`,
        )
        .all() as Row[];
  return rows.flatMap((c) => {
    const [year, man, woman] = [yearOf(c.married), yearOf(c.man), yearOf(c.woman)];
    if (year === null || man === null || woman === null || Math.abs(woman - man) > 60) return []; // au-delà : date sûrement fausse
    return [{ man: String(c.man_id), woman: String(c.woman_id), year, gap: woman - man }];
  });
}

/** Origine d'un ancêtre : la région (ou le pays) de sa naissance, à défaut de son baptême. */
export function ancestorOrigins(db: DatabaseSync): (id: string) => { region: string | null; year: number | null; place: string | null } {
  const birthPlace = db.prepare(
          `SELECT e.date_sort, p.name, p.region_name, p.department_code, p.country FROM events e LEFT JOIN places p ON p.id = e.place_id AND p.deleted_at IS NULL
           WHERE e.person_id = ? AND e.deleted_at IS NULL AND e.type IN (${inList(BIRTH)})
           ORDER BY CASE e.type WHEN 'BIRT' THEN 0 ELSE 1 END, e.place_id IS NULL LIMIT 1`,
        );
  return (id) => {
    const b = birthPlace.get(id, ...BIRTH) as Row | undefined;
    const country = str(b?.country);
    const region = str(b?.region_name) ?? regionOfDepartment(str(b?.department_code)) ?? (country && !/^france$/i.test(country) ? country : null);
    return { region, year: yearOf(b?.date_sort), place: str(b?.name) };
  };
}

/** Actes (naissance, baptême, mariage, décès, inhumation) de ces ancêtres, sourcés ou non. */
export function ancestorActs(db: DatabaseSync, ids: string[]): { sourced: boolean; type: string; year: number | null; place: string | null; people: string[] }[] {
  if (ids.length === 0) return [];
  const rows = db
            .prepare(
              `SELECT DISTINCT e.id, e.type, e.date_sort, e.person_id, f.partner1_id, f.partner2_id, (SELECT name FROM places p WHERE p.id = e.place_id) AS place, EXISTS (SELECT 1 FROM citations c WHERE c.event_id = e.id AND c.deleted_at IS NULL) AS sourced
               FROM events e LEFT JOIN families f ON f.id = e.family_id
               WHERE e.deleted_at IS NULL AND e.type IN (${inList(ACTS)})
                 AND (e.person_id IN (${inList(ids)}) OR f.partner1_id IN (${inList(ids)}) OR f.partner2_id IN (${inList(ids)}))`,
            )
            .all(...ACTS, ...ids, ...ids, ...ids) as Row[];
  const wanted = new Set(ids);
  return rows.map((r) => ({
    sourced: Number(r.sourced) === 1,
    type: String(r.type),
    year: yearOf(r.date_sort),
    place: str(r.place),
    people: [r.person_id, r.partner1_id, r.partner2_id].filter((x): x is string => typeof x === "string" && wanted.has(x)),
  }));
}
