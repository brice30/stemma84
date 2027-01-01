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
 *   DELETE /api/places/:id                seulement s'il ne sert à aucun événement ni recherche, et n'a pas d'image
 *   POST   /api/places/complete           placer d'un coup les communes connues du catalogue
 *   GET    /api/places/index              index des lieux (à la façon d'Heredis) : tous les lieux, avec leurs usages et subdivisions
 *   POST   /api/places/:id/replace        { by } « Remplacer par » : les usages du lieu passent à l'autre, puis il est supprimé
 *   POST   /api/places/remove-unused      supprime les lieux qui ne servent à rien -> { removed }
 *   GET    /api/places/countries          pays téléchargés, et ceux qu'on peut télécharger
 *   POST   /api/places/countries/:code    télécharger un pays (GeoNames) : ses villes et villages sont ensuite proposés (propriétaire)
 *   DELETE /api/places/countries/:code    retirer un pays téléchargé (propriétaire)
 *   GET    /api/places/geocode?q=…&source=osm|ign   chercher un lieu ou une adresse sur OpenStreetMap ou à l'IGN
 *   GET    /api/places/:id/subdivisions   subdivisions du lieu (hameaux, adresses), tirées de ses événements
 *   POST   /api/places/:id/subdivisions/update   { from, name?, gps? } renomme ou place une subdivision, dans tous ses événements
 *   POST   /api/places/:id/subdivisions/replace  { from, by } « Remplacer par » : les événements de l'une passent à l'autre
 *
 * Les coordonnées d'un événement sont celles de sa précision (hameau, rue)
 * quand Heredis les a données, sinon celles de la commune.
 */
import type { FastifyPluginAsync } from "fastify";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fold, longDate, placeFullLabel, placeShortLabel, type Preferences } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { deleteRow, insertRow, updateRow, type Values } from "../tree/write.ts";
import { movePlaceImages, placeImages } from "../media/place-images.ts";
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
  notes: string | null;
  notesPrivate: boolean;
  keepCase: boolean;
  /** Lieu principal dont celui-ci est une variante (ancien nom, autre graphie), sinon null. */
  variantOf: string | null;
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
    notes: str(p.notes),
    notesPrivate: Number(p.notes_private) === 1,
    keepCase: Number(p.keep_case) === 1,
    variantOf: str(p.merged_into_id),
  };
}

