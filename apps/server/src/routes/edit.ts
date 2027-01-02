/**
 * Editing the tree (owner and editors). Every change goes through
 * ../tree/write.ts, so that it is versioned and journaled.
 *
 *   POST   /api/persons             new person {given, surname, sex}, with an empty birth -> {id}
 *   PATCH  /api/persons/:id         identity: names, sex, occupation, labels...
 *   DELETE /api/persons/:id         deletes the person, their events and notes,
 *                                   and their links to families; a union left empty goes too
 *   POST   /api/events              new event of a person or a couple -> {id}; a birth or a
 *                                   death fills the empty one the person already has
 *   PATCH  /api/events/:id          changes an event
 *   DELETE /api/events/:id
 *   POST   /api/notes               new note of a person or a couple -> {id}
 *   PATCH  /api/notes/:id
 *   DELETE /api/notes/:id
 *   GET    /api/places              places of the tree, for the place field
 *
 * Dates are sent as typed ("vers 1890", "13 frimaire an II") and stored in
 * GEDCOM (see parseDateInput in packages/core/src/dates.ts). Names and places
 * are capitalised as the preferences say (entry-format.ts).
 */
import { forgetInDeeds } from "../deeds/deeds.ts";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import {
  dateSortKey,
  fold,
  parseAgeInput,
  formatGivenNames,
  formatPlaceName,
  formatSurname,
  parseDateInput,
  parseTimeInput,
  placeFullLabel,
  placeShortLabel,
  RESEARCH_STATES,
  type Preferences,
} from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { requireRole, treeSeenBy } from "../auth/guard.ts";
import { branchMembers } from "../privacy/branch.ts";
import { changesOutside, namesOutside } from "../privacy/branch-edit.ts";
import { readPreferences } from "./preferences.ts";
import { splitOccupationEvent } from "../persons/occupations.ts";
import { isEmptyUnion } from "../persons/empty-unions.ts";
import { addVitalEvent, emptyVitalEvent } from "../persons/vital-events.ts";
import { beginRevision, deleteRow, endRevision, exists, insertRow, transaction, updateRow, type RevisionInfo, type Values } from "../tree/write.ts";
import { lastChangeSeq, refreshSourceTitles, sourcesTouchedSince } from "../sources/titles.ts";
import { eventsWithCitationChanges, followCitations } from "../research/auto.ts";
import { catalogueCommune } from "../catalogues/lookup.ts";
import { PARTICIPANT_ROLES } from "../persons/mentions.ts";

export type Body = Record<string, unknown>;

export class Invalid extends Error {
  readonly code: string;
  constructor(code = "invalid") {
    super(code);
    this.code = code;
  }
}

export const text = (v: unknown, max = 2000): string | null => {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new Invalid();
  const s = v.trim();
  if (s.length > max) throw new Invalid();
  return s === "" ? null : s;
};
/** Étiquettes libres : « Mort, À vérifier » ou ["Mort", "À vérifier"] -> « Mort, À vérifier ». */
export const tags = (v: unknown): string | null => {
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : v === null || v === undefined ? [] : null;
  if (!list || list.some((x) => typeof x !== "string")) throw new Invalid();
  const clean = [...new Set((list as string[]).map((x) => x.trim()).filter(Boolean))];
  if (clean.some((x) => x.length > 60) || clean.length > 30) throw new Invalid();
  return clean.length ? clean.join(", ") : null;
};
/**
 * Coordonnées GPS tapées : « 43.6754, 4.6222 », « 43.6754 4.6222 » ou, avec la
 * virgule décimale française, « 43,6754 ; 4,6222 ». Vide -> [null, null].
 */
export const gps = (v: unknown): [number | null, number | null] => {
  const value = text(v, 60);
  if (!value) return [null, null];
  const parts = value.includes(";") ? value.split(";").map((x) => x.trim().replace(",", ".")) : value.split(/\s*,\s*|\s+/);
  const [lat, lon] = parts.length === 2 ? parts.map(Number) : [NaN, NaN];
  if (!(Math.abs(lat!) <= 90 && Math.abs(lon!) <= 180)) throw new Invalid("bad_gps");
  return [lat!, lon!];
};
const flag = (v: unknown): number => {
  if (typeof v !== "boolean") throw new Invalid();
  return v ? 1 : 0;
};
export const has = (body: Body, key: string) => Object.prototype.hasOwnProperty.call(body, key);

