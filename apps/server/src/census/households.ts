/**
 * Les foyers des recensements : ceux saisis d'un bloc (census_households), et ceux
 * saisis fiche par fiche (événements CENS de même date, même adresse et même source).
 * On les lit, on retrouve un même foyer d'un recensement à l'autre, et on les compare.
 *
 * Aucune parenté n'est déduite. Une arrivée ou un départ n'a une explication que si
 * l'arbre en donne une (naissance, décès, mariage, autre foyer la même année).
 *
 * Personnes masquées : dans la copie d'un lecteur ou de l'IA (privacy/reader-view.ts),
 * une ligne masquée n'a plus ni nom ni fiche. Elle compte dans `hidden`.
 */
import type { DatabaseSync } from "node:sqlite";
import { birthFromAge, compareGivenNames, compareNames, fold, FRENCH_CENSUS_YEARS, parseGedcomDate, placeShortLabel } from "@stemma84/core";
import { BIRTH, DEATH } from "../persons/record.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export interface Member {
  personId: string | null;
  eventId: string | null;
  surname: string | null;
  given: string | null;
  sex: string;
  age: string | null;
  birthYear: number | null;
  occupation: string | null;
  /** Lien avec le chef de ménage, tel qu'il est écrit. */
  relation: string | null;
}
export interface Household {
  /** « h:… » : un ménage saisi d'un bloc ; « e:… » : des événements saisis fiche par fiche. */
  key: string;
  householdId: string | null;
  sourceId: string | null;
  sourceTitle: string | null;
  date: string;
  year: number;
  placeId: string | null;
  place: string | null;
  placeDetail: string | null;
  notes: string | null;
  members: Member[];
  /** Lignes masquées à ce compte (personnes vivantes ou privées). */
  hidden: number;
  previous: string | null;
}

export const memberName = (m: { given: string | null; surname: string | null }) => [m.given, m.surname].filter(Boolean).join(" ") || "?";
export const addressKey = (detail: string | null | undefined) => fold(detail ?? "").replace(/[^a-z0-9]+/g, " ").trim();
const yearOfSort = (sort: unknown) => Number(String(sort).slice(0, 4));

/** L'année du milieu d'une date (« calculé 1824 »). */
export function yearOfDate(gedcom: string | null | undefined): number | null {
  const d = parseGedcomDate(gedcom);
  const day = d && (d.earliest !== null && d.latest !== null ? (d.earliest + d.latest) / 2 : (d.earliest ?? d.latest));
  return day === null || day === undefined ? null : new Date(day * 86400000).getUTCFullYear();
}

