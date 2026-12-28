/**
 * Personnes de l'arbre nommées dans un acte sans en être le sujet : témoins,
 * parrain, marraine, déclarant, officiant, ou simplement citées.
 *
 * Le lien est enregistré sur l'événement que l'acte prouve (table
 * event_participants, balise GEDCOM ASSO) : il part donc à l'export et suit
 * l'événement. L'acte (la source) montre les personnes de tous les événements
 * qui le citent ; la fiche de chacune montre les actes où elle est nommée.
 */
import type { DatabaseSync } from "node:sqlite";
import { fold, longDate } from "@stemma84/core";
import { words } from "./rare-names.ts";
import { inList, yearOf } from "./tree-figures.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export const PARTICIPANT_ROLES = ["witness", "godfather", "godmother", "declarant", "officiant", "other"];

export interface PersonLine {
  id: string;
  surname: string;
  given: string;
  years: string;
}

const BIRTH = ["BIRT", "BAPM", "CHR"];
const DEATH = ["DEAT", "BURI"];

/** Première année connue de ces événements, ou null. */
function yearIn(db: DatabaseSync, personId: string, types: string[]): number | null {
  const r = db.prepare(`SELECT MIN(date_sort) AS d FROM events WHERE person_id = ? AND deleted_at IS NULL AND date_sort IS NOT NULL AND type IN (${inList(types)})`).get(personId, ...types) as Row;
  return r.d === null ? null : yearOf(r.d);
}

function personLine(db: DatabaseSync, id: string): PersonLine {
  const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(id) as Row | undefined;
  const [birth, death] = [yearIn(db, id, BIRTH), yearIn(db, id, DEATH)];
  return { id, surname: str(n?.surname) ?? "", given: str(n?.given) ?? "", years: birth || death ? `${birth ?? ""}–${death ?? ""}` : "" };
}

/** La personne d'un événement, ou les deux conjoints. */
function subjectsOf(db: DatabaseSync, event: Row): string[] {
  if (event.person_id) return [String(event.person_id)];
  const f = db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ?").get(String(event.family_id)) as Row | undefined;
  return [f?.partner1_id, f?.partner2_id].filter(Boolean).map(String);
}

const eventsOfSource = (db: DatabaseSync, sourceId: string) =>
  db
    .prepare(
      `SELECT DISTINCT e.id, e.person_id, e.family_id, e.date_sort FROM citations c JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL
       WHERE c.source_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at, c.rowid`,
    )
    .all(sourceId) as Row[];

/** Les personnes reliées aux événements que prouve un acte. */
export function mentionsOfSource(db: DatabaseSync, sourceId: string) {
  const find = db.prepare(
    `SELECT ep.id, ep.event_id, ep.person_id, ep.role, ep.note FROM event_participants ep JOIN persons p ON p.id = ep.person_id AND p.deleted_at IS NULL
     WHERE ep.event_id = ? AND ep.deleted_at IS NULL ORDER BY ep.created_at, ep.rowid`,
  );
  return eventsOfSource(db, sourceId)
    .flatMap((e) => find.all(String(e.id)) as Row[])
    .map((m) => ({ id: String(m.id), eventId: String(m.event_id), role: String(m.role), note: str(m.note), person: personLine(db, String(m.person_id)) }));
}

/** Les événements d'autres personnes où celle-ci est nommée, avec leurs actes, par date. */
export function mentionsOfPerson(db: DatabaseSync, personId: string) {
  const sources = db.prepare(
    `SELECT DISTINCT s.id, s.title FROM citations c JOIN sources s ON s.id = c.source_id AND s.deleted_at IS NULL WHERE c.event_id = ? AND c.deleted_at IS NULL ORDER BY s.title`,
  );
  return (
    db
      .prepare(
        `SELECT ep.id, ep.role, ep.note, e.id AS event_id, e.type, e.label, e.date_gedcom, e.person_id, e.family_id
         FROM event_participants ep JOIN events e ON e.id = ep.event_id AND e.deleted_at IS NULL
         WHERE ep.person_id = ? AND ep.deleted_at IS NULL ORDER BY e.date_sort IS NULL, e.date_sort, ep.created_at`,
      )
      .all(personId) as Row[]
  ).map((m) => ({
    id: String(m.id),
    role: String(m.role),
    note: str(m.note),
    eventId: String(m.event_id),
    eventType: String(m.type),
    eventLabel: str(m.label),
    dateText: longDate(str(m.date_gedcom)),
    people: subjectsOf(db, m).map((id) => personLine(db, id)),
    sources: (sources.all(String(m.event_id)) as Row[]).map((s) => ({ id: String(s.id), title: String(s.title) })),
  }));
}