const LABELS: Record<string, string> = {
  fatherUnfindable: "father_unfindable",
  motherUnfindable: "mother_unfindable",
  noDescendants: "no_descendants",
  noUnion: "no_union",
  isSecondary: "is_secondary",
  isMarked: "is_marked",
  diedForFrance: "died_for_france",
};

export function names(prefs: Preferences) {
  const ex = prefs.exceptions;
  return {
    surname: (s: string) => formatSurname(s, false, ex.surnames.enabled ? ex.surnames.words : []),
    given: (s: string) => formatGivenNames(s, ex.givenNames.enabled ? ex.givenNames.words : []),
    place: (s: string) => formatPlaceName(s, false, ex.places.enabled ? ex.places.words : []),
  };
}

/** Columns of an event from the request; only the fields sent are changed. */
function eventValues(db: DatabaseSync, body: Body, prefs: Preferences, eventId?: string): Values {
  const v: Values = {};
  if (has(body, "type")) {
    if (typeof body.type !== "string" || !/^(_?[A-Z]{3,5})$/.test(body.type)) throw new Invalid();
    v.type = body.type;
  }
  if (has(body, "label")) v.label = text(body.label, 200);
  if (has(body, "date")) {
    const typed = text(body.date, 100) ?? "";
    const gedcom = parseDateInput(typed, prefs.entry.dateOrder);
    if (gedcom === null) throw new Invalid("date_unreadable");
    v.date_gedcom = gedcom || null;
    v.date_sort = gedcom ? dateSortKey(gedcom) : null;
  }
  if (has(body, "time")) {
    const typed = text(body.time, 40);
    const time = parseTimeInput(typed);
    // Une heure importée telle quelle (« vers 4 h ») ne bloque pas la modification du reste.
    if (time !== null) v.time = time || null;
    else if (!eventId || db.prepare("SELECT time FROM events WHERE id = ?").get(eventId)?.time !== typed) throw new Invalid("time_unreadable");
  }
  if (has(body, "placeId") || has(body, "placeName")) v.place_id = placeFor(db, body, prefs);
  if (has(body, "placeDetail")) v.place_detail = text(body.placeDetail, 200);
  if (has(body, "placeDetailGps")) [v.place_detail_latitude, v.place_detail_longitude] = gps(body.placeDetailGps);
  // Subdivision déjà placée ailleurs dans l'arbre (même lieu, même hameau ou adresse) : elle garde ses coordonnées.
  if (typeof v.place_detail === "string" && typeof v.place_id === "string" && v.place_detail_latitude == null) {
    const known = db
      .prepare(
        `SELECT place_detail_latitude AS lat, place_detail_longitude AS lon FROM events
         WHERE place_id = ? AND lower(trim(place_detail)) = lower(trim(?)) AND place_detail_latitude IS NOT NULL AND deleted_at IS NULL
         ORDER BY updated_at DESC LIMIT 1`,
      )
      .get(v.place_id, v.place_detail) as { lat: number; lon: number } | undefined;
    if (known) [v.place_detail_latitude, v.place_detail_longitude] = [known.lat, known.lon];
  }
  if (has(body, "tags")) v.tags = tags(body.tags);
  if (has(body, "details")) v.details = text(body.details, 4000);
  // Âge déclaré dans l'acte : « 35 ans », « 3 mois », « environ 40 ans »… (voir core/ages.ts).
  for (const [field, column] of [["age", "age"], ["husbandAge", "husband_age"], ["wifeAge", "wife_age"]] as const) {
    if (has(body, field)) v[column] = parseAgeInput(text(body[field], 60)) || null;
  }
  if (has(body, "notes")) v.notes = text(body.notes, 20000);
  if (has(body, "researchState")) {
    if (!RESEARCH_STATES.includes(body.researchState as never)) throw new Invalid();
    v.research_state = body.researchState as string;
  }
  if (has(body, "isPrivate")) v.is_private = flag(body.isPrivate);
  return v;
}

