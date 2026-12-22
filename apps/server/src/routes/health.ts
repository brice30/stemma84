/**
 * GET /api/health: tells whether the server and its database answer.
 * Used by Docker's health check and by the desktop app to know whether the
 * server is reachable (online or offline mode), and to show the installed
 * version. Public: it reveals nothing sensitive.
 */
import type { FastifyPluginAsync } from "fastify";
import { readFileSync } from "node:fs";
import type { Store } from "../db/store.ts";

/** Numéro de version du serveur installé (celui de apps/server/package.json, tenu égal à celui du projet). */
// (Dans l'application Windows, le serveur est d'un seul fichier : la version est donnée par STEMMA_VERSION.)
export const SERVER_VERSION: string = process.env.STEMMA_VERSION || JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;

export const healthRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/health", async () => {
      const row = store.db.prepare("SELECT COUNT(*) AS n FROM schema_migrations").get();
      return { status: "ok", version: SERVER_VERSION, schemaMigrations: Number(row?.n ?? 0) };
    });
  };
