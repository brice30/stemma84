/**
 * Tableau de bord : les chiffres de l'arbre en un seul appel.
 *
 *   GET /api/dashboard?from=1601&to=2026
 *
 * `from` et `to` (années, facultatives) limitent à une période ce qui est daté :
 * nombre d'événements, naissances et décès par période, âge à la première union,
 * écart d'âge entre conjoints (année de l'union), origine des ancêtres (année de
 * naissance) et communes les plus présentes. Sans dates, rien n'est compté dans
 * une période choisie. Les tuiles de synthèse (individus, sources…) restent
 * sur tout l'arbre.
 *
 * Tuiles de synthèse (progression, individus, événements, lieux, sources, noms,
 * médias), prénoms les plus originaux (persons/rare-names.ts), graphiques (naissances et décès par période, âge à la première
 * union, écart d'âge entre conjoints, ascendants par génération, origine des
 * ancêtres par région), suivi (recherches par département, actes
 * non sourcés par génération, corrections), anniversaires et éphéméride.
 *
 * Les ancêtres partent de la personne de référence (Sosa 1) des préférences.
 * Les anniversaires et les personnes vivantes ne sont envoyés qu'au
 * propriétaire et aux éditeurs ; l'état des sauvegardes, qu'au propriétaire.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { regionOfDepartment } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import type { BackupService } from "../backup/service.ts";
import { BIRTH, DEATH } from "../persons/record.ts";
import { readPreferences } from "./preferences.ts";
import { livingPersonIds } from "../privacy/living.ts";
import { rareNames } from "../persons/rare-names.ts";
import { couple, parentFamily } from "./tree.ts";
import { relatedSummary } from "./related.ts";

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const DAY = 24 * 3600_000;
/** Actes comptés pour « non sourcés » : naissance, baptême, mariage, décès, inhumation. */
const ACTS = ["BIRT", "CHR", "BAPM", "MARR", "DEAT", "BURI"];

const inList = (list: string[]) => list.map(() => "?").join(",");
/**
 * Ce qui fait compter un couple parmi les unions (tuile, âge à la première
 * union, écart entre conjoints) : un mariage, un PACS ou une union libre, même
 * sans source ; et tout autre événement du couple daté et sourcé, quel que soit
 * son type ou son libellé, sauf ce qui dit la fin du couple (divorce,
 * séparation). PACS et union libre n'ont pas de balise GEDCOM : ce sont des
 * événements « EVEN » dont le type (TYPE PACS chez Heredis) donne le libellé.
 */
const PACS = (e: string) => `(${e}.type = 'EVEN' AND (lower(${e}.label) LIKE '%pacs%' OR lower(${e}.label) LIKE '%pacte civil%'))`;
const FREE_UNION = (e: string) => `(${e}.type = 'EVEN' AND (lower(${e}.label) LIKE '%union libre%' OR lower(${e}.label) LIKE '%concubinage%'))`;
const ENDING = (e: string) =>
  `(${e}.type IN ('DIV', 'DIVF', 'ANUL') OR lower(COALESCE(${e}.label, '')) LIKE '%divorce%' OR lower(COALESCE(${e}.label, '')) LIKE '%paration%' OR lower(COALESCE(${e}.label, '')) LIKE '%dissolution%')`;
const SOURCED = (e: string) => `EXISTS (SELECT 1 FROM citations uc JOIN sources us ON us.id = uc.source_id AND us.deleted_at IS NULL WHERE uc.event_id = ${e}.id AND uc.deleted_at IS NULL)`;
const UNION_EVENT = (e: string) =>
  `(NOT ${ENDING(e)} AND (${e}.type = 'MARR' OR ${PACS(e)} OR ${FREE_UNION(e)} OR (${e}.date_sort IS NOT NULL AND ${SOURCED(e)})))`;
