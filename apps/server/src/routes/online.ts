/**
 * Adresse publique confirmée, sous /api/online (voir online.ts). Propriétaire du premier arbre.
 *
 *   GET    /    { managed, fixed, publicUrl, ignored, proxyChanged } ; fixed : adresse donnée par STEMMA_PUBLIC_URL,
 *               seul le proxy reste à confirmer
 *   PUT    /    { url } : « oui, c'est l'adresse du site » ; { ignore: url } : « non, ne plus demander »
 *   DELETE /    oublie l'adresse confirmée
 */
import type { FastifyPluginAsync } from "fastify";
import { audit } from "../auth/audit.ts";
import { requireRole } from "../auth/guard.ts";
import { publicOrigin, type ServerConfig } from "../config.ts";
import type { Store } from "../db/store.ts";
import { announcedProxy } from "../online.ts";

export const onlineRoutes =
  (store: Store, config: ServerConfig): FastifyPluginAsync =>
  async (app) => {
    const { online } = config;
    // Un seul serveur, une seule adresse : elle se règle depuis le premier arbre.
    const managed = online.managed || config.desktop || config.basePath !== "";

    app.addHook("preHandler", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
    });

    app.get("/", async (request) => {
      const proxy = announcedProxy(request.raw.socket.remoteAddress, request.headers);
      return { managed, fixed: config.publicUrl !== null, publicUrl: config.publicUrl ?? online.publicUrl, ignored: online.ignored, proxyChanged: proxy !== null && !online.trusts(proxy) };
    });

    app.put("/", async (request, reply) => {
      if (managed) return reply.code(409).send({ error: "invalid" });
      const { url, ignore } = (request.body ?? {}) as { url?: unknown; ignore?: unknown };
      const given = url ?? ignore;
      let origin: string | null = null;
      try {
        origin = typeof given === "string" ? publicOrigin(given) : null;
      } catch {
        // Pas une adresse de site.
      }
      // Le navigateur dit d'où vient la demande : on ne confirme que l'adresse où l'on est.
      const from = request.headers.origin;
      if (!origin?.startsWith("https://") || (from && from !== origin)) return reply.code(400).send({ error: "invalid" });
      if (config.publicUrl !== null && origin !== config.publicUrl) return reply.code(409).send({ error: "invalid" });
      if (url === undefined) {
        online.ignore(origin);
        return { ok: true };
      }
      const proxy = announcedProxy(request.raw.socket.remoteAddress, request.headers);
      online.confirm(origin, proxy);
      audit(store.realDb, { action: "online_address", userId: request.user!.id, username: request.user!.username, ip: request.ip, detail: { url: origin, proxy } });
      return { ok: true };
    });

    app.delete("/", async (request, reply) => {
      if (managed) return reply.code(409).send({ error: "invalid" });
      online.forget();
      audit(store.realDb, { action: "online_address", userId: request.user!.id, username: request.user!.username, ip: request.ip, detail: { url: null } });
      return { ok: true };
    });
  };
