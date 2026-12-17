/**
 * GET /api/health: tells whether the server and its database answer.
 * Used by Docker's health check and by the desktop app to know whether the
 * server is reachable (online or offline mode). Public: it reveals nothing.
 */
import type { FastifyPluginAsync } from "fastify";
import type { Store } from "../db/store.ts";

export const healthRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/health", async () => {
      const row = store.db.prepare("SELECT COUNT(*) AS n FROM schema_migrations").get();
      return { status: "ok", schemaMigrations: Number(row?.n ?? 0) };
    });
  };
