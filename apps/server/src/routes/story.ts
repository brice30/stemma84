/**
 * Récit de famille (story/story.ts), pour l'écran Outils → Récit de famille :
 *
 *   GET /api/story?personId=&scope=&generations=&lang=&living=&private=&notes=&questions=&history=
 *
 * Les personnes vivantes et ce qui est privé en sont absents, sauf « living=1 »
 * et « private=1 » : un récit s'imprime et se donne. Un lecteur, ou un compte
 * limité à une branche, ne peut rien obtenir de plus que ce qu'il voit déjà.
 */
import type { FastifyPluginAsync } from "fastify";
import type { Store } from "../db/store.ts";
import { readerDatabase, SHOWS_ALL, SHOWS_NOTHING_MORE } from "../privacy/reader-view.ts";
import { STORY_SCOPES, writeStory, type StoryScope } from "../story/story.ts";
import { readPreferences } from "./preferences.ts";

export const storyRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Querystring: Record<string, string | undefined> }>("/", async (request, reply) => {
      const q = request.query;
      const base = store.db;
      const scope = (q.scope ?? "ancestors") as StoryScope;
      const generations = Number(q.generations ?? 4);
      if (!STORY_SCOPES.includes(scope) || !Number.isInteger(generations) || generations < 1 || generations > 20) return reply.code(400).send({ error: "invalid" });
      if (!q.personId || !base.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(q.personId)) return reply.code(404).send({ error: "not_found" });
      const [living, priv] = [q.living === "1", q.private === "1"];
      const db = living && priv ? base : readerDatabase(base, { ...SHOWS_ALL, living, privatePeople: priv, privateActs: priv });
      return writeStory(
        db,
        base,
        { personId: q.personId, scope, generations, lang: q.lang === "en" ? "en" : "fr", notes: q.notes === "1", questions: q.questions === "1", history: q.history === "1", publicConclusions: request.tokenScope !== undefined, living: living && !request.tokenScope, ...(request.tokenScope ? { acts: readerDatabase(store.realDb, SHOWS_NOTHING_MORE, request.user!.branch) } : {}) },
        readPreferences(store).completeness,
        !living || !priv,
      );
    });
  };
