/**
 * Carte des lieux (écran Lieux), inspirée de la carte de Gramps Web et des
 * vues « Géographie » de Gramps :
 *
 *   GET    /api/places/map                lieux de l'arbre, placés ou non, et leurs événements (catégorie, année, personnes)
 *          ?person=…&scope=ancestors|descendants   seulement les ancêtres ou les descendants d'une personne (elle comprise)
 *   GET    /api/places/:id/events         un lieu et ce qui s'y est passé, avec les personnes
 *   GET    /api/places/journey?id=…       les lieux de la vie d'une personne, dans l'ordre
 *   GET    /api/places/catalogue?q=…      communes du catalogue (actuelles et anciennes), pour créer un lieu
 *   POST   /api/places                    { name, postalCode, departmentCode, departmentName, regionName, country, gps } -> {id}
 *   PATCH  /api/places/:id                mêmes champs ; { gps: "" } retire le lieu de la carte
 *   DELETE /api/places/:id                seulement s'il ne sert à aucun événement ni recherche
 *   POST   /api/places/complete           placer d'un coup les communes connues du catalogue
 *
 * Les coordonnées d'un événement sont celles de sa précision (hameau, rue)
 * quand Heredis les a données, sinon celles de la commune.
 */
import type { FastifyPluginAsync } from "fastify";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { fold, longDate, placeFullLabel, placeShortLabel, type Preferences } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { deleteRow, insertRow, updateRow, type Values } from "../tree/write.ts";
import { edit, gps, has, Invalid, names, text, type Body } from "./edit.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Catégories d'événements, pour les filtres et la couleur des points. */
export type EventCategory = "birth" | "union" | "death" | "other";
const CATEGORIES: Record<string, EventCategory> = {
  BIRT: "birth", BAPM: "birth", CHR: "birth",
  MARR: "union", MARB: "union", MARC: "union", MARL: "union", MARS: "union", ENGA: "union", DIV: "union", DIVF: "union", ANUL: "union",
  DEAT: "death", BURI: "death", CREM: "death",
};
export const categoryOf = (type: string): EventCategory => CATEGORIES[type] ?? "other";

/** Année d'une clé de tri (« 1890-00-00 » -> 1890), ou null. */
const yearOf = (sort: unknown): number | null => {
  const y = Number(String(sort ?? "").slice(0, 4));
  return y > 0 ? y : null;
};

export interface MapPlace {
  id: string;
  short: string;
  full: string;
  latitude: number | null;
  longitude: number | null;
  /** Champs du lieu, pour le modifier. */
  name: string;
  postalCode: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  regionName: string | null;
  country: string;
}
/** Un événement réduit à ce que la carte filtre et montre ; coordonnées propres s'il a une précision placée. */
export interface MapEvent {
  placeId: string;
  /** Les personnes de l'événement (une, ou les deux membres du couple). */
  people: string[];
  category: EventCategory;
  year: number | null;
  detail: string | null;
  latitude: number | null;
  longitude: number | null;
}

function labels(p: Row): { short: string; full: string } {
  const parts = {
    name: String(p.name),
    postalCode: str(p.postal_code) ?? undefined,
    departmentCode: str(p.department_code) ?? undefined,
    departmentName: str(p.department_name) ?? undefined,
    regionName: str(p.region_name) ?? undefined,
    country: str(p.country) ?? undefined,
  };
  return { short: placeShortLabel(parts), full: placeFullLabel(parts) };
}

function placeOut(p: Row): MapPlace {
  return {
    id: String(p.id),
    ...labels(p),
    latitude: num(p.latitude),
    longitude: num(p.longitude),
    name: String(p.name),
    postalCode: str(p.postal_code),
    departmentCode: str(p.department_code),
    departmentName: str(p.department_name),
    regionName: str(p.region_name),
    country: str(p.country) ?? "France",
  };
}

/** Champs d'un lieu envoyés par le formulaire. */
function placeValues(body: Body, prefs: Preferences, creating: boolean): Values {
  const v: Values = {};
  if (creating || has(body, "name")) {
    const name = text(body.name, 200);
    if (!name) throw new Invalid("name_required");
    v.name = names(prefs).place(name);
  }
  if (has(body, "postalCode")) v.postal_code = text(body.postalCode, 10);
  if (has(body, "departmentCode")) {
    const code = text(body.departmentCode, 20)?.toUpperCase() ?? null;
    if (code && !/^(\d{2,3}|2[AB])$/.test(code)) throw new Invalid("bad_department");
    v.department_code = code;
  }
  if (has(body, "departmentName")) v.department_name = text(body.departmentName, 100);
  if (has(body, "regionName")) v.region_name = text(body.regionName, 100);
  if (creating || has(body, "country")) v.country = text(body.country, 100) ?? "France";
  if (has(body, "gps")) [v.latitude, v.longitude] = gps(body.gps);
  return v;
}

