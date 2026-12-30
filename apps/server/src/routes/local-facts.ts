/**
 * Faits d'histoire locale de l'utilisateur, montrés avec le contexte historique
 * (persons/history.ts) :
 *
 *   POST   /api/local-facts       {title, date, end?, commune?, departmentCode?, description?, source?, url?, isPrivate?} -> {id}
 *   PATCH  /api/local-facts/:id
 *   DELETE /api/local-facts/:id
 *
 * Propriétaire et éditeurs de tout l'arbre. Un fait privé est retiré de la copie
 * des lecteurs (privacy/reader-view.ts). La lecture passe par /api/timeline.
 */
import type { FastifyPluginAsync } from "fastify";
import { dateSortKey, parseDateInput } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { deleteRow, insertRow, updateRow, type Values } from "../tree/write.ts";
import { edit, has, Invalid, text, type Body } from "./edit.ts";

/** Une date tapée, avec sa clé de tri. */
function date(value: unknown): [string, string] {
  const gedcom = parseDateInput(text(value, 100) ?? "");
  const sort = gedcom && dateSortKey(gedcom);
  if (!gedcom || !sort) throw new Invalid("bad_date");
  return [gedcom, sort];
}

function values(body: Body): Values {
  const v: Values = {};
  if (has(body, "title")) {
    const title = text(body.title, 200);
    if (!title) throw new Invalid("title_required");
    v.title = title;
  }
  if (has(body, "date")) [v.date_gedcom, v.date_sort] = date(body.date);
  if (has(body, "end")) [v.end_gedcom, v.end_sort] = text(body.end, 100) ? date(body.end) : [null, null];
  if (has(body, "commune")) v.commune = text(body.commune, 200);
  if (has(body, "departmentCode")) {
    v.department_code = text(body.departmentCode, 3)?.toUpperCase() ?? null;
    if (v.department_code && !/^(\d{2,3}|2[AB])$/.test(String(v.department_code))) throw new Invalid("bad_department");
  }
  if (has(body, "description")) v.description = text(body.description, 2000);
  if (has(body, "source")) v.source = text(body.source, 500);
  if (has(body, "url")) {
    v.url = text(body.url, 2000);
    if (v.url && !/^https?:\/\//i.test(String(v.url))) throw new Invalid("bad_url");
  }
  if (has(body, "isPrivate")) {
    if (typeof body.isPrivate !== "boolean") throw new Invalid();
    v.is_private = body.isPrivate ? 1 : 0;
  }
  return v;
}

type WithId = { Params: { id: string } };

export const localFactRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const v = values(body);
        if (!v.title) throw new Invalid("title_required");
        if (!v.date_sort) throw new Invalid("bad_date");
        if (v.end_sort && v.end_sort < v.date_sort) throw new Invalid("bad_years");
        return { id: insertRow(db, "local_facts", v) };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        if (!updateRow(db, "local_facts", request.params.id, values(body))) return false;
        // Les deux dates se comparent une fois la ligne à jour : un refus annule tout.
        const row = db.prepare("SELECT date_sort AS a, end_sort AS b FROM local_facts WHERE id = ?").get(request.params.id) as { a: string; b: string | null };
        if (row.b && row.b < row.a) throw new Invalid("bad_years");
        return { ok: true };
      }),
    );
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "local_facts", request.params.id) && { ok: true }));
  };
