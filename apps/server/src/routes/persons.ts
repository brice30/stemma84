/**
 * Persons of the tree, under /api/persons (every signed-in user).
 *
 *   GET /      list for the left panel: main name, years, and the state of
 *              birth, marriage and death for the gauge.
 *   GET /:id   full record of one person (see ../persons/record.ts).
 *   GET /:id/documents   its records with images (see ../persons/documents.ts).
 *
 * The gauge follows the "complete event" criteria of the preferences (see
 * packages/core/src/consistency.ts, eventState).
 */
import type { FastifyPluginAsync } from "fastify";
import { eventState, shortYear, type EvidenceKind, type ResearchState } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { surnameVariants } from "../persons/surnames.ts";
import { readPreferences } from "./preferences.ts";
import { personRecord, type PersonRecord } from "../persons/record.ts";
import { countDocuments, documentsOfPerson, type PersonDocument } from "../persons/documents.ts";
import { pendingByPerson } from "../persons/pending.ts";

export interface PersonListItem {
  id: string;
  surname: string;
  given: string;
  sex: string;
  /** Year as written: "1790", "v. 1790", "av. 1802"... */
  birthYear: string | null;
  deathYear: string | null;
  /** birth, union, death: "missing" | "entered" | "complete". */
  gauge: [string, string, string];
  isPrivate: boolean;
  /** Fiche marquée « terminée » : la liste montre une pastille à la place de la jauge. */
  isComplete: boolean;
  /** Research to do and corrections not settled, for the badge ("pastille"). */
  pending: { research: number; corrections: number };
  /** Média de la photo de la personne, ou null. */
  portraitId: string | null;
  /** Variantes confirmées du nom de famille, pour la recherche ; absent s'il n'y en a pas. */
  variants?: string[];
}

interface EventRow {
  id: string;
  owner: string;
  type: string;
  date_gedcom: string | null;
  date_sort: string | null;
  place_id: string | null;
  research_state: string;
}

const BIRTH = ["BIRT", "CHR", "BAPM"];
const DEATH = ["DEAT", "BURI", "CREM"];
const UNION = ["MARR", "MARB", "MARC", "MARL"];

export const personRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async (): Promise<PersonListItem[]> => {
      const db = store.db;
      const criteria = readPreferences(store).completeness;
      const persons = db
        .prepare(
          `SELECT p.id, p.sex, p.is_private, p.is_complete, p.portrait_media_id, n.surname, n.given
           FROM persons p LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
           WHERE p.deleted_at IS NULL
           ORDER BY n.surname COLLATE NOCASE, n.given COLLATE NOCASE`,
        )
        .all() as unknown as { id: string; sex: string; is_private: number; is_complete: number; portrait_media_id: string | null; surname: string | null; given: string | null }[];

      const citations = new Map<string, EvidenceKind[]>();
      for (const c of db.prepare("SELECT event_id, evidence FROM citations WHERE event_id IS NOT NULL AND deleted_at IS NULL").all()) {
        const list = citations.get(String(c.event_id)) ?? [];
        list.push(c.evidence as EvidenceKind);
        citations.set(String(c.event_id), list);
      }
      const personEvents = db
        .prepare("SELECT id, person_id AS owner, type, date_gedcom, date_sort, place_id, research_state FROM events WHERE person_id IS NOT NULL AND deleted_at IS NULL")
        .all() as unknown as EventRow[];
      // Union events of each person, through the families where they are a partner.
      const unionEvents = db
        .prepare(
          `SELECT e.id, p.pid AS owner, e.type, e.date_gedcom, e.date_sort, e.place_id, e.research_state
           FROM events e
           JOIN (SELECT id, partner1_id AS pid FROM families WHERE deleted_at IS NULL
                 UNION ALL SELECT id, partner2_id FROM families WHERE deleted_at IS NULL) p ON p.id = e.family_id
           WHERE e.deleted_at IS NULL AND p.pid IS NOT NULL`,
        )
        .all() as unknown as EventRow[];

      const byPerson = new Map<string, EventRow[]>();
      for (const e of [...personEvents, ...unionEvents]) {
        const list = byPerson.get(e.owner) ?? [];
        list.push(e);
        byPerson.set(e.owner, list);
      }
      // Best state among the events of a kind (a sourced baptism makes the birth bar full).
      const rank = { missing: 0, entered: 1, complete: 2 } as const;
      const stateOf = (events: EventRow[], types: string[]) =>
        events
          .filter((e) => types.includes(e.type))
          .map((e) =>
            eventState(
              { date: e.date_gedcom, placeId: e.place_id, citations: citations.get(e.id) ?? [], researchState: e.research_state as ResearchState },
              criteria,
            ),
          )
          .reduce<"missing" | "entered" | "complete">((best, s) => (rank[s] > rank[best] ? s : best), "missing");
      const yearOf = (events: EventRow[], types: string[]) => {
        // The first kind listed wins: a birth date before a baptism date.
        for (const type of types) {
          const e = events.find((x) => x.type === type && x.date_gedcom);
          if (e) return shortYear(e.date_gedcom);
        }
        return null;
      };

      const pending = pendingByPerson(db);
      const variants = surnameVariants(db);
      return persons.map((p) => {
        const events = byPerson.get(p.id) ?? [];
        const spellings = variants.of(p.surname ?? "");
        return {
          id: p.id,
          surname: p.surname ?? "",
          given: p.given ?? "",
          sex: p.sex,
          birthYear: yearOf(events, BIRTH),
          deathYear: yearOf(events, DEATH),
          gauge: [stateOf(events, BIRTH), stateOf(events, UNION), stateOf(events, DEATH)],
          isPrivate: p.is_private === 1,
          isComplete: p.is_complete === 1,
          pending: pending.get(p.id) ?? { research: 0, corrections: 0 },
          portraitId: p.portrait_media_id ? String(p.portrait_media_id) : null,
          ...(spellings.length ? { variants: spellings } : {}),
        };
      });
    });

    app.get<{ Params: { id: string } }>("/:id", async (request, reply): Promise<(PersonRecord & { documentCount: number }) | void> => {
      const found = personRecord(store.db, request.params.id, readPreferences(store).completeness);
      if (!found) return reply.code(404).send({ error: "not_found" });
      const record = { ...found, documentCount: countDocuments(store.db, found.id) };
      // Un jeton (IA) ne lit pas les conclusions privées.
      return request.tokenScope ? { ...record, conclusions: record.conclusions.filter((c) => !c.isPrivate) } : record;
    });

    app.get<{ Params: { id: string } }>("/:id/documents", async (request, reply): Promise<PersonDocument[] | void> => {
      const { id } = request.params;
      if (!store.db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(id)) return reply.code(404).send({ error: "not_found" });
      return documentsOfPerson(store.db, id);
    });
  };
