/**
 * Contrôle des données, sous /api/checks (propriétaire et éditeurs).
 *
 *   GET    /             problèmes trouvés, à part ceux qui ont été ignorés (encore présents
 *                         dans l'arbre), avec le nom et les années des personnes
 *   POST   /ignore       { key } : ne plus montrer ce problème (jugé normal)
 *   POST   /unignore     { key } : montrer de nouveau un problème ignoré
 *   DELETE /ignore       montrer de nouveau tous les problèmes ignorés
 *
 * L'analyse (checks/analyse.ts) est refaite à chaque GET : elle suit donc
 * toutes les modifications, sans bouton à presser.
 */
import type { FastifyPluginAsync } from "fastify";
import { shortYear } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";
import { analyse } from "../checks/analyse.ts";
import { readPreferences } from "./preferences.ts";

type Row = Record<string, unknown>;

export const checkRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const db = store.db;
      const prefs = readPreferences(store);
      const main = prefs.general.rootPersonId;
      const ignored = new Set((db.prepare("SELECT key FROM check_ignored").all() as Row[]).map((r) => String(r.key)));
      const all = analyse(db, prefs.consistency, main && main !== "" ? main : null);
      const findings = all.filter((f) => !ignored.has(f.key));
      // Les problèmes ignorés qui existent toujours : on peut les revoir et les remontrer un par un.
      const ignoredFindings = all.filter((f) => ignored.has(f.key));

      // Nom et années des personnes citées, pour l'affichage.
      const ids = [...new Set(all.flatMap((f) => f.personIds))];
      const people: Record<string, { surname: string; given: string; years: string }> = {};
      const nameOf = db.prepare(
        `SELECT n.surname, n.given FROM person_names n WHERE n.person_id = ? AND n.position = 0 AND n.deleted_at IS NULL`,
      );
      const dateOf = db.prepare(
        `SELECT type, date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL AND date_gedcom IS NOT NULL AND type IN ('BIRT','CHR','BAPM','DEAT','BURI','CREM')`,
      );
      for (const id of ids) {
        const n = nameOf.get(id) as Row | undefined;
        const events = dateOf.all(id) as Row[];
        const first = (types: string[]) => {
          for (const type of types) {
            const e = events.find((x) => x.type === type);
            if (e) return shortYear(String(e.date_gedcom));
          }
          return null;
        };
        const birth = first(["BIRT", "CHR", "BAPM"]);
        const death = first(["DEAT", "BURI", "CREM"]);
        people[id] = {
          surname: String(n?.surname ?? ""),
          given: String(n?.given ?? ""),
          years: birth || death ? `${birth ?? "?"} – ${death ?? ""}`.trim() : "",
        };
      }
      return { findings, ignoredFindings, people, ignored: ignoredFindings.length };
    });

    app.post("/ignore", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const key = (request.body as { key?: unknown } | null)?.key;
      if (typeof key !== "string" || key.length === 0 || key.length > 2000) return reply.code(400).send({ error: "invalid" });
      store.db
        .prepare("INSERT INTO check_ignored (key, ignored_at, ignored_by) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING")
        .run(key, new Date().toISOString(), request.user!.id);
      return { ok: true };
    });

    app.post("/unignore", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const key = (request.body as { key?: unknown } | null)?.key;
      if (typeof key !== "string" || key.length === 0 || key.length > 2000) return reply.code(400).send({ error: "invalid" });
      store.db.prepare("DELETE FROM check_ignored WHERE key = ?").run(key);
      return { ok: true };
    });

    app.delete("/ignore", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      store.db.prepare("DELETE FROM check_ignored").run();
      return { ok: true };
    });
  };
