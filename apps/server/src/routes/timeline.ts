/**
 * Frise chronologique de l'arbre (comme celle de Gramps Web), sous /api/timeline.
 *
 *   GET /?person=…&scope=self|ancestors|descendants&place=…
 *       les événements datés, dans l'ordre : type, date, lieu, personnes.
 *       Sans filtre : tout l'arbre. person : ses événements et ceux de ses unions
 *       (scope self, par défaut), ou ceux de tous ses ancêtres ou descendants
 *       (elle comprise) ; place : ce qui s'est passé dans ce lieu.
 *
 * Les lecteurs voient la copie filtrée de l'arbre (vivants masqués) comme
 * partout ailleurs. Au-delà de MAX événements, la réponse est coupée (truncated).
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { longDate } from "@stemma84/core";
import type { Store } from "../db/store.ts";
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
  return { events, truncated: false };
}

export const timelineRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Querystring: { person?: string; scope?: string; place?: string } }>("/", async (request, reply) => {
      const db = store.db;
      const { person, scope = "self", place } = request.query;
      if (person) {
        if (!db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(person)) return reply.code(404).send({ error: "not_found" });
        if (scope !== "self" && scope !== "ancestors" && scope !== "descendants") return reply.code(400).send({ error: "invalid" });
        return timeline(db, { persons: scope === "self" ? new Set([person]) : lineage(db, person, scope), placeId: place || undefined });
      }
      return timeline(db, { placeId: place || undefined });
    });
  };
