/**
 * Everything shown on the record of one person: names, labels, events with
 * their places and sources, parents and siblings, unions with their events
 * and children, notes and research to do.
 *
 * Read only for now; the record is edited in a later version.
 */
import type { DatabaseSync } from "node:sqlite";
import {
  eventGaps,
  eventState,
  longDate,
  placeFullLabel,
  placeShortLabel,
  shortYear,
  type EventGap,
  type EvidenceKind,
  type Preferences,
  type ResearchState,
} from "@stemma84/core";

import { pendingByPerson } from "./pending.ts";

type GaugeValue = "missing" | "entered" | "complete";

/** Another person, as a link on the record. */
export interface PersonRef {
  id: string;
  surname: string;
  given: string;
  sex: string;
  /** "1825 – 1890", "v. 1890 –", or "". */
  years: string;
}

export interface RecordCitation {
  id: string;
  sourceId: string;
  title: string;
  callNumber: string | null;
  repository: string | null;
  url: string | null;
  evidence: string;
  quality: number;
  note: string | null;
  /** Transcription de la source, montrée à côté de l'image dans la visionneuse. */
  transcription: string | null;
  /** Images (ou PDF) de l'acte cité, montrées avec l'événement. */
  images: { id: string; fileName: string; mimeType: string }[];
}

/** « Mort, À vérifier » -> ["Mort", "À vérifier"]. */
const tagList = (v: unknown): string[] => (typeof v === "string" ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);

export interface RecordEvent {
  id: string;
  type: string;
  label: string | null;
  /** As written in GEDCOM, and in full ("vers 1890"). */
  date: string | null;
  dateText: string | null;
  /** Comparable key ("1890-00-00"), for sorting. */
  dateSort: string | null;
  time: string | null;
  place: { short: string; full: string } | null;
  placeDetail: string | null;
  /** Coordonnées : celles de la précision du lieu (hameau, rue) si connues, sinon celles de la commune. */
  map: { latitude: number; longitude: number; exact: boolean } | null;
  /** Coordonnées de la précision du lieu, telles qu'enregistrées (« 43.6754, 4.6222 »). */
  placeDetailGps: string | null;
  tags: string[];
  details: string | null;
  notes: string | null;
  researchState: string;
  isPrivate: boolean;
  state: GaugeValue;
  gaps: EventGap[];
  citations: RecordCitation[];
}

export interface PersonRecord {
  id: string;
  sex: string;
  /** Professions au fil de la vie (événements OCCU), dans l'ordre des dates, sans doublon. */
  occupations: string[];
  title: string | null;
  suffix: string | null;
  sosa: number | null;
  isPrivate: boolean;
  isComplete: boolean;
  /** Étiquettes libres (balise _ETI de Heredis). */
  tags: string[];
  labels: {
    fatherUnfindable: boolean;
    motherUnfindable: boolean;
    noDescendants: boolean;
    noUnion: boolean;
    isSecondary: boolean;
    isMarked: boolean;
    diedForFrance: boolean;
  };
  names: { given: string; surname: string; nickname: string | null; kind: string }[];
  years: string;
  gauge: [GaugeValue, GaugeValue, GaugeValue];
  events: RecordEvent[];
  /** Sources cited for the person as a whole, not for one event. */
  citations: RecordCitation[];
  parents: { familyId: string; relation: string; father: PersonRef | null; mother: PersonRef | null; siblings: PersonRef[] }[];
  unions: { familyId: string; kind: string; partner: PersonRef | null; events: RecordEvent[]; children: PersonRef[]; notes: RecordNote[] }[];
  notes: RecordNote[];
  /** Open research tasks and corrections, as in the list badge. */
  pending: { research: number; corrections: number };
  /** Média de la photo de la personne, ou null. */
  portraitId: string | null;
  research: { id: string; eventType: string | null; expectedDate: string | null; whereToSearch: string | null; url: string | null; status: string; notes: string | null }[];
}

export interface RecordNote {
  id: string;
  kind: string;
  title: string | null;
  text: string;
}