/** Nom affiché d'une personne (« DUPONT Jean »). */
function personName(db: DatabaseSync, id: string): string {
  const n = db.prepare("SELECT surname, given FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(id) as Row | undefined;
  return [str(n?.surname)?.toUpperCase(), str(n?.given)].filter(Boolean).join(" ") || "?";
}

/** Les personnes d'un événement : la personne, ou les deux membres du couple. */
function peopleOf(db: DatabaseSync, e: Row): { id: string; name: string }[] {
  const ids = e.person_id
    ? [String(e.person_id)]
    : ((db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ?").get(String(e.family_id)) as Row | undefined) ?? {});
  const list = Array.isArray(ids) ? ids : [str(ids.partner1_id), str(ids.partner2_id)];
  return list.filter((x): x is string => Boolean(x)).map((id) => ({ id, name: personName(db, id) }));
}

/** Ancêtres ou descendants d'une personne, elle comprise (toutes filiations). */
export function lineage(db: DatabaseSync, personId: string, scope: "ancestors" | "descendants"): Set<string> {
  const parents = db.prepare(
    `SELECT f.partner1_id AS a, f.partner2_id AS b FROM family_children c JOIN families f ON f.id = c.family_id
     WHERE c.child_id = ? AND c.deleted_at IS NULL AND f.deleted_at IS NULL`,
  );
  const children = db.prepare(
    `SELECT c.child_id AS a, NULL AS b FROM families f JOIN family_children c ON c.family_id = f.id
     WHERE (f.partner1_id = ? OR f.partner2_id = ?) AND f.deleted_at IS NULL AND c.deleted_at IS NULL`,
  );
  const seen = new Set([personId]);
  const queue = [personId];
  while (queue.length && seen.size < 20000) {
    const id = queue.shift()!;
    const rows = (scope === "ancestors" ? parents.all(id) : children.all(id, id)) as Row[];
    for (const r of rows) {
      for (const next of [str(r.a), str(r.b)]) {
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
  }
  return seen;
}

export function placesMap(db: DatabaseSync, only?: Set<string>): { places: MapPlace[]; events: MapEvent[]; people: Record<string, string> } {
  const rows = db
    .prepare(
      `SELECT e.type, e.date_sort, e.place_id, e.place_detail, e.place_detail_latitude, e.place_detail_longitude, e.person_id, f.partner1_id, f.partner2_id
       FROM events e
       LEFT JOIN persons p ON p.id = e.person_id
       LEFT JOIN families f ON f.id = e.family_id
       WHERE e.deleted_at IS NULL AND e.place_id IS NOT NULL
         AND (p.deleted_at IS NULL AND e.person_id IS NOT NULL OR f.deleted_at IS NULL AND e.family_id IS NOT NULL)`,
    )
    .all() as Row[];
  const events = rows
    .map((e) => ({ e, people: (e.person_id ? [str(e.person_id)] : [str(e.partner1_id), str(e.partner2_id)]).filter((x): x is string => Boolean(x)) }))
    .filter(({ people }) => !only || people.some((id) => only.has(id)));
  // Noms des personnes citées, pour les montrer sur la carte.
  const nameRows = db.prepare("SELECT person_id, surname, given FROM person_names WHERE position = 0 AND deleted_at IS NULL").all() as Row[];
  const cited = new Set(events.flatMap(({ people }) => people));
  const people: Record<string, string> = {};
  for (const n of nameRows) {
    const id = String(n.person_id);
    if (cited.has(id)) people[id] = [str(n.surname)?.toUpperCase(), str(n.given)].filter(Boolean).join(" ") || "?";
  }
  // Tous les lieux, même ceux qui ne servent encore à rien (un lieu ajouté avant la saisie).
  const places = (db.prepare("SELECT * FROM places WHERE deleted_at IS NULL AND merged_into_id IS NULL").all() as Row[])
    .map(placeOut)
    .sort((a, b) => a.short.localeCompare(b.short, "fr"));
  return {
    places,
    people,
    events: events.map(({ e, people: ids }) => ({
      placeId: String(e.place_id),
      people: ids,
      category: categoryOf(String(e.type)),
      year: yearOf(e.date_sort),
      detail: str(e.place_detail),
      latitude: num(e.place_detail_latitude),
      longitude: num(e.place_detail_longitude),
    })),
  };
}

export function placeEvents(db: DatabaseSync, placeId: string) {
  const place = db.prepare("SELECT * FROM places WHERE id = ? AND deleted_at IS NULL").get(placeId) as Row | undefined;
  if (!place) return null;
  const rows = db
    .prepare(
      `SELECT e.* FROM events e
       LEFT JOIN persons p ON p.id = e.person_id
       LEFT JOIN families f ON f.id = e.family_id
       WHERE e.place_id = ? AND e.deleted_at IS NULL
         AND (p.deleted_at IS NULL AND e.person_id IS NOT NULL OR f.deleted_at IS NULL AND e.family_id IS NOT NULL)
       ORDER BY e.date_sort IS NULL, e.date_sort`,
    )
    .all(placeId) as Row[];
  return {
    ...placeOut(place),
    events: rows.map((e) => ({
      id: String(e.id),
      type: String(e.type),
      label: str(e.label),
      category: categoryOf(String(e.type)),
      date: longDate(str(e.date_gedcom)),
      year: yearOf(e.date_sort),
      detail: str(e.place_detail),
      people: peopleOf(db, e),
    })),
  };
}

/** Les lieux de la vie d'une personne (vue « Géographie : personne » de Gramps). */
export function journey(db: DatabaseSync, personId: string) {
  if (!db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(personId)) return null;
  const rows = db
    .prepare(
      `SELECT e.*, pl.name, pl.postal_code, pl.department_code, pl.department_name, pl.region_name, pl.country,
              pl.latitude AS place_latitude, pl.longitude AS place_longitude
       FROM events e JOIN places pl ON pl.id = e.place_id
       WHERE e.deleted_at IS NULL AND (e.person_id = ? OR e.family_id IN
         (SELECT id FROM families WHERE deleted_at IS NULL AND (partner1_id = ? OR partner2_id = ?)))
       ORDER BY e.date_sort IS NULL, e.date_sort`,
    )
    .all(personId, personId, personId) as Row[];
  return {
    id: personId,
    name: personName(db, personId),
    steps: rows.map((e) => {
      const exact = e.place_detail_latitude !== null && e.place_detail_longitude !== null;
      return {
        eventId: String(e.id),
        type: String(e.type),
        label: str(e.label),
        category: categoryOf(String(e.type)),
        date: longDate(str(e.date_gedcom)),
        year: yearOf(e.date_sort),
        placeId: String(e.place_id),
        place: labels(e).short,
        detail: str(e.place_detail),
        latitude: exact ? Number(e.place_detail_latitude) : num(e.place_latitude),
        longitude: exact ? Number(e.place_detail_longitude) : num(e.place_longitude),
      };
    }),
  };
}

/** Le catalogue des communes, construit à l'installation (voir docs/catalogues.md). */
export const DEFAULT_CATALOGUE = fileURLToPath(new URL("../../catalogues/catalogues.db", import.meta.url));

/**
 * Place les lieux sans coordonnées d'après le catalogue des communes : même
 * nom et même département (lu dans le département, ou deviné par le code
 * postal) ; sans département, seulement si une seule commune porte ce nom.
 * Les lieux hors de France et les homonymes sans département restent à placer à la main.
 */
export function completePlaces(db: DatabaseSync, catalogue: DatabaseSync): { placed: number; remaining: number } {
  const todo = db.prepare("SELECT * FROM places WHERE deleted_at IS NULL AND (latitude IS NULL OR longitude IS NULL)").all() as Row[];
  const find = catalogue.prepare("SELECT department_code, department_name, latitude, longitude FROM communes WHERE folded = ? AND latitude IS NOT NULL");
  let placed = 0;
  for (const p of todo) {
    const country = fold(str(p.country) ?? "france");
    if (country !== "france" && country !== "algerie") continue;
    const matches = find.all(fold(String(p.name)).trim()) as Row[];
    const dep = str(p.department_code) ?? (str(p.postal_code)?.match(/^(97\d|2[AB]|\d{2})/)?.[1] ?? null);
    const depName = str(p.department_name) ? fold(String(p.department_name)) : null;
    const same = (m: Row) =>
      (dep && (str(m.department_code) === dep || (dep === "20" && /^2[AB]$/.test(String(m.department_code))))) ||
      (depName && str(m.department_name) && fold(String(m.department_name)) === depName);
    const chosen = dep || depName ? matches.filter(same) : matches;
    // Une même commune peut avoir plusieurs lignes (anciens noms) : il faut un seul endroit.
    const spots = new Set(chosen.map((m) => `${Number(m.latitude).toFixed(3)},${Number(m.longitude).toFixed(3)}`));
    if (spots.size !== 1) continue;
    updateRow(db, "places", String(p.id), { latitude: Number(chosen[0]!.latitude), longitude: Number(chosen[0]!.longitude) });
    placed++;
  }
  return { placed, remaining: todo.length - placed };
}

export const placeMapRoutes =
  (store: Store, cataloguePath = process.env.STEMMA_CATALOGUES ?? DEFAULT_CATALOGUE): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Querystring: { person?: string; scope?: string } }>("/map", async (request, reply) => {
      const { person, scope } = request.query;
      if (!person) return placesMap(store.db);
      if (scope !== "ancestors" && scope !== "descendants") return reply.code(400).send({ error: "invalid" });
      if (!store.db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(person)) return reply.code(404).send({ error: "not_found" });
      return placesMap(store.db, lineage(store.db, person, scope));
    });

    app.get<{ Querystring: { id?: string } }>("/journey", async (request, reply) => {
      const result = journey(store.db, String(request.query.id ?? ""));
      return result ?? reply.code(404).send({ error: "not_found" });
    });

    app.get<{ Params: { id: string } }>("/:id/events", async (request, reply) => {
      const result = placeEvents(store.db, request.params.id);
      return result ?? reply.code(404).send({ error: "not_found" });
    });

    app.get<{ Querystring: { q?: string } }>("/catalogue", async (request, reply) => {
      const q = fold(String(request.query.q ?? "")).trim();
      if (q.length < 2) return [];
      if (!existsSync(cataloguePath)) return reply.code(503).send({ error: "catalogue_missing" });
      const catalogue = new DatabaseSync(cataloguePath, { readOnly: true });
      try {
        const rows = catalogue
          .prepare(
            `SELECT name, kind, department_code, department_name, region_name, country, postal_codes, latitude, longitude, valid_to, current_name
             FROM communes WHERE folded LIKE ? ORDER BY folded = ? DESC, kind = 'current' DESC, length(folded), name LIMIT 20`,
          )
          .all(`${q.replace(/[%_]/g, "")}%`, q) as Row[];
        return rows.map((r) => ({
          name: String(r.name),
          kind: String(r.kind),
          departmentCode: str(r.department_code),
          departmentName: str(r.department_name),
          regionName: str(r.region_name),
          country: str(r.country) ?? "France",
          postalCode: str(r.postal_codes)?.split(",")[0]?.trim() ?? null,
          latitude: num(r.latitude),
          longitude: num(r.longitude),
          // Commune disparue : celle qui l'a absorbée, et depuis quand.
          until: str(r.valid_to),
          currentName: r.kind === "former" ? str(r.current_name) : null,
        }));
      } finally {
        catalogue.close();
      }
    });

    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const v = placeValues(body, prefs, true);
        // Le même lieu existe déjà : on le rend au lieu d'en faire un double.
        const twin = db
          .prepare("SELECT id FROM places WHERE deleted_at IS NULL AND name = ? COLLATE NOCASE AND coalesce(department_code, '') = coalesce(?, '') AND coalesce(postal_code, '') = coalesce(?, '')")
          .get(String(v.name), (v.department_code as string | null) ?? null, (v.postal_code as string | null) ?? null) as Row | undefined;
        if (twin) return { id: String(twin.id), existing: true };
        return { id: insertRow(db, "places", { keep_case: 0, ...v }) };
      }),
    );

    app.patch<{ Params: { id: string } }>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => updateRow(db, "places", request.params.id, placeValues(body, prefs, false)) && { ok: true }),
    );

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) =>
      edit(store, request, reply, (db) => {
        const id = request.params.id;
        const used =
          db.prepare("SELECT 1 FROM events WHERE place_id = ? AND deleted_at IS NULL LIMIT 1").get(id) ??
          db.prepare("SELECT 1 FROM research_tasks WHERE place_id = ? AND deleted_at IS NULL LIMIT 1").get(id);
        if (used) throw new Invalid("place_in_use");
        return deleteRow(db, "places", id) && { ok: true };
      }),
    );

    app.post("/complete", async (request, reply) =>
      edit(store, request, reply, (db) => {
        if (!existsSync(cataloguePath)) throw new Invalid("catalogue_missing");
        const catalogue = new DatabaseSync(cataloguePath, { readOnly: true });
        try {
          return completePlaces(db, catalogue);
        } finally {
          catalogue.close();
        }
      }),
    );
  };