/** Champs d'un lieu envoyés par le formulaire. */
function placeValues(body: Body, prefs: Preferences, creating: boolean): Values {
  const v: Values = {};
  // « Respecter la saisie » (Heredis) : le nom reste tel que tapé, sans la mise en forme des préférences.
  if (has(body, "keepCase")) v.keep_case = body.keepCase ? 1 : 0;
  if (creating || has(body, "name")) {
    const name = text(body.name, 200);
    if (!name) throw new Invalid("name_required");
    v.name = body.keepCase ? name : names(prefs).place(name);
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
  if (has(body, "notes")) v.notes = text(body.notes, 20000);
  if (has(body, "notesPrivate")) v.notes_private = body.notesPrivate ? 1 : 0;
  return v;
}

/**
 * « Variante de » : le lieu devient un autre nom du lieu choisi (Heredis : variantes).
 * Une variante n'a pas elle-même de variantes, et le lieu principal n'est pas une variante.
 */
function variantValue(db: DatabaseSync, id: string | null, body: Body): Values {
  if (!has(body, "variantOf")) return {};
  const main = text(body.variantOf, 100);
  if (!main) return { merged_into_id: null };
  if (main === id) throw new Invalid("same_place");
  const target = db.prepare("SELECT merged_into_id FROM places WHERE id = ? AND deleted_at IS NULL").get(main) as Row | undefined;
  if (!target) throw new Invalid("not_found");
  if (target.merged_into_id) throw new Invalid("variant_of_variant");
  if (id && db.prepare("SELECT 1 FROM places WHERE merged_into_id = ? AND deleted_at IS NULL").get(id)) throw new Invalid("has_variants");
  return { merged_into_id: main };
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
  // Les variantes (anciens noms) ne sont pas des points à part : leurs événements vont au lieu principal.
  const all = db.prepare("SELECT * FROM places WHERE deleted_at IS NULL").all() as Row[];
  const mainOf = new Map(all.filter((p) => p.merged_into_id).map((p) => [String(p.id), String(p.merged_into_id)]));
  const places = all
    .filter((p) => !p.merged_into_id)
    .map(placeOut)
    .sort((a, b) => a.short.localeCompare(b.short, "fr"));
  return {
    places,
    people,
    events: events.map(({ e, people: ids }) => ({
      placeId: mainOf.get(String(e.place_id)) ?? String(e.place_id),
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
       WHERE (e.place_id = ? OR e.place_id IN (SELECT id FROM places WHERE merged_into_id = ? AND deleted_at IS NULL)) AND e.deleted_at IS NULL
         AND (p.deleted_at IS NULL AND e.person_id IS NOT NULL OR f.deleted_at IS NULL AND e.family_id IS NOT NULL)
       ORDER BY e.date_sort IS NULL, e.date_sort`,
    )
    .all(placeId, placeId) as Row[];
  // Variantes (anciens noms, autres graphies) : leurs événements sont montrés avec ceux du lieu.
  const variants = (db.prepare("SELECT * FROM places WHERE merged_into_id = ? AND deleted_at IS NULL").all(placeId) as Row[]).map((v) => ({ id: String(v.id), ...labels(v) }));
  return {
    ...placeOut(place),
    variants,
    images: placeImages(db, placeId),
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
export { DEFAULT_CATALOGUE } from "../catalogues/lookup.ts";
import { DEFAULT_CATALOGUE } from "../catalogues/lookup.ts";
import { geocode } from "../catalogues/geocode.ts";
import { COUNTRY_CODES, countryName, downloadCountry, installedCountries, openCountries, removeCountry } from "../catalogues/countries.ts";
import { requireRole } from "../auth/guard.ts";

/**
 * Place les lieux sans coordonnées d'après le catalogue des communes : même
 * nom et même département (lu dans le département, ou deviné par le code
 * postal) ; sans département, seulement si une seule commune porte ce nom.
 * Hors de France : d'après les pays téléchargés (foreign), même nom et même pays,
 * et un seul endroit. Les autres et les homonymes restent à placer à la main.
 */
export function completePlaces(db: DatabaseSync, catalogue: DatabaseSync | null, foreign: DatabaseSync | null = null): { placed: number; remaining: number } {
  const todo = db.prepare("SELECT * FROM places WHERE deleted_at IS NULL AND (latitude IS NULL OR longitude IS NULL)").all() as Row[];
  const find = catalogue?.prepare("SELECT department_code, department_name, latitude, longitude FROM communes WHERE folded = ? AND latitude IS NOT NULL");
  const findAbroad = foreign?.prepare("SELECT country, latitude, longitude FROM communes WHERE folded = ? AND latitude IS NOT NULL");
  let placed = 0;
  for (const p of todo) {
    const country = fold(str(p.country) ?? "france");
    if (country !== "france") {
      const spots = ((findAbroad?.all(fold(String(p.name)).trim()) ?? []) as Row[]).filter((m) => fold(String(m.country)) === country);
      const distinct = new Set(spots.map((m) => `${Number(m.latitude).toFixed(2)},${Number(m.longitude).toFixed(2)}`));
      if (distinct.size !== 1) continue;
      updateRow(db, "places", String(p.id), { latitude: Number(spots[0]!.latitude), longitude: Number(spots[0]!.longitude) });
      placed++;
      continue;
    }
    if (!find) continue;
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

/** Un lieu de l'index : ses champs, et à quoi il sert. */
export interface IndexPlace extends MapPlace {
  /** Événements qui ont lieu ici. */
  events: number;
  /** Recherches qui visent ce lieu. */
  research: number;
  /** Images du lieu (cadastre, carte postale…). */
  images: number;
  /** Précisions (hameau, rue) employées par ses événements, et combien sont placées sur la carte. */
  subdivisions: number;
  placedSubdivisions: number;
}

/** Usages d'un lieu, comptés en une fois pour tous les lieux. */
function placeUses(db: DatabaseSync) {
  const count = (sql: string) => new Map((db.prepare(sql).all() as Row[]).map((r) => [String(r.id), Number(r.n)]));
  return {
    events: count("SELECT place_id AS id, COUNT(*) AS n FROM events WHERE deleted_at IS NULL AND place_id IS NOT NULL GROUP BY place_id"),
    research: count("SELECT place_id AS id, COUNT(*) AS n FROM research_tasks WHERE deleted_at IS NULL AND place_id IS NOT NULL GROUP BY place_id"),
    images: count(
      "SELECT l.place_id AS id, COUNT(*) AS n FROM media_links l JOIN media m ON m.id = l.media_id AND m.deleted_at IS NULL WHERE l.deleted_at IS NULL AND l.place_id IS NOT NULL GROUP BY l.place_id",
    ),
    variants: count("SELECT merged_into_id AS id, COUNT(*) AS n FROM places WHERE deleted_at IS NULL AND merged_into_id IS NOT NULL GROUP BY merged_into_id"),
    subdivisions: count(
      "SELECT place_id AS id, COUNT(DISTINCT lower(trim(place_detail))) AS n FROM events WHERE deleted_at IS NULL AND place_id IS NOT NULL AND trim(coalesce(place_detail, '')) <> '' GROUP BY place_id",
    ),
    placed: count(
      "SELECT place_id AS id, COUNT(DISTINCT lower(trim(place_detail))) AS n FROM events WHERE deleted_at IS NULL AND place_id IS NOT NULL AND trim(coalesce(place_detail, '')) <> '' AND place_detail_latitude IS NOT NULL GROUP BY place_id",
    ),
  };
}

export function placeIndex(db: DatabaseSync): IndexPlace[] {
  const uses = placeUses(db);
  return (db.prepare("SELECT * FROM places WHERE deleted_at IS NULL").all() as Row[])
    .map((p) => {
      const id = String(p.id);
      return {
        ...placeOut(p),
        events: uses.events.get(id) ?? 0,
        research: uses.research.get(id) ?? 0,
        images: uses.images.get(id) ?? 0,
        subdivisions: uses.subdivisions.get(id) ?? 0,
        placedSubdivisions: uses.placed.get(id) ?? 0,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr") || a.short.localeCompare(b.short, "fr"));
}

/**
 * « Remplacer par » d'Heredis : les événements, recherches, images et variantes du lieu passent
 * au lieu choisi, puis le lieu est supprimé (l'historique permet d'annuler).
 */
export function replacePlace(db: DatabaseSync, id: string, by: string): { moved: number } {
  if (id === by) throw new Invalid("same_place");
  const exists = (pid: string) => db.prepare("SELECT 1 FROM places WHERE id = ? AND deleted_at IS NULL").get(pid);
  if (!exists(id) || !exists(by)) throw new Invalid("not_found");
  let moved = 0;
  for (const table of ["events", "research_tasks", "census_households"]) {
    for (const r of db.prepare(`SELECT id FROM ${table} WHERE place_id = ? AND deleted_at IS NULL`).all(id) as Row[]) {
      updateRow(db, table, String(r.id), { place_id: by });
      if (table !== "census_households") moved++;
    }
  }
  moved += movePlaceImages(db, id, by);
  for (const r of db.prepare("SELECT id FROM places WHERE merged_into_id = ? AND deleted_at IS NULL").all(id) as Row[]) {
    updateRow(db, "places", String(r.id), { merged_into_id: String(r.id) === by ? null : by });
  }
  // Le lieu choisi était une variante de celui qu'on remplace : il devient le lieu principal.
  if (db.prepare("SELECT 1 FROM places WHERE id = ? AND merged_into_id = ?").get(by, id)) updateRow(db, "places", by, { merged_into_id: null });
  deleteRow(db, "places", id);
  return { moved };
}

/** Supprime les lieux qui ne servent à aucun événement, recherche, image ni variante. */
export function removeUnusedPlaces(db: DatabaseSync): { removed: number } {
  const uses = placeUses(db);
  const counted = db.prepare("SELECT 1 FROM census_households WHERE place_id = ? AND deleted_at IS NULL LIMIT 1");
  let removed = 0;
  for (const p of db.prepare("SELECT id FROM places WHERE deleted_at IS NULL").all() as Row[]) {
    const id = String(p.id);
    if (uses.events.has(id) || uses.research.has(id) || uses.images.has(id) || uses.variants.has(id) || counted.get(id)) continue;
    deleteRow(db, "places", id);
    removed++;
  }
  return { removed };
}

/**
 * Subdivisions d'un lieu, à la façon d'Heredis : hameau, lieu-dit, rue ou adresse précise.
 * Elles sont lues dans les événements du lieu (précision du lieu), sans table à part :
 * même texte (casse et espaces mis à part) = même subdivision. Ses coordonnées sont
 * celles de ses événements, mises à jour ensemble.
 */
export interface Subdivision {
  name: string;
  events: number;
  latitude: number | null;
  longitude: number | null;
}
const subKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function placeSubdivisions(db: DatabaseSync, placeId: string): Subdivision[] {
  const rows = db
    .prepare(
      `SELECT place_detail, place_detail_latitude, place_detail_longitude FROM events
       WHERE place_id = ? AND deleted_at IS NULL AND trim(coalesce(place_detail, '')) <> '' ORDER BY created_at`,
    )
    .all(placeId) as Row[];
  const groups = new Map<string, { names: Map<string, number>; events: number; latitude: number | null; longitude: number | null }>();
  for (const r of rows) {
    const name = String(r.place_detail).trim();
    const key = subKey(name);
    const g = groups.get(key) ?? { names: new Map(), events: 0, latitude: null, longitude: null };
    g.events++;
    g.names.set(name, (g.names.get(name) ?? 0) + 1);
    if (g.latitude === null && r.place_detail_latitude !== null) [g.latitude, g.longitude] = [num(r.place_detail_latitude), num(r.place_detail_longitude)];
    groups.set(key, g);
  }
  return [...groups.values()]
    // L'orthographe la plus employée donne le nom ; à égalité, la première saisie.
    .map((g) => ({ name: [...g.names.entries()].sort((a, b) => b[1] - a[1])[0]![0], events: g.events, latitude: g.latitude, longitude: g.longitude }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** Événements du lieu qui ont cette subdivision. */
const eventsOfSubdivision = (db: DatabaseSync, placeId: string, from: string) =>
  (db.prepare("SELECT id, place_detail FROM events WHERE place_id = ? AND deleted_at IS NULL AND place_detail IS NOT NULL").all(placeId) as Row[]).filter(
    (r) => subKey(String(r.place_detail)) === subKey(from),
  );

/** Les images rangées à cette subdivision suivent son nom. */
function renameOnImages(db: DatabaseSync, placeId: string, from: string, to: string): void {
  for (const l of db.prepare("SELECT id, place_detail FROM media_links WHERE place_id = ? AND place_detail IS NOT NULL AND deleted_at IS NULL").all(placeId) as Row[])
    if (subKey(String(l.place_detail)) === subKey(from)) updateRow(db, "media_links", String(l.id), { place_detail: to });
}

export function updateSubdivision(db: DatabaseSync, placeId: string, body: Body): { changed: number } {
  const from = text(body.from, 200);
  if (!from) throw new Invalid();
  const v: Values = {};
  if (has(body, "name")) {
    const name = text(body.name, 200);
    if (!name) throw new Invalid("name_required");
    v.place_detail = name;
  }
  if (has(body, "gps")) [v.place_detail_latitude, v.place_detail_longitude] = gps(body.gps);
  const rows = eventsOfSubdivision(db, placeId, from);
  if (rows.length === 0) throw new Invalid("not_found");
  for (const r of rows) updateRow(db, "events", String(r.id), v);
  if (typeof v.place_detail === "string") renameOnImages(db, placeId, from, v.place_detail);
  return { changed: rows.length };
}

export function replaceSubdivision(db: DatabaseSync, placeId: string, body: Body): { changed: number } {
  const from = text(body.from, 200);
  const by = text(body.by, 200);
  if (!from || !by) throw new Invalid();
  if (subKey(from) === subKey(by)) throw new Invalid("same_place");
  const target = placeSubdivisions(db, placeId).find((s) => subKey(s.name) === subKey(by));
  if (!target) throw new Invalid("not_found");
  const rows = eventsOfSubdivision(db, placeId, from);
  for (const r of rows)
    updateRow(db, "events", String(r.id), { place_detail: target.name, place_detail_latitude: target.latitude, place_detail_longitude: target.longitude });
  renameOnImages(db, placeId, from, target.name);
  return { changed: rows.length };
}

export const placeMapRoutes =
  (store: Store, cataloguePath = process.env.STEMMA_CATALOGUES ?? DEFAULT_CATALOGUE, dataDir: string | null = null): FastifyPluginAsync =>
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

    app.get("/index", async () => placeIndex(store.db));

    app.get<{ Querystring: { q?: string; source?: string } }>("/geocode", async (request, reply) => {
      const source = request.query.source === "ign" ? "ign" : request.query.source === "osm" || !request.query.source ? "osm" : null;
      if (!source) return reply.code(400).send({ error: "invalid" });
      try {
        return await geocode(source, String(request.query.q ?? ""));
      } catch {
        // Pas de connexion, service indisponible : on le dit, sans plus.
        return reply.code(503).send({ error: "geocode_unavailable" });
      }
    });

    app.post<{ Params: { id: string } }>("/:id/replace", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const by = text(body.by, 100);
        if (!by) throw new Invalid();
        return replacePlace(db, request.params.id, by);
      }),
    );

    app.post("/remove-unused", async (request, reply) => edit(store, request, reply, (db) => removeUnusedPlaces(db)));

    app.get<{ Params: { id: string } }>("/:id/subdivisions", async (request) => placeSubdivisions(store.db, request.params.id));
    app.post<{ Params: { id: string } }>("/:id/subdivisions/update", async (request, reply) =>
      edit(store, request, reply, (db, body) => updateSubdivision(db, request.params.id, body)),
    );
    app.post<{ Params: { id: string } }>("/:id/subdivisions/replace", async (request, reply) =>
      edit(store, request, reply, (db, body) => replaceSubdivision(db, request.params.id, body)),
    );

    app.get<{ Params: { id: string } }>("/:id/events", async (request, reply) => {
      const result = placeEvents(store.db, request.params.id);
      return result ?? reply.code(404).send({ error: "not_found" });
    });

    app.get<{ Querystring: { q?: string } }>("/catalogue", async (request, reply) => {
      const q = fold(String(request.query.q ?? "")).trim();
      if (q.length < 2) return [];
      const foreign = dataDir ? openCountries(dataDir, true) : null;
      if (!existsSync(cataloguePath) && !foreign) return reply.code(503).send({ error: "catalogue_missing" });
      const catalogue = existsSync(cataloguePath) ? new DatabaseSync(cataloguePath, { readOnly: true }) : null;
      const like = `${q.replace(/[%_]/g, "")}%`;
      try {
        const french = (catalogue
          ?.prepare(
            `SELECT name, kind, department_code, department_name, region_name, country, postal_codes, latitude, longitude, valid_to, current_name
             FROM communes WHERE folded LIKE ? ORDER BY folded = ? DESC, kind = 'current' DESC, length(folded), name LIMIT 20`,
          )
          .all(like, q) ?? []) as Row[];
        // Pays téléchargés : les noms exacts d'abord, puis les plus peuplés.
        const abroad = (foreign
          ?.prepare(
            `SELECT name, kind, department_code, department_name, region_name, country, postal_codes, latitude, longitude, valid_to, current_name
             FROM communes WHERE folded LIKE ? ORDER BY folded = ? DESC, population DESC, length(folded) LIMIT 20`,
          )
          .all(like, q) ?? []) as Row[];
        const exact = (r: Row) => String(r.name) && fold(String(r.name)) === q;
        const rows = [...french.filter(exact), ...abroad.filter(exact), ...french.filter((r) => !exact(r)), ...abroad.filter((r) => !exact(r))].slice(0, 20);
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
        catalogue?.close();
        foreign?.close();
      }
    });

    app.get("/countries", async () => {
      const installed = dataDir ? installedCountries(dataDir) : [];
      return {
        installed,
        available: COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, "fr")),
      };
    });
    app.post<{ Params: { code: string } }>("/countries/:code", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
      const code = request.params.code.toUpperCase();
      if (!dataDir || !COUNTRY_CODES.includes(code)) return reply.code(404).send({ error: "not_found" });
      try {
        return await downloadCountry(dataDir, code);
      } catch (error) {
        request.log.warn({ err: error }, "téléchargement du pays impossible");
        return reply.code(503).send({ error: "country_unavailable" });
      }
    });
    app.delete<{ Params: { code: string } }>("/countries/:code", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
      if (!dataDir || !removeCountry(dataDir, request.params.code.toUpperCase())) return reply.code(404).send({ error: "not_found" });
      return { ok: true };
    });

    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const v = { ...placeValues(body, prefs, true), ...variantValue(db, null, body) };
        // Le même lieu existe déjà : on le rend au lieu d'en faire un double.
        const twin = db
          .prepare("SELECT id FROM places WHERE deleted_at IS NULL AND name = ? COLLATE NOCASE AND coalesce(department_code, '') = coalesce(?, '') AND coalesce(postal_code, '') = coalesce(?, '')")
          .get(String(v.name), (v.department_code as string | null) ?? null, (v.postal_code as string | null) ?? null) as Row | undefined;
        if (twin) return { id: String(twin.id), existing: true };
        return { id: insertRow(db, "places", { keep_case: 0, ...v }) };
      }),
    );

    app.patch<{ Params: { id: string } }>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) =>
        updateRow(db, "places", request.params.id, { ...placeValues(body, prefs, false), ...variantValue(db, request.params.id, body) }) && { ok: true },
      ),
    );

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) =>
      edit(store, request, reply, (db) => {
        const id = request.params.id;
        const used =
          db.prepare("SELECT 1 FROM events WHERE place_id = ? AND deleted_at IS NULL LIMIT 1").get(id) ??
          db.prepare("SELECT 1 FROM research_tasks WHERE place_id = ? AND deleted_at IS NULL LIMIT 1").get(id) ??
          db.prepare("SELECT 1 FROM census_households WHERE place_id = ? AND deleted_at IS NULL LIMIT 1").get(id) ??
          db.prepare("SELECT 1 FROM places WHERE merged_into_id = ? AND deleted_at IS NULL LIMIT 1").get(id);
        if (used) throw new Invalid("place_in_use");
        if (placeImages(db, id).length) throw new Invalid("place_has_images");
        return deleteRow(db, "places", id) && { ok: true };
      }),
    );

    app.post("/complete", async (request, reply) =>
      edit(store, request, reply, (db) => {
        const foreign = dataDir ? openCountries(dataDir, true) : null;
        if (!existsSync(cataloguePath) && !foreign) throw new Invalid("catalogue_missing");
        const catalogue = existsSync(cataloguePath) ? new DatabaseSync(cataloguePath, { readOnly: true }) : null;
        try {
          return completePlaces(db, catalogue, foreign);
        } finally {
          catalogue?.close();
          foreign?.close();
        }
      }),
    );
  };