/** Tous les foyers recensés, du plus ancien au plus récent. */
export function readHouseholds(db: DatabaseSync): Household[] {
  const all = (sql: string) => db.prepare(sql).all() as Row[];
  const places = new Map(
    all("SELECT id, name, department_code, country FROM places").map((p) => [String(p.id), placeShortLabel({ name: String(p.name), departmentCode: str(p.department_code) ?? undefined, country: str(p.country) ?? undefined })]),
  );
  const titles = new Map(all("SELECT id, title FROM sources WHERE deleted_at IS NULL").map((s) => [String(s.id), String(s.title)]));
  const lines = new Map<string, Row[]>();
  /** Événements qui sont déjà dans un ménage saisi d'un bloc. */
  const taken = new Set<string>();
  for (const l of all("SELECT * FROM census_lines WHERE deleted_at IS NULL ORDER BY position")) {
    const key = String(l.household_id);
    lines.set(key, [...(lines.get(key) ?? []), l]);
    if (l.event_id) taken.add(String(l.event_id));
  }
  const out: Household[] = all("SELECT * FROM census_households WHERE deleted_at IS NULL").map((h) => {
    const mine = lines.get(String(h.id)) ?? [];
    const shown = mine.filter((l) => l.person_id || l.surname || l.given);
    return {
      key: `h:${h.id}`,
      householdId: String(h.id),
      sourceId: str(h.source_id),
      sourceTitle: titles.get(String(h.source_id)) ?? null,
      date: String(h.date_gedcom),
      year: yearOfSort(h.date_sort),
      placeId: str(h.place_id),
      place: places.get(String(h.place_id)) ?? null,
      placeDetail: str(h.place_detail),
      notes: str(h.notes),
      members: shown.map((l) => ({
        personId: str(l.person_id),
        eventId: str(l.event_id),
        surname: str(l.surname),
        given: str(l.given),
        sex: String(l.sex),
        age: str(l.age),
        birthYear: l.birth_year === null ? null : Number(l.birth_year),
        occupation: str(l.occupation),
        relation: str(l.relation),
      })),
      hidden: mine.length - shown.length,
      previous: h.previous_id ? `h:${h.previous_id}` : h.previous_event_id ? `e:${h.previous_event_id}` : null,
    };
  });

  // Les recensements saisis fiche par fiche (ou importés), sur une personne ou un couple.
  const cited = new Map<string, string>();
  for (const c of all("SELECT event_id, source_id FROM citations WHERE deleted_at IS NULL AND event_id IS NOT NULL ORDER BY created_at DESC, rowid DESC")) cited.set(String(c.event_id), String(c.source_id));
  const byHand = new Map<string, Household>();
  for (const e of all(
    `SELECT e.id, e.date_gedcom, e.date_sort, e.place_id, e.place_detail, e.age, p.id AS person_id, p.sex, n.surname, n.given
     FROM events e
     LEFT JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL
     JOIN persons p ON p.deleted_at IS NULL AND p.id IN (e.person_id, f.partner1_id, f.partner2_id)
     LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
     WHERE e.type = 'CENS' AND e.deleted_at IS NULL AND e.date_sort IS NOT NULL ORDER BY e.created_at, e.rowid`,
  )) {
    const id = String(e.id);
    if (taken.has(id)) continue;
    const source = cited.get(id) ?? null;
    // Sans source ni lieu, rien ne dit que deux personnes étaient ensemble.
    const group = source || e.place_id ? [e.date_sort, e.place_id ?? "", addressKey(str(e.place_detail)), source ?? ""].join("|") : id;
    if (!byHand.has(group))
      byHand.set(group, {
        key: `e:${id}`,
        householdId: null,
        sourceId: source,
        sourceTitle: source ? (titles.get(source) ?? null) : null,
        date: String(e.date_gedcom),
        year: yearOfSort(e.date_sort),
        placeId: str(e.place_id),
        place: places.get(String(e.place_id)) ?? null,
        placeDetail: str(e.place_detail),
        notes: null,
        members: [],
        hidden: 0,
        previous: null,
      });
    byHand.get(group)!.members.push({ personId: String(e.person_id), eventId: id, surname: str(e.surname), given: str(e.given), sex: String(e.sex), age: str(e.age), birthYear: null, occupation: null, relation: null });
  }
  out.push(...byHand.values());
  return out.filter((h) => h.members.length > 0).sort((a, b) => a.year - b.year || a.key.localeCompare(b.key));
}

/** Le foyer désigné par sa clé ; un événement saisi à la main désigne son groupe entier. */
export const householdOf = (list: Household[], key: string | null): Household | null =>
  key === null ? null : (list.find((h) => h.key === key) ?? (key.startsWith("e:") ? list.find((h) => h.members.some((m) => m.eventId === key.slice(2))) : undefined) ?? null);

/** Naissance approchée d'un membre, d'après ce qui est écrit. */
const writtenBirth = (m: Member, date: string) => m.birthYear ?? yearOfDate(birthFromAge(m.age, date));

