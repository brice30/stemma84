/**
 * Détail d'un acte notarié ou d'une succession. Il se lit avec sa source
 * (GET /api/sources/:id, champ deed) ; ici, seulement l'écriture :
 *
 *   POST   /api/deeds/:sourceId   {type, notary, notaryPlace, registered, notes, people, assets, replace?}
 *                                 L'acte entier à chaque fois. Sans `replace`, un acte déjà détaillé est
 *                                 refusé (deed_exists) : l'IA (opération enter_deed) ne remplace jamais
 *                                 ce que l'utilisateur a écrit.
 *   DELETE /api/deeds/:sourceId   retire le détail ; la source reste
 */
import type { FastifyPluginAsync } from "fastify";
import type { Store } from "../db/store.ts";
import { exists } from "../tree/write.ts";
import { deleteDeed, hasDeed, readDeed, saveDeed } from "../deeds/deeds.ts";
import { edit, Invalid } from "./edit.ts";

type WithId = { Params: { sourceId: string } };
export const deedRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.post<WithId>("/:sourceId", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const { sourceId } = request.params;
        if (!exists(db, "sources", sourceId)) throw new Invalid("source_not_found");
        if (hasDeed(db, sourceId) && body.replace !== true) throw new Invalid("deed_exists");
        return { id: saveDeed(db, sourceId, readDeed(db, body)) };
      }),
    );
    app.delete<WithId>("/:sourceId", async (request, reply) => edit(store, request, reply, (db) => deleteDeed(db, request.params.sourceId) && { ok: true }));
  };