/**
 * The place chosen in the list, or a place typed by hand (found by name, or created).
 * placeDepartment or placeCountry say which of the places of that name was chosen
 * while typing (Vienne (38) or Vienne in Austria): the place of the tree that matches,
 * or a new one, filled from the catalogue of communes for a French department.
 * placeFound: the place found on OpenStreetMap or at the IGN (postal code,
 * department and region names, coordinates), used when the place is created.
 */
export function placeFor(db: DatabaseSync, body: Body, prefs: Preferences): string | null {
  const id = text(body.placeId, 100);
  if (id) {
    if (!exists(db, "places", id)) throw new Invalid();
    return id;
  }
  const typed = text(body.placeName, 200);
  if (!typed) return null;
  const name = names(prefs).place(typed);
  const department = text(body.placeDepartment, 20)?.toUpperCase() ?? null;
  if (department && !/^(\d{2,3}|2[AB])$/.test(department)) throw new Invalid("bad_department");
  const country = department ? null : text(body.placeCountry, 100);
  const online = foundPlace(body.placeFound);
  if (department) {
    const twin = db
      .prepare("SELECT id FROM places WHERE name = ? COLLATE NOCASE AND department_code = ? AND deleted_at IS NULL ORDER BY created_at LIMIT 1")
      .get(name, department);
    if (twin) return String(twin.id);
    const c = catalogueCommune(name, department);
    return insertRow(db, "places", {
      name,
      department_code: department,
      department_name: c?.departmentName ?? online?.department_name ?? null,
      region_name: c?.regionName ?? online?.region_name ?? null,
      postal_code: c?.postalCode ?? online?.postal_code ?? null,
      country: c?.country ?? "France",
      latitude: online?.latitude ?? c?.latitude ?? null,
      longitude: online?.longitude ?? c?.longitude ?? null,
      keep_case: 0,
    });
  }
  if (country) {
    const candidates = db.prepare("SELECT id, country FROM places WHERE name = ? COLLATE NOCASE AND deleted_at IS NULL ORDER BY created_at").all(name);
    const twin = candidates.find((p) => fold(String(p.country ?? "")) === fold(country));
    if (twin) return String(twin.id);
    return insertRow(db, "places", { name, country, keep_case: 0, ...online });
  }
  const found = db.prepare("SELECT id FROM places WHERE name = ? COLLATE NOCASE AND deleted_at IS NULL ORDER BY created_at LIMIT 1").get(name);
  if (found) return String(found.id);
  return insertRow(db, "places", { name, country: "France", keep_case: 0 });
}

