/**
 * Preferences of the tree, under /api/preferences.
 *
 *   GET /    the preferences, completed with the defaults (every signed-in user)
 *   PUT /    replaces them (owner); the answer is the stored result
 *
 * Values are checked by withDefaults(): anything unknown or of the wrong type
 * is replaced by its default, so a bad request cannot break the tree.
 */
import type { FastifyPluginAsync } from "fastify";
import { withDefaults, type Preferences } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";

export function readPreferences(store: Store): Preferences {
  const row = store.db.prepare("SELECT value FROM preferences WHERE id = 1").get();
  return withDefaults(row ? JSON.parse(String(row.value)) : {});
}

export const preferencesRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async () => readPreferences(store));

    app.put("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const value = withDefaults(request.body);
      store.db
        .prepare(
          `INSERT INTO preferences (id, value, updated_at, updated_by) VALUES (1, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        )
        .run(JSON.stringify(value), new Date().toISOString(), request.user!.id);
      return value;
    });
  };
