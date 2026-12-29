/**
 * Journal des dépouillements : ce qui a déjà été parcouru aux archives
 * (commune, types d'actes, années, résultat), y compris sans rien trouver.
 *
 *   GET    /api/search-log       tout le journal, par commune puis par année
 *   POST   /api/search-log       nouvelle ligne {commune, acts, yearFrom, yearTo?, result, ...} -> {id}
 *   PATCH  /api/search-log/:id
 *   DELETE /api/search-log/:id
 *
 * Réservé au propriétaire et aux éditeurs de tout l'arbre : le journal n'est
 * rattaché à personne, il peut nommer n'importe qui (absent de la copie des
 * lecteurs, privacy/reader-view.ts ; refusé à un compte limité à une branche,
 * privacy/branch-edit.ts).
 */
import type { FastifyPluginAsync } from "fastify";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";
import { deleteRow, insertRow, updateRow, type Values } from "../tree/write.ts";
import { edit, has, Invalid, text, type Body } from "./edit.ts";

/** Naissances (et baptêmes), mariages, décès (et sépultures), tables décennales… */
export const SEARCH_ACTS = ["birth", "marriage", "death", "tables", "census", "military", "notary", "other"] as const;
export const SEARCH_RESULTS = ["found", "nothing", "partial"] as const;

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

const year = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1000 || v > 2100) throw new Invalid("bad_year");
  return v;
};

/** Les colonnes envoyées, vérifiées. */
function entryValues(body: Body): Values {
  const v: Values = {};
  if (has(body, "commune")) {
    const commune = text(body.commune, 200);
    if (!commune) throw new Invalid("commune_required");
    v.commune = commune;
  }
  if (has(body, "acts")) {
    const acts = body.acts;
    if (!Array.isArray(acts) || !acts.every((a) => (SEARCH_ACTS as readonly unknown[]).includes(a))) throw new Invalid();
    if (acts.length === 0) throw new Invalid("acts_required");
    // Toujours dans le même ordre, sans doublon.
    v.acts = SEARCH_ACTS.filter((a) => acts.includes(a)).join(",");
  }
  if (has(body, "result")) {
    if (!(SEARCH_RESULTS as readonly unknown[]).includes(body.result)) throw new Invalid();
    v.result = String(body.result);
  }
  if (has(body, "yearFrom")) v.year_from = year(body.yearFrom);
  if (has(body, "yearTo")) v.year_to = year(body.yearTo);
  for (const [key, column, max] of [
    ["departmentCode", "department_code", 3],
    ["searchedFor", "searched_for", 1000],
    ["register", "register", 300],
    ["notes", "notes", 20000],
  ] as const) {
    if (has(body, key)) v[column] = text(body[key], max);
  }
  if (has(body, "url")) {
    v.url = text(body.url, 2000);
    if (v.url && !/^https?:\/\//i.test(String(v.url))) throw new Invalid("bad_url");
  }
  if (has(body, "searchedOn")) {
    v.searched_on = text(body.searchedOn, 10);
    if (v.searched_on && !/^\d{4}-\d{2}-\d{2}$/.test(String(v.searched_on))) throw new Invalid();
  }
  return v;
}

type WithId = { Params: { id: string } };

export const searchLogRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      return (store.db.prepare("SELECT * FROM search_log WHERE deleted_at IS NULL ORDER BY commune COLLATE NOCASE, year_from, year_to").all() as Row[]).map((r) => ({
        id: String(r.id),
        commune: String(r.commune),
        departmentCode: str(r.department_code),
        acts: String(r.acts).split(","),
        yearFrom: Number(r.year_from),
        yearTo: Number(r.year_to),
        result: String(r.result),
        searchedFor: str(r.searched_for),
        register: str(r.register),
        url: str(r.url),
        searchedOn: str(r.searched_on),
        notes: str(r.notes),
      }));
    });

    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        // Une seule année cherchée : « à » reprend « de ».
        const v = entryValues({ ...body, yearTo: body.yearTo ?? body.yearFrom });
        if (!v.commune) throw new Invalid("commune_required");
        if (!v.acts) throw new Invalid("acts_required");
        if (v.year_from === undefined || !v.result) throw new Invalid();
        if (Number(v.year_from) > Number(v.year_to)) throw new Invalid("bad_years");
        return { id: insertRow(db, "search_log", v) };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const v = entryValues(body);
        if (!updateRow(db, "search_log", request.params.id, v)) return false;
        // Les années se vérifient une fois la ligne à jour : un refus annule tout.
        const row = db.prepare("SELECT year_from, year_to FROM search_log WHERE id = ?").get(request.params.id) as Row;
        if (Number(row.year_from) > Number(row.year_to)) throw new Invalid("bad_years");
        return { ok: true };
      }),
    );
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "search_log", request.params.id) && { ok: true }));
  };