export const BIRTH = ["BIRT", "CHR", "BAPM"];
export const DEATH = ["DEAT", "BURI", "CREM"];
export const UNION = ["MARR", "MARB", "MARC", "MARL"];

const RANK = { missing: 0, entered: 1, complete: 2 } as const;

/** Best state among the events of a kind (a sourced baptism makes the birth bar full). */
export function bestState(states: GaugeValue[]): GaugeValue {
  return states.reduce<GaugeValue>((best, s) => (RANK[s] > RANK[best] ? s : best), "missing");
}

/** "1825 – 1890", "v. 1890 –", "? – 1861" or "". */
export function yearsText(birth: string | null, death: string | null): string {
  if (!birth && !death) return "";
  return death ? `${birth ?? "?"} – ${death}` : `${birth} –`;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Main date of a person for a kind of event: the first type listed wins (birth before baptism). */
function yearOf(events: { type: string; date_gedcom: unknown }[], types: string[]): string | null {
  for (const type of types) {
    const e = events.find((x) => x.type === type && x.date_gedcom);
    if (e) return shortYear(String(e.date_gedcom));
  }
  return null;
}

/** Sort events in time order; undated ones go last, in the usual order of a life. */
const LIFE_ORDER = ["BIRT", "CHR", "BAPM", "MARB", "MARC", "MARR", "MARL", "DIV", "DEAT", "BURI", "CREM"];
function byDate(a: Row, b: Row): number {
  const da = str(a.date_sort);
  const dbb = str(b.date_sort);
  if (da && dbb && da !== dbb) return da < dbb ? -1 : 1;
  if (da && !dbb) return -1;
  if (!da && dbb) return 1;
  const oa = LIFE_ORDER.indexOf(String(a.type));
  const ob = LIFE_ORDER.indexOf(String(b.type));
  return (oa === -1 ? 50 : oa) - (ob === -1 ? 50 : ob);
}

/** Returns null when the person does not exist (or was deleted). */
export function personRecord(db: DatabaseSync, id: string, criteria: Preferences["completeness"]): PersonRecord | null {
  const person = db.prepare("SELECT * FROM persons WHERE id = ? AND deleted_at IS NULL").get(id) as Row | undefined;
  if (!person) return null;

  const names = db
    .prepare("SELECT given, surname, nickname, kind FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position")
    .all(id) as Row[];

  const refCache = new Map<string, PersonRef | null>();
  const ref = (pid: unknown): PersonRef | null => {
    if (!pid) return null;
    const key = String(pid);
    if (refCache.has(key)) return refCache.get(key)!;
    const p = db
      .prepare(
        `SELECT p.id, p.sex, n.surname, n.given FROM persons p
         LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
         WHERE p.id = ? AND p.deleted_at IS NULL`,
      )
      .get(key) as Row | undefined;
    let result: PersonRef | null = null;
    if (p) {
      const ev = db.prepare("SELECT type, date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL").all(key) as { type: string; date_gedcom: unknown }[];
      result = {
        id: key,
        surname: str(p.surname) ?? "",
        given: str(p.given) ?? "",
        sex: String(p.sex),
        years: yearsText(yearOf(ev, BIRTH), yearOf(ev, DEATH)),
      };
    }
    refCache.set(key, result);
    return result;
  };

  const imagesOf = db.prepare("SELECT id, path, mime_type FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position, created_at");
  const citationsFor = (column: "event_id" | "person_id" | "family_id", ownerId: string, onlyDirectOwner = false): RecordCitation[] =>
    (
      db
        .prepare(
          `SELECT c.id, c.source_id, c.evidence, c.quality, c.note, s.title, s.call_number, s.url, s.transcription, r.name AS repository
           FROM citations c JOIN sources s ON s.id = c.source_id
           LEFT JOIN repositories r ON r.id = s.repository_id
           WHERE c.${column} = ? AND c.deleted_at IS NULL ${onlyDirectOwner ? "AND c.event_id IS NULL" : ""}
           ORDER BY s.title`,
        )
        .all(ownerId) as Row[]
    ).map((c) => ({
      id: String(c.id),
      sourceId: String(c.source_id),
      title: String(c.title),
      callNumber: str(c.call_number),
      repository: str(c.repository),
      url: str(c.url),
      evidence: String(c.evidence),
      quality: Number(c.quality),
      note: str(c.note),
      transcription: str(c.transcription),
      images: (imagesOf.all(String(c.source_id)) as Row[]).map((m) => ({ id: String(m.id), fileName: String(m.path).split("/").pop()!, mimeType: String(m.mime_type) })),
    }));

  const toEvent = (e: Row): RecordEvent => {
    const citations = citationsFor("event_id", String(e.id));
    const facts = {
      date: str(e.date_gedcom),
      placeId: str(e.place_id),
      citations: citations.map((c) => c.evidence as EvidenceKind),
      researchState: e.research_state as ResearchState,
    };
    const place = e.place_name
      ? {
          short: placeShortLabel({ name: String(e.place_name), departmentCode: str(e.department_code) ?? undefined, country: str(e.country) ?? undefined }),
          full: placeFullLabel({
            name: String(e.place_name),
            postalCode: str(e.postal_code) ?? undefined,
            departmentName: str(e.department_name) ?? undefined,
            regionName: str(e.region_name) ?? undefined,
            country: str(e.country) ?? undefined,
          }),
        }
      : null;
    return {
      id: String(e.id),
      type: String(e.type),
      label: str(e.label),
      date: str(e.date_gedcom),
      dateText: longDate(str(e.date_gedcom)),
      dateSort: str(e.date_sort),
      time: str(e.time),
      place,
      placeDetail: str(e.place_detail),
      map:
        e.place_detail_latitude !== null && e.place_detail_longitude !== null
          ? { latitude: Number(e.place_detail_latitude), longitude: Number(e.place_detail_longitude), exact: true }
          : e.place_latitude !== null && e.place_longitude !== null && e.place_latitude !== undefined
            ? { latitude: Number(e.place_latitude), longitude: Number(e.place_longitude), exact: false }
            : null,
      placeDetailGps: e.place_detail_latitude !== null && e.place_detail_longitude !== null ? `${e.place_detail_latitude}, ${e.place_detail_longitude}` : null,
      tags: tagList(e.tags),
      details: str(e.details),
      notes: str(e.notes),
      researchState: String(e.research_state),
      isPrivate: e.is_private === 1,
      state: eventState(facts, criteria),
      /** Ce qui manque pour que l'événement soit complet (infobulle du point orange). */
      gaps: eventGaps(facts, criteria),
      citations,
    };
  };

  const eventsOf = (column: "person_id" | "family_id", ownerId: string): RecordEvent[] =>
    (
      db
        .prepare(
          `SELECT e.*, pl.name AS place_name, pl.postal_code, pl.department_code, pl.department_name, pl.region_name, pl.country,
                  pl.latitude AS place_latitude, pl.longitude AS place_longitude
           FROM events e LEFT JOIN places pl ON pl.id = e.place_id
           WHERE e.${column} = ? AND e.deleted_at IS NULL`,
        )
        .all(ownerId) as Row[]
    )
      .sort(byDate)
      .map(toEvent);

  const notesOf = (column: "person_id" | "family_id", ownerId: string): RecordNote[] =>
    (db.prepare(`SELECT id, kind, title, text FROM notes WHERE ${column} = ? AND deleted_at IS NULL ORDER BY created_at`).all(ownerId) as Row[]).map((n) => ({
      id: String(n.id),
      kind: String(n.kind),
      title: str(n.title),
      text: String(n.text),
    }));

  const childrenOf = (familyId: string): PersonRef[] =>
    (db.prepare("SELECT child_id FROM family_children WHERE family_id = ? AND deleted_at IS NULL ORDER BY position").all(familyId) as Row[])
      .map((c) => ref(c.child_id))
      .filter((c): c is PersonRef => c !== null);

  const events = eventsOf("person_id", id);

  const parents = (
    db
      .prepare(
        `SELECT fc.family_id, fc.relation, f.partner1_id, f.partner2_id FROM family_children fc
         JOIN families f ON f.id = fc.family_id AND f.deleted_at IS NULL
         WHERE fc.child_id = ? AND fc.deleted_at IS NULL`,
      )
      .all(id) as Row[]
  ).map((f) => {
    const a = ref(f.partner1_id);
    const b = ref(f.partner2_id);
    // partner1 is the husband in GEDCOM, but go by sex when it is known.
    const [father, mother] = a?.sex === "F" || b?.sex === "M" ? [b, a] : [a, b];
    return {
      familyId: String(f.family_id),
      relation: String(f.relation),
      father,
      mother,
      siblings: childrenOf(String(f.family_id)).filter((c) => c.id !== id),
    };
  });

  const unionRows = db
    .prepare("SELECT id, kind, partner1_id, partner2_id FROM families WHERE (partner1_id = ? OR partner2_id = ?) AND deleted_at IS NULL")
    .all(id, id) as Row[];
  const unions = unionRows
    .map((f) => ({
      familyId: String(f.id),
      kind: String(f.kind),
      partner: ref(f.partner1_id === id ? f.partner2_id : f.partner1_id),
      events: eventsOf("family_id", String(f.id)),
      children: childrenOf(String(f.id)),
      notes: notesOf("family_id", String(f.id)),
    }))
    // Unions in time order, by their first dated event; undated ones last.
    .sort((a, b) => {
      const da = a.events.find((e) => e.dateSort)?.dateSort ?? "9999";
      const dbb = b.events.find((e) => e.dateSort)?.dateSort ?? "9999";
      return da < dbb ? -1 : da > dbb ? 1 : 0;
    });

  const unionEvents = unions.flatMap((u) => u.events);
  const stateOf = (list: RecordEvent[], types: string[]) => bestState(list.filter((e) => types.includes(e.type)).map((e) => e.state));

  const research = (
    db
      .prepare(
        `SELECT id, event_type, expected_date, where_to_search, url, status, notes FROM research_tasks
         WHERE (person_id = ? OR family_id IN (${unionRows.map(() => "?").join(",") || "NULL"})) AND deleted_at IS NULL
         ORDER BY priority, created_at`,
      )
      .all(id, ...unionRows.map((f) => String(f.id))) as Row[]
  ).map((r) => ({
    id: String(r.id),
    eventType: str(r.event_type),
    expectedDate: str(r.expected_date),
    whereToSearch: str(r.where_to_search),
    url: str(r.url),
    status: String(r.status),
    notes: str(r.notes),
  }));

  const rawEvents = events.map((e) => ({ type: e.type, date_gedcom: e.date }));
  return {
    id,
    sex: String(person.sex),
    occupations: [...new Set(events.filter((e) => e.type === "OCCU" && e.label).map((e) => e.label!))],
    title: str(person.title),
    suffix: str(person.suffix),
    sosa: person.sosa === null ? null : Number(person.sosa),
    isPrivate: person.is_private === 1,
    portraitId: str(person.portrait_media_id),
    isComplete: person.is_complete === 1,
    tags: tagList(person.tags),
    labels: {
      fatherUnfindable: person.father_unfindable === 1,
      motherUnfindable: person.mother_unfindable === 1,
      noDescendants: person.no_descendants === 1,
      noUnion: person.no_union === 1,
      isSecondary: person.is_secondary === 1,
      isMarked: person.is_marked === 1,
      diedForFrance: person.died_for_france === 1,
    },
    names: names.map((n) => ({ given: String(n.given), surname: String(n.surname), nickname: str(n.nickname), kind: String(n.kind) })),
    years: yearsText(yearOf(rawEvents, BIRTH), yearOf(rawEvents, DEATH)),
    gauge: [stateOf(events, BIRTH), stateOf(unionEvents, UNION), stateOf(events, DEATH)],
    events,
    citations: citationsFor("person_id", id, true),
    parents,
    unions,
    notes: notesOf("person_id", id),
    pending: pendingByPerson(db, id).get(id) ?? { research: 0, corrections: 0 },
    research,
  };
}
