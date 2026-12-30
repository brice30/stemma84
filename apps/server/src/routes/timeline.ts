/**
 * Frise chronologique de l'arbre (comme celle de Gramps Web), sous /api/timeline.
 *
 *   GET /?person=…&scope=self|ancestors|descendants&place=…
 *       les événements datés, dans l'ordre : type, date, lieu, personnes.
 *       Sans filtre : tout l'arbre. person : ses événements et ceux de ses unions
 *       (scope self, par défaut), ou ceux de tous ses ancêtres ou descendants
 *       (elle comprise) ; place : ce qui s'est passé dans ce lieu.
 *
 * Les articles de presse datés (sources de type « press ») y figurent aussi,
 * type « PRESS », pour les personnes qu'ils citent : l'article est relié à
 * une personne par une citation sur sa fiche, sur un de ses événements ou sur
 * une de ses unions. Filtrée par lieu, la frise n'a pas d'articles.
 *
 * history=1 ajoute `history` : le contexte historique des lieux montrés
 * (persons/history.ts). Pas donné d'office : l'IA lit aussi cette route.
 *
 * Les lecteurs voient la copie filtrée de l'arbre (vivants masqués) comme
 * partout ailleurs. Au-delà de MAX événements, la réponse est coupée (truncated).
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { longDate } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { historyOf, localFacts, peopleArea, placeArea, treeArea } from "../persons/history.ts";
import { lineage } from "./places.ts";

const MAX = 20000;
type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

function names(db: DatabaseSync): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of db.prepare("SELECT person_id, given, surname FROM person_names WHERE deleted_at IS NULL ORDER BY position DESC").all() as Row[]) {
    out.set(String(r.person_id), `${String(r.given ?? "")} ${String(r.surname ?? "").toUpperCase()}`.trim() || "?");
  }
  return out;
}

export function timeline(db: DatabaseSync, filter: { persons?: Set<string>; placeId?: string }) {
  const rows = db
    .prepare(
      `SELECT e.id, e.type, e.label, e.date_gedcom, e.date_sort, e.person_id, e.family_id, e.place_id,
              p.name AS place_name, p.department_code, f.partner1_id, f.partner2_id
       FROM events e
       LEFT JOIN places p ON p.id = e.place_id
       LEFT JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL
       WHERE e.deleted_at IS NULL AND e.date_sort IS NOT NULL AND e.date_sort <> ''
         AND (e.person_id IS NULL OR EXISTS (SELECT 1 FROM persons x WHERE x.id = e.person_id AND x.deleted_at IS NULL))
         ${filter.placeId ? "AND e.place_id = ?" : ""}
       ORDER BY e.date_sort, e.type`,
    )
    .all(...(filter.placeId ? [filter.placeId] : [])) as Row[];
  const name = names(db);
  const events = [];
  for (const r of rows) {
    const people = (r.person_id ? [r.person_id] : [r.partner1_id, r.partner2_id]).filter(Boolean).map(String);
    if (filter.persons && !people.some((p) => filter.persons!.has(p))) continue;
    if (people.length === 0) continue;
    events.push({
      id: String(r.id),
      type: String(r.type),
      label: str(r.label),
      date: str(r.date_gedcom),
      dateText: longDate(str(r.date_gedcom)),
      sort: String(r.date_sort),
      place: r.place_name ? (r.department_code ? `${String(r.place_name)} (${String(r.department_code)})` : String(r.place_name)) : null,
      placeId: str(r.place_id),
      people: people.map((id) => ({ id, name: name.get(id) ?? "?" })),
    });
    if (events.length >= MAX) return { events, truncated: true };
  }
  if (!filter.placeId) {
    for (const a of pressArticles(db, name)) {
      if (filter.persons && !a.people.some((p) => filter.persons!.has(p.id))) continue;
      events.push(a);
      if (events.length >= MAX) break;
    }
    events.sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0));
  }
  return { events, truncated: events.length >= MAX };
}

/** Articles de presse datés, avec les personnes qu'ils citent. */
function pressArticles(db: DatabaseSync, name: Map<string, string>) {
  const rows = db
    .prepare(
      `SELECT s.id, s.title, s.document, s.article_genre, s.document_date_gedcom, s.document_date_sort,
              c.person_id, e.person_id AS event_person, COALESCE(e.family_id, c.family_id) AS family_id
       FROM sources s
       JOIN citations c ON c.source_id = s.id AND c.deleted_at IS NULL
       LEFT JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL
       WHERE s.deleted_at IS NULL AND s.kind = 'press' AND s.document_date_sort IS NOT NULL AND s.document_date_sort <> ''
       ORDER BY s.document_date_sort, c.created_at, c.rowid`,
    )
    .all() as Row[];
  const partners = db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ? AND deleted_at IS NULL");
  const alive = db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL");
  const out = new Map<string, { id: string; type: string; label: string | null; date: string | null; dateText: string | null; sort: string; place: null; placeId: null; sourceId: string; newspaper: string | null; genre: string | null; people: { id: string; name: string }[] }>();
  for (const r of rows) {
    const id = String(r.id);
    let a = out.get(id);
    if (!a) {
      a = { id: `press-${id}`, type: "PRESS", label: str(r.title), date: str(r.document_date_gedcom), dateText: longDate(str(r.document_date_gedcom)), sort: String(r.document_date_sort), place: null, placeId: null, sourceId: id, newspaper: str(r.document), genre: str(r.article_genre), people: [] };
      out.set(id, a);
    }
    const family = r.family_id ? (partners.get(String(r.family_id)) as Row | undefined) : undefined;
    const ids = [r.person_id, r.event_person, family?.partner1_id, family?.partner2_id].filter(Boolean).map(String);
    for (const p of ids) if (!a.people.some((x) => x.id === p) && alive.get(p)) a.people.push({ id: p, name: name.get(p) ?? "?" });
  }
  return [...out.values()].filter((a) => a.people.length > 0);
}

export const timelineRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Querystring: { person?: string; scope?: string; place?: string; history?: string } }>("/", async (request, reply) => {
      const db = store.db;
      const { person, scope = "self", place } = request.query;
      if (person) {
        if (!db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(person)) return reply.code(404).send({ error: "not_found" });
        if (scope !== "self" && scope !== "ancestors" && scope !== "descendants") return reply.code(400).send({ error: "invalid" });
      }
      const persons = person ? (scope === "self" ? new Set([person]) : lineage(db, person, scope as "ancestors" | "descendants")) : undefined;
      const answer = timeline(db, { persons, placeId: place || undefined });
      if (request.query.history !== "1") return answer;
      const area = place ? placeArea(db, place) : persons ? peopleArea(db, persons) : treeArea(db);
      return { ...answer, history: historyOf(area, localFacts(db)) };
    });
  };
