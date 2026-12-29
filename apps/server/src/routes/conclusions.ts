/**
 * Conclusions sur les cas difficiles d'une personne. Elles se lisent avec la
 * fiche (GET /api/persons/:id) ; ici, seulement l'écriture :
 *
 *   POST   /api/conclusions       {personId, question, topic, evidence, conclusion, certainty, isPrivate} -> {id}
 *   PATCH  /api/conclusions/:id
 *   DELETE /api/conclusions/:id
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { Store } from "../db/store.ts";
import { deleteRow, exists, insertRow, updateRow, type Values } from "../tree/write.ts";
import { edit, has, Invalid, text, type Body } from "./edit.ts";

export const TOPICS = ["father", "mother", "other"] as const;
export const CERTAINTIES = ["certain", "probable", "possible", "open"] as const;
const EVIDENCE_MAX = 50;

function evidence(db: DatabaseSync, v: unknown): string {
  if (!Array.isArray(v) || v.length > EVIDENCE_MAX) throw new Invalid();
  const list = v.flatMap((item) => {
    if (!item || typeof item !== "object") throw new Invalid();
    const e = item as Body;
    if (e.side !== "for" && e.side !== "against") throw new Invalid();
    const words = text(e.text, 2000);
    const sourceId = text(e.sourceId, 100);
    if (sourceId && !exists(db, "sources", sourceId)) throw new Invalid("not_found");
    // Une ligne laissée vide dans le formulaire n'est pas une preuve.
    return words || sourceId ? [{ side: e.side, text: words ?? "", sourceId }] : [];
  });
  return JSON.stringify(list);
}

function values(db: DatabaseSync, body: Body): Values {
  const v: Values = {};
  if (has(body, "question")) {
    const question = text(body.question, 500);
    if (!question) throw new Invalid("question_required");
    v.question = question;
  }
  if (has(body, "topic")) {
    if (!(TOPICS as readonly unknown[]).includes(body.topic)) throw new Invalid();
    v.topic = String(body.topic);
  }
  if (has(body, "certainty")) {
    if (!(CERTAINTIES as readonly unknown[]).includes(body.certainty)) throw new Invalid();
    v.certainty = String(body.certainty);
  }
  if (has(body, "conclusion")) v.conclusion = text(body.conclusion, 20000);
  if (has(body, "evidence")) v.evidence = evidence(db, body.evidence);
  if (has(body, "isPrivate")) v.is_private = body.isPrivate === true ? 1 : 0;
  return v;
}

type WithId = { Params: { id: string } };

export const conclusionRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const personId = text(body.personId, 100);
        if (!personId || !exists(db, "persons", personId)) throw new Invalid("not_found");
        const v = values(db, body);
        if (!v.question) throw new Invalid("question_required");
        return { id: insertRow(db, "conclusions", { ...v, person_id: personId }) };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body) => updateRow(db, "conclusions", request.params.id, values(db, body)) && { ok: true }),
    );
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "conclusions", request.params.id) && { ok: true }));
  };