/** Champs d'un lieu trouvé en ligne (placeFound), vérifiés. */
function foundPlace(value: unknown): Values | null {
  if (!value || typeof value !== "object") return null;
  const f = value as Body;
  const lat = Number(f.latitude);
  const lon = Number(f.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Invalid("bad_gps");
  return {
    postal_code: text(f.postalCode, 10),
    department_name: text(f.departmentName, 100),
    region_name: text(f.regionName, 100),
    latitude: lat,
    longitude: lon,
  };
}

/** Person or couple the new event or note belongs to. */
function owner(db: DatabaseSync, body: Body): Values {
  const personId = text(body.personId, 100);
  const familyId = text(body.familyId, 100);
  if ((personId === null) === (familyId === null)) throw new Invalid();
  if (personId && !exists(db, "persons", personId)) throw new Invalid("not_found");
  if (familyId && !exists(db, "families", familyId)) throw new Invalid("not_found");
  return { person_id: personId, family_id: familyId };
}

function deletePerson(db: DatabaseSync, id: string): boolean {
  if (!exists(db, "persons", id)) return false;
  const ids = (sql: string, ...params: string[]) => (db.prepare(sql).all(...params) as { id: string }[]).map((r) => r.id);
  for (const e of ids("SELECT id FROM events WHERE person_id = ? AND deleted_at IS NULL", id)) deleteEvent(db, e);
  for (const table of ["person_names", "notes", "research_tasks", "citations", "media_links", "event_participants", "conclusions"]) {
    for (const row of ids(`SELECT id FROM ${table} WHERE person_id = ? AND deleted_at IS NULL`, id)) deleteRow(db, table, row);
  }
  // La liste du recensement reste telle qu'elle est écrite : seulement sans fiche.
  for (const line of ids("SELECT id FROM census_lines WHERE person_id = ? AND deleted_at IS NULL", id)) updateRow(db, "census_lines", line, { person_id: null });
  forgetInDeeds(db, id);
  for (const link of ids("SELECT id FROM family_children WHERE child_id = ? AND deleted_at IS NULL", id)) deleteRow(db, "family_children", link);
  // The person leaves their couples; a couple left with nobody is deleted too.
  for (const f of db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE (partner1_id = ? OR partner2_id = ?) AND deleted_at IS NULL").all(id, id)) {
    const familyId = String(f.id);
    const other = f.partner1_id === id ? f.partner2_id : f.partner1_id;
    const children = db.prepare("SELECT COUNT(*) AS n FROM family_children WHERE family_id = ? AND deleted_at IS NULL").get(familyId);
    if (!other && Number(children?.n ?? 0) === 0) {
      for (const e of ids("SELECT id FROM events WHERE family_id = ? AND deleted_at IS NULL", familyId)) deleteEvent(db, e);
      for (const n of ids("SELECT id FROM notes WHERE family_id = ? AND deleted_at IS NULL", familyId)) deleteRow(db, "notes", n);
      deleteRow(db, "families", familyId);
    } else {
      updateRow(db, "families", familyId, f.partner1_id === id ? { partner1_id: null } : { partner2_id: null });
      // The other spouse would keep a union holding nothing at all (a duplicate spouse just deleted).
      if (isEmptyUnion(db, familyId)) deleteRow(db, "families", familyId);
    }
  }
  return deleteRow(db, "persons", id);
}

export function deleteEvent(db: DatabaseSync, id: string): boolean {
  for (const table of ["citations", "event_participants", "media_links"]) {
    for (const row of db.prepare(`SELECT id FROM ${table} WHERE event_id = ? AND deleted_at IS NULL`).all(id)) deleteRow(db, table, String(row.id));
  }
  for (const row of db.prepare("SELECT id FROM census_lines WHERE event_id = ? AND deleted_at IS NULL").all(id)) updateRow(db, "census_lines", String(row.id), { event_id: null });
  for (const row of db.prepare("SELECT id FROM census_households WHERE previous_event_id = ? AND deleted_at IS NULL").all(id)) updateRow(db, "census_households", String(row.id), { previous_event_id: null });
  return deleteRow(db, "events", id);
}

/**
 * Ce qui suit de soi-même un enregistrement, depuis la ligne `since` du journal ;
 * rend les sources touchées. Aussi pour l'essai à blanc d'un acte (acts/preview.ts).
 */
export function settle(db: DatabaseSync, since: number): Set<string> {
  const touched = sourcesTouchedSince(db, since);
  refreshSourceTitles(db, touched);
  // Les recherches suivent les sources des actes : trouvées quand l'acte est cité, rouvertes sinon.
  followCitations(db, eventsWithCitationChanges(db, since));
  return touched;
}

/** Runs a change for an editor; turns Invalid into 400 / 404 / 422 answers. */
/**
 * Une proposition de l'IA acceptée est rejouée avec cet en-tête (routes/proposals.ts) :
 * la révision dit alors « proposition de l'IA », avec son résumé.
 */
export const PROPOSAL_HEADER = "x-stemma-proposal";

/** Qui fait la modification, et pourquoi : pour l'historique (révisions). */
function revisionOf(store: Store, request: FastifyRequest, meta?: RevisionInfo): RevisionInfo {
  const user = { userId: request.user?.id ?? null, username: request.user?.username ?? null };
  if (meta) return { ...user, ...meta };
  const proposal = request.headers[PROPOSAL_HEADER];
  if (typeof proposal === "string" && proposal) {
    const p = store.realDb.prepare("SELECT summary FROM proposals WHERE id = ?").get(proposal) as { summary: string } | undefined;
    if (p) return { ...user, kind: "proposal", summary: p.summary };
  }
  return user;
}

export function edit(
  store: Store,
  request: FastifyRequest,
  reply: FastifyReply,
  work: (db: DatabaseSync, body: Body, prefs: Preferences) => unknown,
  meta?: RevisionInfo,
) {
  if (!requireRole(request, reply, "owner", "editor")) return;
  const body = (request.body ?? {}) as Body;
  if (typeof body !== "object" || Array.isArray(body)) return reply.code(400).send({ error: "invalid" });
  // Éditeur limité à une branche : rien ne doit toucher le reste de l'arbre (privacy/branch-edit.ts).
  const branch = request.user!.branch;
  const visible = branch ? treeSeenBy(request, store) : null;
  if (visible && namesOutside(store.db, visible, request.params, body)) return reply.code(403).send({ error: "outside_branch" });
  try {
    let touched = new Set<string>();
    const result = transaction(store.db, () => {
      // Tout ce que cet enregistrement change forme une révision de l'historique.
      beginRevision(revisionOf(store, request, meta));
      try {
        const since = lastChangeSeq(store.db);
        const before = branch ? branchMembers(store.db, branch) : null;
        const outcome = work(store.db, body, readPreferences(store));
        const refusal = branch && changesOutside(store.db, visible!, branch, before!, since);
        if (refusal) throw new Invalid(refusal);
        // Les titres des sources suivent les noms, les événements et les citations.
        if (outcome !== false) {
          touched = settle(store.db, since);
        }
        return outcome;
      } finally {
        endRevision();
      }
    });
    // Après l'enregistrement : les noms des images suivent (voir renameSourceImages).
    if (result !== false && touched.size) store.onSourcesChanged?.(touched);
    if (result === false) return reply.code(404).send({ error: "not_found" });
    return result ?? { ok: true };
  } catch (error) {
    if (error instanceof Invalid) {
      const status = error.code === "not_found" || error.code === "household_not_found" ? 404 : error.code === "invalid" ? 400 : error.code === "outside_branch" || error.code === "branch_link" ? 403 : 422;
      return reply.code(status).send({ error: error.code });
    }
    throw error;
  }
}

type WithId = { Params: { id: string } };

export const personEditRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const format = names(prefs);
        const sex = body.sex ?? "U";
        if (!["M", "F", "U"].includes(sex as string)) throw new Invalid();
        const given = text(body.given, 200);
        const surname = text(body.surname, 200);
        if (!given && !surname) throw new Invalid("name_required");
        const id = insertRow(db, "persons", { sex: sex as string, signature: prefs.entry.defaultSignature });
        insertRow(db, "person_names", { person_id: id, position: 0, given: given ? format.given(given) : "", surname: surname ? format.surname(surname) : "", kind: "birth" });
        addVitalEvent(db, id, "BIRT", prefs);
        return { id };
      }),
    );

    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const id = request.params.id;
        if (!exists(db, "persons", id)) return false;
        const format = names(prefs);
        const person: Values = {};
        if (has(body, "sex")) {
          if (!["M", "F", "U"].includes(body.sex as string)) throw new Invalid();
          person.sex = body.sex as string;
        }
        if (has(body, "occupation")) person.occupation = text(body.occupation, 200);
        if (has(body, "title")) person.title = text(body.title, 200);
        if (has(body, "isPrivate")) person.is_private = flag(body.isPrivate);
        if (has(body, "isComplete")) person.is_complete = flag(body.isComplete);
        if (has(body, "tags")) person.tags = tags(body.tags);
        if (has(body, "labels")) {
          const labels = body.labels as Body;
          if (typeof labels !== "object" || labels === null) throw new Invalid();
          for (const [key, column] of Object.entries(LABELS)) if (has(labels, key)) person[column] = flag(labels[key]);
        }
        updateRow(db, "persons", id, person);

        const name: Values = {};
        if (has(body, "given")) name.given = format.given(text(body.given, 200) ?? "");
        if (has(body, "surname")) name.surname = format.surname(text(body.surname, 200) ?? "");
        if (has(body, "nickname")) name.nickname = text(body.nickname, 200);
        if (Object.keys(name).length > 0) {
          const main = db.prepare("SELECT id, given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(id);
          const given = (name.given ?? main?.given ?? "") as string;
          const surname = (name.surname ?? main?.surname ?? "") as string;
          if (!given && !surname) throw new Invalid("name_required");
          if (main) updateRow(db, "person_names", String(main.id), name);
          else insertRow(db, "person_names", { person_id: id, position: 0, kind: "birth", given, surname, nickname: (name.nickname ?? null) as string | null });
        }
        return { ok: true };
      }),
    );

    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deletePerson(db, request.params.id) && { ok: true }));
  };

