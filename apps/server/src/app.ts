/**
 * Builds the HTTP application. Kept separate from index.ts (which only starts
 * listening) so that tests can create an app on a temporary database.
 */
import path from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import type { ServerConfig } from "./config.ts";
import type { Store } from "./db/store.ts";
import type { BackupService } from "./backup/service.ts";
import { registerGuard } from "./auth/guard.ts";
import { refreshSourceTitles } from "./sources/titles.ts";
import { transaction } from "./tree/write.ts";
import { correctionRoutes, researchRoutes } from "./routes/research.ts";
import { treeRoutes } from "./routes/tree.ts";
import { kinshipRoutes } from "./routes/kinship.ts";
import { compactRoutes } from "./routes/compact.ts";
import { dashboardRoutes } from "./routes/dashboard.ts";
import { checkRoutes } from "./routes/checks.ts";
import { mediaRoutes, portraitRoutes, sourceImageRoutes } from "./routes/media.ts";
import { registerSecurityHeaders } from "./security/headers.ts";
import { healthRoutes } from "./routes/health.ts";
import { authRoutes } from "./routes/auth.ts";
import { accountRoutes } from "./routes/accounts.ts";
import { tokenRoutes } from "./routes/tokens.ts";
import { mcpRoutes } from "./routes/mcp.ts";
import { proposalRoutes } from "./routes/proposals.ts";
import { backupRoutes } from "./routes/backups.ts";
import { preferencesRoutes } from "./routes/preferences.ts";
import { gedcomRoutes } from "./routes/gedcom.ts";
import { personRoutes } from "./routes/persons.ts";
import { eventRoutes, noteRoutes, personEditRoutes, placeRoutes } from "./routes/edit.ts";
import { placeMapRoutes } from "./routes/places.ts";
import { familyRoutes, relativeRoutes } from "./routes/family.ts";
import { citationRoutes, repositoryRoutes, sourceRoutes } from "./routes/sources.ts";

export interface AppDependencies {
  config: ServerConfig;
  store: Store;
  backups: BackupService;
}

export async function buildApp({ config, store, backups }: AppDependencies): Promise<FastifyInstance> {
  // Titres standard des sources : rattrape les bases d'avant cette règle (sans effet ensuite).
  transaction(store.db, () => refreshSourceTitles(store.db));
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
    // Behind a reverse proxy, the visitor's address and the protocol (https)
    // come from X-Forwarded-* headers, trusted only from the declared proxy.
    trustProxy: config.trustProxy ?? false,
  });

  registerSecurityHeaders(app);
  registerGuard(app, store, config);

  // Every API route lives under /api, so that the web app can use all other paths.
  await app.register(healthRoutes(store), { prefix: "/api" });
  await app.register(authRoutes(store, config), { prefix: "/api/auth" });
  await app.register(accountRoutes(store), { prefix: "/api/accounts" });
  await app.register(tokenRoutes(store), { prefix: "/api/tokens" });
  await app.register(mcpRoutes, { prefix: "/api/mcp" });
  await app.register(proposalRoutes(store), { prefix: "/api/proposals" });
  await app.register(backupRoutes(backups), { prefix: "/api/backups" });
  await app.register(preferencesRoutes(store), { prefix: "/api/preferences" });
  await app.register(gedcomRoutes(store, backups), { prefix: "/api/gedcom" });
  await app.register(personRoutes(store), { prefix: "/api/persons" });
  await app.register(personEditRoutes(store), { prefix: "/api/persons" });
  await app.register(relativeRoutes(store), { prefix: "/api/persons" });
  await app.register(familyRoutes(store), { prefix: "/api/families" });
  await app.register(eventRoutes(store), { prefix: "/api/events" });
  await app.register(sourceRoutes(store), { prefix: "/api/sources" });
  await app.register(repositoryRoutes(store), { prefix: "/api/repositories" });
  await app.register(citationRoutes(store), { prefix: "/api/citations" });
  await app.register(noteRoutes(store), { prefix: "/api/notes" });
  await app.register(placeRoutes(store), { prefix: "/api/places" });
  await app.register(placeMapRoutes(store), { prefix: "/api/places" });
  await app.register(portraitRoutes(store, config.mediaDir), { prefix: "/api/persons" });
  await app.register(mediaRoutes(store, config.mediaDir), { prefix: "/api/media" });
  await app.register(sourceImageRoutes(store, config.mediaDir), { prefix: "/api/sources" });
  await app.register(researchRoutes(store), { prefix: "/api/research" });
  await app.register(correctionRoutes(store), { prefix: "/api/corrections" });
  await app.register(treeRoutes(store), { prefix: "/api/tree" });
  await app.register(kinshipRoutes(store), { prefix: "/api/tree" });
  await app.register(compactRoutes(store), { prefix: "/api/tree" });
  await app.register(dashboardRoutes(store, backups), { prefix: "/api/dashboard" });
  await app.register(checkRoutes(store), { prefix: "/api/checks" });

  if (config.webDir) {
    // Production: the same server delivers the web app, so only one port is
    // needed behind the reverse proxy.
    await app.register(fastifyStatic, { root: config.webDir });
    // Unknown non-API paths go to the web app (client-side routing).
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith("/api/")) {
        return reply.code(404).send({ error: "not_found" });
      }
      return reply.sendFile("index.html", path.resolve(config.webDir!));
    });
  }

  return app;
}