/** Deux lignes désignent-elles la même personne ? Les fiches tranchent ; sinon nom, sexe et âge. */
function sameMember(a: Member, dateA: string, b: Member, dateB: string): boolean {
  if (a.personId && b.personId) return a.personId === b.personId;
  // Un prénom seul ne suffit pas : trop de « Marie » d'un foyer à l'autre.
  if (!a.surname || !b.surname || !a.given || !b.given) return false;
  if (a.sex !== "U" && b.sex !== "U" && a.sex !== b.sex) return false;
  if (compareNames(a.surname, b.surname) === null || compareGivenNames(a.given, b.given).likeness === null) return false;
  const [x, y] = [writtenBirth(a, dateA), writtenBirth(b, dateB)];
  return x === null || y === null || Math.abs(x - y) <= 5;
}

export interface Candidate {
  key: string;
  date: string;
  year: number;
  place: string | null;
  placeDetail: string | null;
  members: string[];
  /** Membres qui sont aussi dans le foyer saisi. */
  shared: string[];
  /** Combien y sont par leur fiche, et pas seulement par leur nom. */
  sharedRecords: number;
  sameAddress: boolean;
}

/** Les foyers d'un recensement antérieur qui sont peut-être le même : gens en commun d'abord, puis l'adresse. */
export function previousCandidates(
  list: Household[],
  now: { date: string; year: number; placeId: string | null; placeName: string | null; placeDetail: string | null; members: Member[] },
  limit = 8,
): Candidate[] {
  const address = addressKey(now.placeDetail);
  const samePlace = (h: Household) => (now.placeId ? h.placeId === now.placeId : now.placeName !== null && h.place !== null && fold(h.place.replace(/\s*\(.*$/, "")) === fold(now.placeName.replace(/\s*\(.*$/, "")));
  return list
    .filter((h) => h.year < now.year)
    .map((h) => ({ h, shared: h.members.filter((m) => now.members.some((x) => sameMember(m, h.date, x, now.date))), sameAddress: address !== "" && addressKey(h.placeDetail) === address && samePlace(h) }))
    .filter((c) => c.shared.length > 0 || c.sameAddress)
    .sort((a, b) => Number(b.shared.length > 0) - Number(a.shared.length > 0) || b.h.year - a.h.year || b.shared.length - a.shared.length)
    .slice(0, limit)
    .map(({ h, shared, sameAddress }) => ({ key: h.key, date: h.date, year: h.year, place: h.place, placeDetail: h.placeDetail, members: h.members.map(memberName), shared: shared.map(memberName), sharedRecords: shared.filter((m) => m.personId && now.members.some((x) => x.personId === m.personId)).length, sameAddress }));
}

/** Ce que l'arbre sait d'une arrivée ou d'un départ. */
export interface Fact {
  code: "born" | "died" | "married" | "elsewhere";
  date: string;
  place?: string | null;
}
export interface Moved {
  name: string;
  personId: string | null;
  age: string | null;
  relation: string | null;
  facts: Fact[];
}
export interface Comparison {
  previous: { key: string; date: string; place: string | null; placeDetail: string | null };
  present: { name: string; personId: string | null; before: string | null; now: string | null }[];
  arrivals: Moved[];
  departures: Moved[];
  /** Des lignes sont masquées : la comparaison peut être incomplète. */
  hidden: boolean;
}

export function compareHouseholds(db: DatabaseSync, list: Household[], before: Household, now: Household): Comparison {
  const left = [...before.members];
  const present: Comparison["present"] = [];
  const arrived: Member[] = [];
  // Les fiches d'abord : un homonyme sans fiche ne prend pas la place du bon.
  const rest = now.members.filter((m) => {
    const i = m.personId ? left.findIndex((x) => x.personId === m.personId) : -1;
    if (i < 0) return true;
    present.push({ name: memberName(m), personId: m.personId, before: left[i]!.age, now: m.age });
    left.splice(i, 1);
    return false;
  });
  for (const m of rest) {
    const i = left.findIndex((x) => sameMember(x, before.date, m, now.date));
    if (i < 0) {
      arrived.push(m);
      continue;
    }
    present.push({ name: memberName(m), personId: m.personId ?? left[i]!.personId, before: left[i]!.age, now: m.age });
    left.splice(i, 1);
  }
  const inside = (gedcom: string) => {
    const y = yearOfDate(gedcom);
    return y !== null && y >= before.year && y <= now.year;
  };
  const dated = (id: string, types: readonly string[]) =>
    (db.prepare(`SELECT date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL AND date_gedcom IS NOT NULL AND type IN (${types.map(() => "?").join(",")}) ORDER BY date_sort`).all(id, ...types) as Row[])
      .map((e) => String(e.date_gedcom))
      .find(inside);
  const factsOf = (m: Member, arrival: boolean): Fact[] => {
    if (!m.personId) return [];
    const facts: Fact[] = [];
    const vital = dated(m.personId, arrival ? BIRTH : DEATH);
    if (vital) facts.push({ code: arrival ? "born" : "died", date: vital });
    const wedding = (
      db
        .prepare("SELECT e.date_gedcom FROM events e JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL WHERE e.type = 'MARR' AND e.deleted_at IS NULL AND e.date_gedcom IS NOT NULL AND ? IN (f.partner1_id, f.partner2_id) ORDER BY e.date_sort")
        .all(m.personId) as Row[]
    )
      .map((e) => String(e.date_gedcom))
      .find(inside);
    if (wedding) facts.push({ code: "married", date: wedding });
    const other = list.find((h) => h.year === (arrival ? before : now).year && h.key !== before.key && h.key !== now.key && h.members.some((x) => x.personId === m.personId));
    if (other) facts.push({ code: "elsewhere", date: other.date, place: [other.placeDetail, other.place].filter(Boolean).join(", ") || null });
    return facts;
  };
  const moved = (m: Member, arrival: boolean): Moved => ({ name: memberName(m), personId: m.personId, age: m.age, relation: m.relation, facts: factsOf(m, arrival) });
  return {
    previous: { key: before.key, date: before.date, place: before.place, placeDetail: before.placeDetail },
    present,
    arrivals: arrived.map((m) => moved(m, true)),
    departures: left.map((m) => moved(m, false)),
    hidden: before.hidden + now.hidden > 0,
  };
}

/** Pour l'écran et l'IA : les foyers qui répondent à une recherche. */
export function searchHouseholds(list: Household[], q: { text?: string; commune?: string; year?: number; personId?: string }): Household[] {
  const words = (s: string | undefined) => fold(s ?? "").split(/[^a-z0-9]+/).filter(Boolean);
  const [text, commune] = [words(q.text), words(q.commune)];
  return list.filter((h) => {
    const where = fold([h.place, h.placeDetail].filter(Boolean).join(" "));
    const whole = `${where} ${h.year} ${fold(h.members.map(memberName).join(" "))}`;
    return (!q.year || h.year === q.year) && (!q.personId || h.members.some((m) => m.personId === q.personId)) && commune.every((w) => where.includes(w)) && text.every((w) => whole.includes(w));
  });
}

export const HOUSEHOLD_SORTS = ["year", "recent", "commune", "name"] as const;
export type HouseholdSort = (typeof HOUSEHOLD_SORTS)[number];

/** Range les foyers ; à égalité, du plus ancien au plus récent. Sans commune ou sans nom : à la fin. */
export function sortHouseholds(list: Household[], sort: HouseholdSort): Household[] {
  // Le chef est écrit en premier ; s'il est masqué ou sans nom, le premier nom connu.
  const name = (h: Household) => {
    const m = h.members.find((x) => x.surname);
    return m ? `${m.surname} ${m.given ?? ""}` : null;
  };
  const order = (a: string | null, b: string | null) => Number(a === null) - Number(b === null) || (a ?? "").localeCompare(b ?? "", "fr", { sensitivity: "base", numeric: true });
  const by: Record<HouseholdSort, (a: Household, b: Household) => number> = {
    year: () => 0,
    recent: (a, b) => b.year - a.year,
    commune: (a, b) => order(a.place, b.place),
    name: (a, b) => order(name(a), name(b)),
  };
  return [...list].sort((a, b) => by[sort](a, b) || a.year - b.year);
}

export interface MissingCensus {
  year: number;
  age: number;
  /** Conjoint et enfants en vie cette année-là, d'après l'arbre. */
  family: string[];
  /** Le dernier lieu connu à cette date, sinon le premier d'après. */
  near: { place: string; placeDetail: string | null; date: string } | null;
}

/** Années de naissance et de mort, d'après les événements d'une fiche (type, date_gedcom). */
export function lifeYears(events: Row[]): { birth: number | null; death: number | null } {
  const year = (types: readonly string[]) => yearOfDate(str(events.find((r) => types.includes(String(r.type)))?.date_gedcom));
  return { birth: year(BIRTH), death: year(DEATH) };
}
/** Recensements français du vivant de quelqu'un ; sans décès connu, jusqu'à 90 ans. */
export const expectedCensusYears = (birth: number, death: number | null) => FRENCH_CENSUS_YEARS.filter((y) => y > birth && y <= (death ?? birth + 90));

/** Recensements français où une personne devait figurer, et que l'arbre n'a pas. Null : naissance inconnue. */
export function missingCensuses(db: DatabaseSync, personId: string): MissingCensus[] | null {
  const life = (id: string) => lifeYears(db.prepare("SELECT type, date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL AND date_gedcom IS NOT NULL").all(id) as Row[]);
  const { birth, death } = life(personId);
  if (birth === null) return null;
  const known = new Set(
    (
      db
        .prepare("SELECT e.date_sort FROM events e LEFT JOIN families f ON f.id = e.family_id WHERE e.type = 'CENS' AND e.deleted_at IS NULL AND e.date_sort IS NOT NULL AND ? IN (e.person_id, f.partner1_id, f.partner2_id)")
        .all(personId) as Row[]
    ).map((e) => yearOfSort(e.date_sort)),
  );
  const homes = db
    .prepare(
      `SELECT e.date_gedcom, e.date_sort, e.place_detail, p.name, p.department_code, p.country FROM events e
       JOIN places p ON p.id = e.place_id LEFT JOIN families f ON f.id = e.family_id
       WHERE e.deleted_at IS NULL AND e.date_sort IS NOT NULL AND ? IN (e.person_id, f.partner1_id, f.partner2_id) ORDER BY e.date_sort`,
    )
    .all(personId) as Row[];
  const kin = (
    db
      .prepare(
        `SELECT DISTINCT p.id, n.given, n.surname FROM families f LEFT JOIN family_children c ON c.family_id = f.id AND c.deleted_at IS NULL
         JOIN persons p ON p.deleted_at IS NULL AND p.id <> ?1 AND p.id IN (f.partner1_id, f.partner2_id, c.child_id)
         LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
         WHERE f.deleted_at IS NULL AND ?1 IN (f.partner1_id, f.partner2_id)`,
      )
      .all(personId) as Row[]
  ).map((p) => ({ name: memberName({ given: str(p.given), surname: str(p.surname) }), ...life(String(p.id)) }));
  return expectedCensusYears(birth, death).filter((y) => !known.has(y)).map((year) => {
    const home = homes.filter((h) => yearOfSort(h.date_sort) <= year).at(-1) ?? homes[0];
    return {
      year,
      age: year - birth,
      family: kin.filter((k) => k.birth !== null && k.birth < year && (k.death ?? k.birth + 90) >= year).map((k) => k.name),
      near: home ? { place: placeShortLabel({ name: String(home.name), departmentCode: str(home.department_code) ?? undefined, country: str(home.country) ?? undefined }), placeDetail: str(home.place_detail), date: String(home.date_gedcom) } : null,
    };
  });
}