export const eventRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const values = eventValues(db, body, prefs);
        if (!values.type) throw new Invalid();
        // Une profession n'est pas une recherche : par défaut, aucun état de recherche.
        if (!has(body, "researchState")) values.research_state = values.type === "OCCU" ? "none" : prefs.entry.defaultResearchState;
        const who = owner(db, body);
        // Une naissance ou un décès encore vide se complète, au lieu d'être doublé.
        const empty = who.person_id ? emptyVitalEvent(db, String(who.person_id), String(values.type)) : null;
        if (empty) updateRow(db, "events", empty, values);
        const id = empty ?? insertRow(db, "events", { ...who, ...values });
        // « Menuisier, Cultivateur » : un événement par métier ; l'identifiant rendu est celui du premier.
        splitOccupationEvent(db, id);
        return { id };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        if (!updateRow(db, "events", request.params.id, eventValues(db, body, prefs, request.params.id))) return false;
        if (has(body, "label") || has(body, "type")) splitOccupationEvent(db, request.params.id);
        return { ok: true };
      }),
    );
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteEvent(db, request.params.id) && { ok: true }));
  };

/**
 * Personnes nommées dans l'acte d'un événement (persons/mentions.ts).
 *
 *   POST   /api/participants      { eventId, personId, role, note } -> {id} ; le même lien n'est pas créé deux fois
 *   PATCH  /api/participants/:id  { role, note }
 *   DELETE /api/participants/:id
 */