/** Âge au-delà duquel une personne ne peut plus être celle que nomme l'acte. */
const MAX_AGE = 100;
/** Mots permis entre le nom et un prénom (« Jean Pierre Marie DUPONT », « DUPONT, le nommé Jean »). */
const REACH = 4;
const SUGGESTED = 12;

/**
 * Personnes de l'arbre que la transcription semble nommer : leur nom de famille
 * et au moins un de leurs prénoms y sont, à quelques mots l'un de l'autre.
 * Sans celles déjà reliées, ni les sujets de l'acte, ni leurs parents, que
 * l'arbre relie déjà. Une personne née après l'acte, ou plus de cent ans avant,
 * est écartée. Ce sont des pistes : les homonymes y sont tous.
 */
export function namedInTranscription(db: DatabaseSync, sourceId: string): (PersonLine & { parents: string[] })[] {
  const source = db.prepare("SELECT transcription, document_date_sort FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId) as Row | undefined;
  const tokens = fold(String(source?.transcription ?? "")).split(/[^\p{L}\d]+/u).filter(Boolean);
  const events = eventsOfSource(db, sourceId);
  if (tokens.length === 0 || events.length === 0) return [];
  const year = yearOf(events.find((e) => e.date_sort)?.date_sort ?? source?.document_date_sort ?? null);

  const known = new Set(mentionsOfSource(db, sourceId).map((m) => m.person.id));
  const parents = db.prepare(
    "SELECT f.partner1_id, f.partner2_id FROM family_children c JOIN families f ON f.id = c.family_id AND f.deleted_at IS NULL WHERE c.child_id = ? AND c.deleted_at IS NULL",
  );
  for (const id of events.flatMap((e) => subjectsOf(db, e))) {
    known.add(id);
    for (const f of parents.all(id) as Row[]) for (const p of [f.partner1_id, f.partner2_id]) if (p) known.add(String(p));
  }

  const places = new Map<string, number[]>();
  tokens.forEach((w, i) => places.set(w, [...(places.get(w) ?? []), i]));
  /** Combien de ces prénoms sont près du nom de famille, au mieux. */
  const score = (surname: string[], given: string[]): number =>
    Math.max(
      0,
      ...(places.get(surname[0]!) ?? [])
        .filter((i) => surname.every((w, k) => tokens[i + k] === w))
        .map((i) => {
          const near = new Set([...tokens.slice(Math.max(0, i - REACH), i), ...tokens.slice(i + surname.length, i + surname.length + REACH)]);
          return given.filter((g) => near.has(g)).length;
        }),
    );
  const rows = db
    .prepare(
      `SELECT n.person_id, n.given, n.surname FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL
       WHERE n.deleted_at IS NULL AND n.given <> '' AND n.surname <> ''`,
    )
    .all() as { person_id: string; given: string; surname: string }[];
  const found = new Map<string, number>();
  for (const r of rows) {
    if (known.has(r.person_id)) continue;
    const surname = fold(r.surname).split(/[^\p{L}\d]+/u).filter(Boolean);
    if (surname.join("").length < 3) continue;
    const n = score(surname, words(r.given).map((w) => fold(w)));
    if (n > (found.get(r.person_id) ?? 0)) found.set(r.person_id, n);
  }
  return [...found.entries()]
    .map(([id, n]) => ({ id, n, birth: yearIn(db, id, BIRTH) }))
    .filter(({ birth }) => year === null || birth === null || (birth <= year && birth >= year - MAX_AGE))
    .sort((a, b) => b.n - a.n || Number(a.birth === null) - Number(b.birth === null) || (a.birth ?? 0) - (b.birth ?? 0))
    .slice(0, SUGGESTED)
    .map(({ id }) => {
      // Les prénoms des parents, pour distinguer les homonymes.
      const f = parents.get(id) as Row | undefined;
      const names = [f?.partner1_id, f?.partner2_id].filter(Boolean).map((p) => personLine(db, String(p)).given);
      return { ...personLine(db, id), parents: names.filter(Boolean) };
    });
}
