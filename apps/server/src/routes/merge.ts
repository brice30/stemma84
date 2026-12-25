/**
 * Fusion de deux personnes, sous /api/persons (propriétaire et éditeurs) :
 *
 *   GET  /:a/merge/:b   comparaison détail par détail (voir persons/merge.ts)
 *   POST /:a/merge/:b   { choices: { "name:given": "a" | "b", "event:BIRT": "a" | "b" | "both", … }, confirm: true }
 *                       réunit la personne b dans la personne a -> { kept, removed }
 *
 * Chaque différence doit être tranchée (merge_choice_missing) ; confirm: true
 * est exigé, l'écran demandant deux confirmations avant de l'envoyer.
 * La fusion est une révision de l'Historique : elle s'annule comme les autres.
 */
import type { FastifyPluginAsync } from "fastify";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";
import { compareForMerge, mergePersons } from "../persons/merge.ts";
import { edit, Invalid } from "./edit.ts";

export const mergeRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Params: { a: string; b: string } }>("/:a/merge/:b", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      try {
        return compareForMerge(store.db, request.params.a, request.params.b);
      } catch (error) {
        if (error instanceof Invalid) {
          const code = error.code;
          return reply.code(code === "not_found" ? 404 : 422).send({ error: code });
        }
        throw error;
      }
    });
    app.post<{ Params: { a: string; b: string } }>("/:a/merge/:b", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        if (body.confirm !== true) throw new Invalid("merge_not_confirmed");
        const choices = body.choices && typeof body.choices === "object" && !Array.isArray(body.choices) ? (body.choices as Record<string, unknown>) : {};
        return mergePersons(db, request.params.a, request.params.b, choices);
      }),
    );
  };
