/**
 * Journal des recherches de l'IA, sous /api/ai-searches.
 *
 *   GET    /?personId=&q=&limit=   les recherches, les plus récentes d'abord ; `news` : ce que
 *                                  l'arbre a appris depuis sur la personne (persons/news.ts),
 *                                  null si la recherche ne porte sur aucune fiche
 *   POST   /                       {lookedFor, searchedIn, result, personId?, terms?, url?,
 *                                  summary?, whyAgain?} -> {id} (jeton « lecture et propositions »)
 *   DELETE /:id                    efface une ligne : l'IA pourra refaire la recherche
 *
 * L'assistant y écrit seul, sans proposition à accepter : rien n'entre dans
 * l'arbre, et un journal qui attendrait un accord ne lui servirait à rien.
 * Un compte limité à une branche n'y voit que les recherches de sa propre IA.
 */
import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { requireRole, treeSeenBy } from "../auth/guard.ts";
import type { Store } from "../db/store.ts";
import { newsSince } from "../persons/news.ts";
import { Invalid, text } from "./edit.ts";

const RESULTS: readonly unknown[] = ["found", "nothing", "partial"];
/** Une IA qui tourne en boucle ne remplit pas la base. */
export const DAILY_SEARCHES = 500;

type Row = Record<string, string | null>;
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export const aiSearchRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const nameIn = (request: FastifyRequest) =>
      treeSeenBy(request, store).prepare(
        `SELECT trim(coalesce(n.surname, '') || ' ' || coalesce(n.given, '')) AS name FROM persons p
         LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL WHERE p.id = ? AND p.deleted_at IS NULL`,
      );

    app.get<{ Querystring: { personId?: string; q?: string; limit?: string } }>("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const { personId, q } = request.query;
      const limit = Math.min(Math.max(Number(request.query.limit) || 500, 1), 500);
      const own = request.user!.branch ? request.user!.id : null;
      const words = fold(q ?? "").split(/\s+/).filter(Boolean);
      const found = (
        store.realDb
          .prepare("SELECT * FROM ai_searches WHERE (? IS NULL OR user_id = ?) AND (? IS NULL OR person_id = ?) ORDER BY created_at DESC, rowid DESC")
          .all(own, own, personId ?? null, personId ?? null) as Row[]
      ).filter((r) => {
        const said = fold([r.person_label, r.looked_for, r.searched_in, r.terms, r.summary].filter(Boolean).join(" "));
        return words.every((w) => said.includes(w));
      });
      const name = nameIn(request);
      const tree = treeSeenBy(request, store);
      return {
        total: found.length,
        searches: found.slice(0, limit).map((r) => {
          const person = r.person_id ? (name.get(r.person_id) as { name: string } | undefined) : undefined;
          return {
            id: r.id,
            date: r.created_at,
            person: person ? { id: r.person_id, name: person.name } : null,
            personLabel: r.person_label,
            lookedFor: r.looked_for,
            searchedIn: r.searched_in,
            terms: r.terms,
            url: r.url,
            result: r.result,
            summary: r.summary,
            whyAgain: r.why_again,
            by: r.token_name,
            news: person ? newsSince(tree, r.person_id!, r.created_at!) : null,
          };
        }),
      };
    });

    app.post("/", async (request, reply) => {
      if (request.tokenScope !== "propose") return reply.code(403).send({ error: "forbidden" });
      const b = (request.body ?? {}) as Record<string, unknown>;
      try {
        const [lookedFor, searchedIn] = [text(b.lookedFor, 500), text(b.searchedIn, 300)];
        if (!lookedFor || !searchedIn || !RESULTS.includes(b.result)) throw new Invalid();
        const url = text(b.url, 2000);
        if (url && !/^https?:\/\//i.test(String(url))) throw new Invalid("bad_url");
        const personId = text(b.personId, 100);
        const person = personId ? (nameIn(request).get(personId) as { name: string } | undefined) : undefined;
        if (personId && !person) return reply.code(404).send({ error: "not_found" });
        const now = new Date();
        const db = store.realDb;
        const recent = db.prepare("SELECT COUNT(*) AS n FROM ai_searches WHERE user_id = ? AND created_at > ?").get(request.user!.id, new Date(now.getTime() - 86_400_000).toISOString());
        if (Number(recent!.n) >= DAILY_SEARCHES) return reply.code(429).send({ error: "too_many_searches" });
        const token = request.tokenId ? db.prepare("SELECT name FROM api_tokens WHERE id = ?").get(request.tokenId) : undefined;
        const id = randomUUID();
        db.prepare(
          `INSERT INTO ai_searches (id, user_id, token_name, person_id, person_label, looked_for, searched_in, terms, url, result, summary, why_again, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(id, request.user!.id, (token?.name as string | undefined) ?? null, personId, person?.name ?? null, lookedFor, searchedIn, text(b.terms, 500), url, String(b.result), text(b.summary, 2000), text(b.whyAgain, 500), now.toISOString());
        return { id };
      } catch (e) {
        if (e instanceof Invalid) return reply.code(400).send({ error: e.message || "invalid" });
        throw e;
      }
    });

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) => {
      if (request.tokenScope) return reply.code(403).send({ error: "forbidden" });
      if (!requireRole(request, reply, "owner", "editor")) return;
      const own = request.user!.branch ? request.user!.id : null;
      const done = store.realDb.prepare("DELETE FROM ai_searches WHERE id = ? AND (? IS NULL OR user_id = ?)").run(request.params.id, own, own);
      return done.changes ? { ok: true } : reply.code(404).send({ error: "not_found" });
    });
  };