const yearOf = (sort: unknown) => {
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
/** Morceau de requête qui garde les événements datés dans la période (colonne date_sort de `alias`). */
function periodSql(period: Period, alias = "e"): { sql: string; params: number[] } {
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

function nameOf(db: DatabaseSync, personId: string): string {
  const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(personId) as Row | undefined;
  return n ? [String(n.surname ?? "").toUpperCase(), str(n.given)].filter(Boolean).join(" ") : "";
}

function top(db: DatabaseSync, sql: string, limit = 10): { name: string; count: number }[] {
  return (db.prepare(`${sql} LIMIT ${limit}`).all() as Row[]).map((r) => ({ name: String(r.name), count: num(r.count) }));
}


/**
 * Ascendants génération par génération : `found` compte chaque place de
 * l'arbre (un ancêtre qui revient deux fois compte deux fois), `distinct` les
 * personnes différentes ; l'écart montre les implexes.
 */
function ancestry(db: DatabaseSync, rootId: string) {
  const generations: { generation: number; theoretical: number; found: number; distinct: number; ids: string[] }[] = [];
  let current = new Map<string, number>([[rootId, 1]]);
  for (let g = 1; g <= 40 && current.size > 0; g++) {
    const next = new Map<string, number>();
    for (const [id, count] of current) {
      const familyId = parentFamily(db, id);
      if (!familyId) continue;
      const c = couple(db, familyId);
      for (const pid of [c.fatherId, c.motherId]) if (pid) next.set(pid, (next.get(pid) ?? 0) + count);
    }
    if (next.size === 0) break;
    generations.push({
      generation: g + 1,
      theoretical: 2 ** g,
      found: [...next.values()].reduce((a, b) => a + b, 0),
      distinct: next.size,
      ids: [...next.keys()],
    });
    current = next;
  }
  return generations;
}

export const dashboardRoutes =
  (store: Store, backups?: BackupService): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Querystring: { from?: string; to?: string } }>("/", async (request) => {
      const db = store.db;
      const now = new Date();
      const period: Period = { from: yearParam(request.query.from), to: yearParam(request.query.to) };
      if (period.from !== null && period.to !== null && period.from > period.to) [period.from, period.to] = [period.to, period.from];
      const within = (y: number | null) => y !== null && (period.from === null || y >= period.from) && (period.to === null || y <= period.to);
      const ep = periodSql(period);
      const role = request.user?.role ?? "reader";
      const canSeeLiving = role === "owner" || role === "editor" || request.user?.shows.living === true;
      const monthAgo = new Date(now.getTime() - 30 * DAY).toISOString();
      const living = livingPersonIds(db, now);

      // --- Synthèse -----------------------------------------------------------
      const people = db
        .prepare(
          `SELECT COUNT(*) AS total, SUM(sex = 'M') AS male, SUM(sex = 'F') AS female, SUM(sex = 'U') AS unknown,
                  SUM(created_at >= ?) AS recent, MIN(created_at) AS started
           FROM persons WHERE deleted_at IS NULL`,
        )
        .get(monthAgo) as Row;
      const lastChange = db
        .prepare(
          `SELECT MAX(u) AS at FROM (
             SELECT MAX(updated_at) AS u FROM persons UNION ALL SELECT MAX(updated_at) FROM events
             UNION ALL SELECT MAX(updated_at) FROM families UNION ALL SELECT MAX(updated_at) FROM sources
             UNION ALL SELECT MAX(updated_at) FROM citations)`,
        )
        .get() as Row;
      const count = (types: string[]) =>
        num(
          (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM events e WHERE e.deleted_at IS NULL AND e.type IN (${inList(types)})
                   AND (e.person_id IS NULL OR EXISTS (SELECT 1 FROM persons p WHERE p.id = e.person_id AND p.deleted_at IS NULL))
                   AND (e.family_id IS NULL OR EXISTS (SELECT 1 FROM families f WHERE f.id = e.family_id AND f.deleted_at IS NULL))${ep.sql}`,
              )
              .get(...types, ...ep.params) as Row
          ).n,
        );
      // Les unions sont des couples, comptés une fois chacun ; le détail suit le mariage, sinon le PACS, sinon l'union libre.
      const unionRow = db
        .prepare(
          `SELECT COUNT(*) AS total, SUM(married) AS married, SUM(NOT married AND pacs) AS pacs, SUM(NOT married AND NOT pacs AND free) AS free
           FROM (SELECT MAX(e.type = 'MARR') AS married, MAX(COALESCE(${PACS("e")}, 0)) AS pacs, MAX(COALESCE(${FREE_UNION("e")}, 0)) AS free
                 FROM events e JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL
                 WHERE e.deleted_at IS NULL AND ${UNION_EVENT("e")}${ep.sql} GROUP BY f.id)`,
        )
        .get(...ep.params) as Row;
      const unions = { total: num(unionRow.total), married: num(unionRow.married), pacs: num(unionRow.pacs), free: num(unionRow.free), other: 0 };
      unions.other = unions.total - unions.married - unions.pacs - unions.free;
      const events = { birth: count(["BIRT"]), baptism: count(["BAPM", "CHR"]), union: unions.total, death: count(["DEAT"]), burial: count(["BURI", "CREM"]) };

      const usedPlaces = `SELECT DISTINCT place_id FROM events WHERE place_id IS NOT NULL AND deleted_at IS NULL`;
      const placesRow = db
        .prepare(`SELECT COUNT(*) AS total, SUM(latitude IS NOT NULL AND longitude IS NOT NULL) AS mapped FROM places WHERE deleted_at IS NULL AND id IN (${usedPlaces})`)
        .get() as Row;
      const places = {
        total: num(placesRow.total),
        mapped: num(placesRow.mapped),
        top: (
          db
            .prepare(
              `SELECT p.name, p.department_code, COUNT(*) AS count FROM events e JOIN places p ON p.id = e.place_id
               WHERE e.deleted_at IS NULL AND p.deleted_at IS NULL${ep.sql} GROUP BY p.id ORDER BY count DESC, p.name LIMIT 12`,
            )
            .all(...ep.params) as Row[]
        ).map((r) => ({ name: r.department_code ? `${r.name} (${r.department_code})` : String(r.name), count: num(r.count) })),
      };

      const sourcesRow = db
        .prepare(
          `SELECT COUNT(*) AS total, SUM(created_at >= ?) AS recent,
                  SUM((notes IS NULL OR notes = '') AND (transcription IS NULL OR transcription = '')
                      AND NOT EXISTS (SELECT 1 FROM media m WHERE m.source_id = sources.id AND m.deleted_at IS NULL)) AS bare
           FROM sources WHERE deleted_at IS NULL`,
        )
        .get(monthAgo) as Row;
      const sources = { total: num(sourcesRow.total), recent: num(sourcesRow.recent), bare: num(sourcesRow.bare) };

      const mainNames = `FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL WHERE n.position = 0 AND n.deleted_at IS NULL`;
      const names = {
        surnames: num((db.prepare(`SELECT COUNT(DISTINCT UPPER(n.surname)) AS n ${mainNames} AND n.surname <> ''`).get() as Row).n),
        topSurnames: top(db, `SELECT UPPER(n.surname) AS name, COUNT(*) AS count ${mainNames} AND n.surname <> '' GROUP BY UPPER(n.surname) ORDER BY count DESC, name`),
        given: num(
          (db.prepare(`SELECT COUNT(DISTINCT CASE WHEN instr(n.given, ' ') > 0 THEN substr(n.given, 1, instr(n.given, ' ') - 1) ELSE n.given END) AS n ${mainNames} AND n.given <> ''`).get() as Row).n,
        ),
        topGiven: top(
          db,
          `SELECT CASE WHEN instr(n.given, ' ') > 0 THEN substr(n.given, 1, instr(n.given, ' ') - 1) ELSE n.given END AS name, COUNT(*) AS count
           ${mainNames} AND n.given <> '' GROUP BY name ORDER BY count DESC, name`,
        ),
        occupations: num((db.prepare(`SELECT COUNT(DISTINCT label) AS n FROM events WHERE type = 'OCCU' AND label IS NOT NULL AND deleted_at IS NULL`).get() as Row).n),
        topOccupations: top(db, `SELECT label AS name, COUNT(*) AS count FROM events WHERE type = 'OCCU' AND label IS NOT NULL AND deleted_at IS NULL GROUP BY label ORDER BY count DESC, name`),
        rareGiven: rareNames(db),
      };

      const mediaRow = db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(m.source_id IS NOT NULL OR EXISTS (SELECT 1 FROM media_links l WHERE l.media_id = m.id AND l.deleted_at IS NULL)
                      OR EXISTS (SELECT 1 FROM persons p WHERE p.portrait_media_id = m.id AND p.deleted_at IS NULL)) AS used
           FROM media m WHERE m.deleted_at IS NULL`,
        )
        .get() as Row;
      const media = { total: num(mediaRow.total), used: num(mediaRow.used) };

      // --- Graphiques ---------------------------------------------------------
      // Naissances et décès par quart de siècle.
      const dated = (types: string[]) =>
        (db.prepare(`SELECT date_sort FROM events WHERE deleted_at IS NULL AND person_id IS NOT NULL AND date_sort IS NOT NULL AND type IN (${inList(types)})`).all(...types) as Row[])
          .map((r) => yearOf(r.date_sort))
          .filter((y): y is number => y !== null && y <= now.getFullYear() && within(y));
      const births = dated(["BIRT"]);
      const deaths = dated(["DEAT"]);
      const all = [...births, ...deaths];
      const periods: { from: number; to: number; births: number; deaths: number }[] = [];
      if (all.length > 0) {
        const start = Math.floor(Math.min(...all) / 25) * 25;
        for (let from = start; from <= Math.max(...all); from += 25) {
          const inside = (y: number) => y >= from && y < from + 25;
          periods.push({ from, to: from + 24, births: births.filter(inside).length, deaths: deaths.filter(inside).length });
        }
      }

      // Âge moyen à la première union (voir UNION_EVENT), par demi-siècle de l'union.
      const firstUnions = db
        .prepare(
          `SELECT p.id, p.sex, MIN(e.date_sort) AS married,
                  (SELECT MIN(b.date_sort) FROM events b WHERE b.person_id = p.id AND b.deleted_at IS NULL AND b.type = 'BIRT' AND b.date_sort IS NOT NULL) AS born
           FROM persons p JOIN families f ON (f.partner1_id = p.id OR f.partner2_id = p.id) AND f.deleted_at IS NULL
             JOIN events e ON e.family_id = f.id AND e.deleted_at IS NULL AND ${UNION_EVENT("e")} AND e.date_sort IS NOT NULL
           WHERE p.deleted_at IS NULL AND p.sex IN ('M', 'F') GROUP BY p.id`,
        )
        .all() as Row[];
      const ages = new Map<number, { men: number[]; women: number[] }>();
      for (const r of firstUnions) {
        const married = yearOf(r.married);
        const born = yearOf(r.born);
        if (married === null || born === null || !within(married)) continue;
        const age = married - born;
        if (age < 10 || age > 90) continue;
        const from = Math.floor(married / 50) * 50;
        const bucket = ages.get(from) ?? { men: [], women: [] };
        (r.sex === "M" ? bucket.men : bucket.women).push(age);
        ages.set(from, bucket);
      }
      const average = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null);
      const unionAge = [...ages.entries()]
        .sort(([a], [b]) => a - b)
        .map(([from, b]) => ({ from, to: from + 49, men: average(b.men), menCount: b.men.length, women: average(b.women), womenCount: b.women.length }));

      // Écart d'âge entre conjoints, par demi-siècle de l'union : de combien d'années
      // le mari est l'aîné (négatif : l'épouse est l'aînée). Couples homme-femme
      // dont les deux naissances et l'union (la plus ancienne) sont datées.
      const couples = db
        .prepare(
          `SELECT f.id,
                  (SELECT MIN(e.date_sort) FROM events e WHERE e.family_id = f.id AND e.deleted_at IS NULL AND ${UNION_EVENT("e")} AND e.date_sort IS NOT NULL) AS married,
                  (SELECT MIN(b.date_sort) FROM events b WHERE b.person_id = m.id AND b.deleted_at IS NULL AND b.type = 'BIRT' AND b.date_sort IS NOT NULL) AS man,
                  (SELECT MIN(b.date_sort) FROM events b WHERE b.person_id = w.id AND b.deleted_at IS NULL AND b.type = 'BIRT' AND b.date_sort IS NOT NULL) AS woman
           FROM families f
             JOIN persons m ON m.id IN (f.partner1_id, f.partner2_id) AND m.sex = 'M' AND m.deleted_at IS NULL
             JOIN persons w ON w.id IN (f.partner1_id, f.partner2_id) AND w.sex = 'F' AND w.deleted_at IS NULL
           WHERE f.deleted_at IS NULL`,
        )
        .all() as Row[];
      const gaps = new Map<number, number[]>();
      for (const c of couples) {
        const married = yearOf(c.married);
        const man = yearOf(c.man);
        const woman = yearOf(c.woman);
        if (married === null || man === null || woman === null || !within(married)) continue;
        const gap = woman - man;
        if (Math.abs(gap) > 60) continue; // date sûrement fausse
        const from = Math.floor(married / 50) * 50;
        gaps.set(from, [...(gaps.get(from) ?? []), gap]);
      }
      const spouseGap = [...gaps.entries()]
        .sort(([a], [b]) => a - b)
        .map(([from, list]) => ({
          from,
          to: from + 49,
          count: list.length,
          average: average(list),
          manOlder: list.filter((g) => g > 0).length,
          womanOlder: list.filter((g) => g < 0).length,
          sameYear: list.filter((g) => g === 0).length,
        }));

      // --- Ancêtres de la personne de référence ---------------------------------
      const rootPersonId = readPreferences(store).general.rootPersonId;
      const root = rootPersonId && db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(rootPersonId) ? rootPersonId : null;
      let ancestors: {
        rootId: string;
        rootName: string;
        total: number;
        monthAgo: number;
        /** Implexe : part des ancêtres trouvés qui sont déjà comptés ailleurs dans l'ascendance (1 − distincts / trouvés). */
        implex: { found: number; distinct: number; rate: number };
        generations: { generation: number; theoretical: number; found: number; distinct: number; implex: number }[];
        unsourced: { generation: number; acts: number; unsourced: number }[];
        origins: { name: string; count: number }[];
        originsUnknown: number;
      } | null = null;
      if (root) {
        const gens = ancestry(db, root);
        const distinctIds = new Set(gens.flatMap((g) => g.ids));
        const totalFound = gens.reduce((n, g) => n + g.found, 0);
        const createdBefore = db.prepare("SELECT created_at FROM persons WHERE id = ?");
        // Origine : la région du lieu de naissance (ou de baptême) de chaque ancêtre.
        const birthPlace = db.prepare(
          `SELECT e.date_sort, p.region_name, p.department_code, p.country FROM events e LEFT JOIN places p ON p.id = e.place_id AND p.deleted_at IS NULL
           WHERE e.person_id = ? AND e.deleted_at IS NULL AND e.type IN (${inList(BIRTH)})
           ORDER BY CASE e.type WHEN 'BIRT' THEN 0 ELSE 1 END, e.place_id IS NULL LIMIT 1`,
        );
        const regions = new Map<string, number>();
        let originsUnknown = 0;
        for (const id of distinctIds) {
          const b = birthPlace.get(id, ...BIRTH) as Row | undefined;
          if ((period.from !== null || period.to !== null) && !within(yearOf(b?.date_sort))) continue;
          const country = str(b?.country);
          const region =
            str(b?.region_name) ?? regionOfDepartment(str(b?.department_code)) ?? (country && !/^france$/i.test(country) ? country : null);
          if (region) regions.set(region, (regions.get(region) ?? 0) + 1);
          else originsUnknown++;
        }
        const origins = [...regions.entries()].map(([name, count]) => ({ name, count })).sort((x, y) => y.count - x.count || x.name.localeCompare(y.name));
        const unsourced = [{ generation: 1, ids: [root] }, ...gens].map((g) => {
          const ids = g.ids;
          if (ids.length === 0) return { generation: g.generation, acts: 0, unsourced: 0 };
          const rows = db
            .prepare(
              `SELECT DISTINCT e.id, EXISTS (SELECT 1 FROM citations c WHERE c.event_id = e.id AND c.deleted_at IS NULL) AS sourced
               FROM events e LEFT JOIN families f ON f.id = e.family_id
               WHERE e.deleted_at IS NULL AND e.type IN (${inList(ACTS)})
                 AND (e.person_id IN (${inList(ids)}) OR f.partner1_id IN (${inList(ids)}) OR f.partner2_id IN (${inList(ids)}))`,
            )
            .all(...ACTS, ...ids, ...ids, ...ids) as Row[];
          return { generation: g.generation, acts: rows.length, unsourced: rows.filter((r) => !num(r.sourced)).length };
        });
        ancestors = {
          rootId: root,
          rootName: nameOf(db, root),
          total: distinctIds.size,
          monthAgo: [...distinctIds].filter((id) => String((createdBefore.get(id) as Row | undefined)?.created_at ?? "") < monthAgo).length,
          implex: { found: totalFound, distinct: distinctIds.size, rate: totalFound ? 1 - distinctIds.size / totalFound : 0 },
          generations: gens.map(({ ids: _ids, ...g }) => ({ ...g, implex: g.found ? 1 - g.distinct / g.found : 0 })),
          unsourced,
          origins,
          originsUnknown,
        };
      }

      // --- Suivi ---------------------------------------------------------------
      const research = {
        open: num((db.prepare("SELECT COUNT(*) AS n FROM research_tasks WHERE deleted_at IS NULL AND status IN ('todo', 'in_progress')").get() as Row).n),
        byDepartment: (
          db
            .prepare(
              `SELECT COALESCE(r.department_code, p.department_code) AS code, COUNT(*) AS count
               FROM research_tasks r LEFT JOIN places p ON p.id = r.place_id
               WHERE r.deleted_at IS NULL AND r.status IN ('todo', 'in_progress') GROUP BY code ORDER BY count DESC, code`,
            )
            .all() as Row[]
        ).map((r) => ({ code: str(r.code), count: num(r.count) })),
      };
      const corrections = { open: num((db.prepare("SELECT COUNT(*) AS n FROM corrections WHERE deleted_at IS NULL AND status IN ('todo', 'in_progress')").get() as Row).n) };

      // --- Anniversaires (vivants) et éphéméride --------------------------------
      const today = now.toISOString().slice(5, 10);
      const birthdays = canSeeLiving
        ? (
            db
              .prepare(
                `SELECT e.person_id, e.date_sort FROM events e WHERE e.deleted_at IS NULL AND e.type = 'BIRT' AND e.date_sort IS NOT NULL
                   AND substr(e.date_sort, 6, 2) <> '00' AND substr(e.date_sort, 9, 2) <> '00'`,
              )
              .all() as Row[]
          )
            .filter((r) => living.has(String(r.person_id)))
            .map((r) => {
              const sort = String(r.date_sort);
              const md = sort.slice(5, 10);
              let next = new Date(`${now.getFullYear()}-${md}T00:00:00`);
              if (md < today) next = new Date(`${now.getFullYear() + 1}-${md}T00:00:00`);
              const days = Math.round((next.getTime() - new Date(`${now.toISOString().slice(0, 10)}T00:00:00`).getTime()) / DAY);
              return { personId: String(r.person_id), name: nameOf(db, String(r.person_id)), date: md, days, age: next.getFullYear() - Number(sort.slice(0, 4)) };
            })
            .filter((b) => b.days <= 30)
            .sort((a, b) => a.days - b.days)
            .slice(0, 10)
        : [];
      const ephemeris = (
        db
          .prepare(
            `SELECT e.type, e.person_id, e.family_id, e.date_sort FROM events e WHERE e.deleted_at IS NULL
               AND e.type IN ('BIRT', 'BAPM', 'MARR', 'DEAT') AND substr(e.date_sort, 6, 5) = ? ORDER BY e.date_sort`,
          )
          .all(today) as Row[]
      )
        .map((e) => {
          let ids: string[] = [];
          if (e.person_id) ids = [String(e.person_id)];
          else if (e.family_id) {
            const f = db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ? AND deleted_at IS NULL").get(String(e.family_id)) as Row | undefined;
            ids = f ? [str(f.partner1_id), str(f.partner2_id)].filter((x): x is string => Boolean(x)) : [];
          }
          ids = ids.filter((id) => db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(id));
          return { type: String(e.type), year: yearOf(e.date_sort), people: ids.map((id) => ({ id, name: nameOf(db, id) })), living: ids.some((id) => living.has(id)) };
        })
        .filter((e) => e.people.length > 0 && (canSeeLiving || !e.living))
        .slice(0, 10)
        .map(({ living: _living, ...e }) => e);

      let backup: { alert: string | null; lastSuccessAt: string | null } | null = null;
      if (role === "owner" && backups) {
        const s = backups.status(now);
        backup = { alert: s.alert, lastSuccessAt: s.lastSuccessAt };
      }

      return {
        progress: { startedAt: str(people.started), lastChangeAt: str(lastChange.at) },
        people: { total: num(people.total), recent: num(people.recent), male: num(people.male), female: num(people.female), unknown: num(people.unknown), living: canSeeLiving ? living.size : null },
        events,
        unions,
        places,
        sources,
        names,
        media,
        periods,
        unionAge,
        spouseGap,
        period,
        ancestors,
        research,
        corrections,
        related: relatedSummary(db, ancestors?.rootId ?? null),
        birthdays,
        ephemeris,
        backup,
      };
    });
  };
