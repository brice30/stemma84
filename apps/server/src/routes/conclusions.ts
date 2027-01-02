/**
 * Conclusions sur les cas difficiles d'une personne. Elles se lisent avec la
 * fiche (GET /api/persons/:id) ; ici, seulement l'écriture :
 *
 *   POST   /api/conclusions       {personId, question, topic, evidence, conclusion, certainty, isPrivate} -> {id}
 *   PATCH  /api/conclusions/:id
 *   DELETE /api/conclusions/:id
 *
 * L'IA en propose (create_conclusion, update_conclusion) : proposedConclusion les relit
 * à l'arrivée, et conclusionCard les montre en entier sur la carte de la proposition.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { Store } from "../db/store.ts";
import { deleteRow, exists, insertRow, updateRow, type Values } from "../tree/write.ts";
import { conclusionsOf, withTitles, type Conclusion } from "../persons/conclusions.ts";
import { edit, has, Invalid, text, type Body } from "./edit.ts";

export const TOPICS = ["father", "mother", "other"] as const;
export const CERTAINTIES = ["certain", "probable", "possible", "open"] as const;
const EVIDENCE_MAX = 50;

/** `strict` : un acte inconnu est refusé ; sinon la preuve est gardée (acte supprimé depuis la proposition). */
function evidence(db: DatabaseSync, v: unknown, strict = true): string {
  if (!Array.isArray(v) || v.length > EVIDENCE_MAX) throw new Invalid();
  const list = v.flatMap((item) => {
    if (!item || typeof item !== "object") throw new Invalid();
    const e = item as Body;
    if (e.side !== "for" && e.side !== "against") throw new Invalid();
    const words = text(e.text, 2000);
    const sourceId = text(e.sourceId, 100);
    if (strict && sourceId && !exists(db, "sources", sourceId)) throw new Invalid("not_found");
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

/** La conclusion que vise une proposition, ou undefined ; les privées seulement si `withPrivate`. */
function visible(db: DatabaseSync, path: string, withPrivate = false): { personId: string; current: Conclusion } | undefined {
  const id = decodeURIComponent(/^\/api\/conclusions\/([^/]+)$/.exec(path)?.[1] ?? "");
  const r = db.prepare("SELECT person_id FROM conclusions WHERE id = ? AND (is_private = 0 OR ?) AND deleted_at IS NULL").get(id, withPrivate ? 1 : 0);
  const current = r && conclusionsOf(db, String(r.person_id)).find((c) => c.id === id);
  return current && { personId: String(r.person_id), current };
}

/**
 * Relit une conclusion proposée par l'IA ; lève Invalid avec ce qu'elle doit corriger.
 * Plus exigeante que le formulaire : des preuves et un degré sont obligatoires. Une
 * conclusion privée répond comme si elle n'existait pas.
 */
export function proposedConclusion(db: DatabaseSync, operation: string, path: string, body: Body): void {
  const creating = operation === "create_conclusion";
  if (creating && !text(body.personId, 100)) throw new Invalid("person_required");
  if (!creating && !visible(db, path)) throw new Invalid("conclusion_not_found");
  if (!creating && Object.keys(body).length === 0) throw new Invalid();
  if (creating && !has(body, "certainty")) throw new Invalid("certainty_required");
  if (Array.isArray(body.evidence))
    for (const e of body.evidence as Body[]) if (e && typeof e.sourceId === "string" && e.sourceId.trim() && !exists(db, "sources", e.sourceId.trim())) throw new Invalid("source_not_found");
  const v = values(db, body);
  if (creating && !v.question) throw new Invalid("question_required");
  if ((creating || has(body, "evidence")) && (v.evidence ?? "[]") === "[]") throw new Invalid("evidence_required");
}

export interface ConclusionCard {
  personId: string;
  proposed: Omit<Conclusion, "id" | "isPrivate">;
  /** Ce qu'elle remplacerait ; null pour une nouvelle conclusion. */
  current: Conclusion | null;
}

/** Une conclusion proposée, telle qu'elle serait une fois acceptée, et celle d'avant. null : la conclusion visée n'est plus là, ou l'IA (`forAi`) n'a pas à la lire. */
export function conclusionCard(db: DatabaseSync, operation: string, path: string, body: Body, forAi: boolean): ConclusionCard | null {
  const target = operation === "update_conclusion" ? visible(db, path, !forAi) : undefined;
  if (operation === "update_conclusion" && !target) return null;
  const base = target?.current ?? { question: "", topic: "other" as const, conclusion: null, certainty: "open" as const, evidence: [] };
  return {
    personId: target?.personId ?? String(body.personId),
    current: target?.current ?? null,
    proposed: {
      question: typeof body.question === "string" ? body.question.trim() : base.question,
      topic: (body.topic as Conclusion["topic"] | undefined) ?? base.topic,
      conclusion: has(body, "conclusion") ? text(body.conclusion, 20000) : base.conclusion,
      certainty: (body.certainty as Conclusion["certainty"] | undefined) ?? base.certainty,
      evidence: has(body, "evidence") ? withTitles(db, JSON.parse(evidence(db, body.evidence, false)) as Parameters<typeof withTitles>[1]) : base.evidence,
    },
  };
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
