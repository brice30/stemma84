/**
 * Jetons d'accès pour l'IA (Réglages → Accès de l'IA), propriétaire seulement :
 *
 *   GET    /api/tokens         ses jetons, actifs et retirés, avec leur dernière utilisation
 *   POST   /api/tokens         { name, scope } -> { id, token } : le jeton n'est montré qu'ici, une fois
 *   DELETE /api/tokens/:id     retire un jeton (il ne marche plus, il reste dans la liste)
 *
 * Un jeton s'envoie dans l'en-tête « Authorization: Bearer <jeton> ». Il agit au
 * nom du propriétaire, seulement sur l'arbre : ni comptes, ni sauvegardes, ni
 * jetons, ni réglages de sécurité (voir auth/guard.ts). Il ne modifie rien :
 *   - portée « read » : lecture seule ;
 *   - portée « propose » : lecture, et propositions de modification que
 *     l'utilisateur accepte ou refuse (routes/proposals.ts). Elle écrit seule dans
 *     son journal de recherches et change le statut des corrections (routes/research.ts).
 * Le serveur ne garde que l'empreinte SHA-256 du jeton.
 */
import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import type { Store } from "../db/store.ts";
import { audit } from "../auth/audit.ts";
import { requireAi } from "../auth/guard.ts";
import { randomToken, sha256 } from "../security/crypto.ts";

/** Préfixe des jetons, pour les reconnaître d'un coup d'œil (et pour les outils qui repèrent les secrets). */
export const TOKEN_PREFIX = "stemma84_";

export const tokenRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;

    app.get("/", async (request, reply) => {
      if (!requireAi(request, reply)) return;
      return db()
        .prepare(
          "SELECT id, name, scope, created_at, last_used_at, revoked_at FROM api_tokens WHERE user_id = ? AND grant_id IS NULL ORDER BY revoked_at IS NOT NULL, created_at DESC",
        )
        .all(request.user!.id)
        .map((r) => ({
          id: String(r.id),
          name: String(r.name),
          scope: String(r.scope),
          createdAt: String(r.created_at),
          lastUsedAt: (r.last_used_at as string | null) ?? null,
          revokedAt: (r.revoked_at as string | null) ?? null,
        }));
    });

    app.post("/", async (request, reply) => {
      if (!requireAi(request, reply)) return;
      const raw = (request.body as { name?: unknown } | undefined)?.name;
      const name = typeof raw === "string" ? raw.trim().slice(0, 100) : "";
      if (!name) return reply.code(400).send({ error: "label_required" });
      const rawScope = (request.body as { scope?: unknown } | undefined)?.scope ?? "read";
      if (rawScope !== "read" && rawScope !== "propose") return reply.code(400).send({ error: "invalid" });
      const scope = rawScope;
      const id = randomUUID();
      const token = `${TOKEN_PREFIX}${randomToken()}`;
      db()
        .prepare("INSERT INTO api_tokens (id, user_id, name, token_hash, scope, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, request.user!.id, name, sha256(token), scope, new Date().toISOString());
      audit(db(), { action: "token_created", userId: request.user!.id, username: request.user!.username, ip: request.ip, detail: { id, name, scope } });
      return { id, token };
    });

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) => {
      if (!requireAi(request, reply)) return;
      const result = db()
        .prepare("UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL AND grant_id IS NULL")
        .run(new Date().toISOString(), request.params.id, request.user!.id);
      if (result.changes === 0) return reply.code(404).send({ error: "not_found" });
      audit(db(), { action: "token_revoked", userId: request.user!.id, username: request.user!.username, ip: request.ip, detail: { id: request.params.id } });
      return { ok: true };
    });
  };