export const participantRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const values = (body: Body): Values => {
      const v: Values = {};
      if (has(body, "role")) {
        if (typeof body.role !== "string" || !PARTICIPANT_ROLES.includes(body.role)) throw new Invalid();
        v.role = body.role;
      }
      if (has(body, "note")) v.note = text(body.note, 1000);
      return v;
    };
    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const eventId = text(body.eventId, 100);
        const personId = text(body.personId, 100);
        if (!eventId || !personId || !exists(db, "events", eventId) || !exists(db, "persons", personId)) throw new Invalid("not_found");
        const link: Values = { role: "other", ...values(body) };
        // Le sujet de l'acte y est déjà : il n'en est pas aussi le témoin.
        const subject = db
          .prepare("SELECT 1 FROM events e LEFT JOIN families f ON f.id = e.family_id WHERE e.id = ? AND ? IN (e.person_id, f.partner1_id, f.partner2_id)")
          .get(eventId, personId);
        if (subject) throw new Invalid("participant_is_subject");
        const same = db.prepare("SELECT id FROM event_participants WHERE event_id = ? AND person_id = ? AND role = ? AND deleted_at IS NULL").get(eventId, personId, String(link.role));
        if (same) {
          if (link.note) updateRow(db, "event_participants", String(same.id), { note: link.note });
          return { id: String(same.id) };
        }
        return { id: insertRow(db, "event_participants", { event_id: eventId, person_id: personId, ...link }) };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db, body) => updateRow(db, "event_participants", request.params.id, values(body)) && { ok: true }));
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "event_participants", request.params.id) && { ok: true }));
  };

export const noteRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const values = (body: Body): Values => {
      const v: Values = {};
      if (has(body, "title")) v.title = text(body.title, 200);
      if (has(body, "text")) v.text = text(body.text, 100000) ?? "";
      if (has(body, "isPrivate")) v.is_private = flag(body.isPrivate);
      return v;
    };
    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const v = values(body);
        if (!v.text) throw new Invalid();
        return { id: insertRow(db, "notes", { kind: "general", ...owner(db, body), ...v }) };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db, body) => updateRow(db, "notes", request.params.id, values(body)) && { ok: true }));
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "notes", request.params.id) && { ok: true }));
  };

export const placeRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async () =>
      (
        store.db
          .prepare("SELECT id, name, postal_code, department_code, department_name, region_name, country FROM places WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE")
          .all() as Record<string, string | null>[]
      ).map((p) => {
        const parts = {
          name: p.name!,
          postalCode: p.postal_code ?? undefined,
          departmentCode: p.department_code ?? undefined,
          departmentName: p.department_name ?? undefined,
          regionName: p.region_name ?? undefined,
          country: p.country ?? undefined,
        };
        return { id: p.id!, name: p.name!, short: placeShortLabel(parts), full: placeFullLabel(parts) };
      }),
    );
  };
