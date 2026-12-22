/**
 * Propositions de modification de l'IA, sous /api/proposals.
 *
 *   POST /                 { operation, method, path, body, summary, reason } : enregistre une
 *                          proposition (jeton « lecture et propositions » seulement)
 *   GET  /?status=pending  les propositions, les plus récentes d'abord (propriétaire, éditeurs, jetons)
 *   POST /:id/accept       applique la proposition (propriétaire, éditeurs)
 *   POST /:id/reject       la refuse (propriétaire, éditeurs)
 *
 * Une proposition est un appel de l'API mis en attente. Seules les opérations
 * de saisie courantes sont permises (OPERATIONS de @stemma84/mcp : créer ou
 * modifier une personne, un événement, une note, une source, une citation, une
 * recherche, une correction, rattacher une image du dossier d'import ; jamais
 * de suppression). L'acceptation rejoue
 * l'appel au nom de la personne qui accepte, avec son cookie et son jeton
 * CSRF : l'API vérifie la saisie comme si elle l'avait tapée elle-même, la
 * modification est versionnée et inscrite au journal comme les autres.
 */
import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { OPERATIONS, unknownFields, type Operation } from "@stemma84/mcp";
import type { Store } from "../db/store.ts";
import { audit } from "../auth/audit.ts";
import { cleanImportPath, importFileOf, sourcesOfEvent } from "./media-import.ts";
import { requireRole } from "../auth/guard.ts";

const STATUSES = ["pending", "accepted", "rejected", "failed"];
/** Morceau de chemin : un identifiant (UUID, ou ce qu'un import a pu créer). */
const ID = "[A-Za-z0-9_-]{1,100}";

/** La proposition correspond-elle exactement à l'opération annoncée ? */
function allowed(operation: string, method: string, path: string): boolean {
  const op = OPERATIONS[operation as Operation];
  if (!op || op.method !== method) return false;
  const pattern = op.path("\u0000").replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace("\u0000", ID);
  return new RegExp(`^${pattern}$`).test(path);
}

function row(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    tokenName: (r.token_name as string | null) ?? null,
    operation: String(r.operation),
    method: String(r.method),
    path: String(r.path),
    body: JSON.parse(String(r.body)) as Record<string, unknown>,
    summary: String(r.summary),
    reason: String(r.reason),
    status: String(r.status),
    createdAt: String(r.created_at),
    decidedAt: (r.decided_at as string | null) ?? null,
    decidedBy: (r.decided_by as string | null) ?? null,
    result: r.result ? (JSON.parse(String(r.result)) as unknown) : null,
  };
}

export const proposalRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;

    app.post("/", async (request, reply) => {
      if (request.tokenScope !== "propose") return reply.code(403).send({ error: "forbidden" });
      const b = (request.body ?? {}) as Record<string, unknown>;
      const operation = String(b.operation ?? "");
      const method = String(b.method ?? "");
      const path = String(b.path ?? "");
      const summary = typeof b.summary === "string" ? b.summary.trim().slice(0, 300) : "";
      const reason = typeof b.reason === "string" ? b.reason.trim().slice(0, 4000) : "";
      const body = b.body && typeof b.body === "object" && !Array.isArray(b.body) ? b.body : null;
      if (!allowed(operation, method, path) || !body || !summary || !reason) return reply.code(400).send({ error: "invalid" });
      // Un champ que l'opération ne lit pas : refusé tout de suite, plutôt qu'ignoré ou en échec à l'acceptation.
      const unknown = unknownFields(operation as Operation, body as Record<string, unknown>);
      if (unknown.length) return reply.code(400).send({ error: "unknown_fields", fields: unknown });
      // Rattacher une image : on vérifie dès maintenant ce qui ferait échouer l'acceptation,
      // pour que l'assistant corrige sa proposition au lieu de la laisser « à revoir ».
      if (operation === "attach_media") {
        const f = body as Record<string, unknown>;
        try {
          cleanImportPath(importFileOf(f));
        } catch {
          return reply.code(400).send({ error: "import_path_invalid" });
        }
        if (!f.sourceId && !f.eventId) return reply.code(400).send({ error: "attach_target_required" });
        // Un événement déjà sourcé : dire à l'assistant dans quelle(s) source(s) ranger l'image.
        if (!f.sourceId && typeof f.eventId === "string" && f.newSource !== true) {
          const sources = sourcesOfEvent(db(), f.eventId);
          if (sources.length) return reply.code(400).send({ error: "event_has_source", sources });
        }
      }
      const json = JSON.stringify(body);
      if (json.length > 200_000) return reply.code(400).send({ error: "too_large" });
      const pending = Number(db().prepare("SELECT COUNT(*) AS n FROM proposals WHERE status = 'pending'").get()?.n ?? 0);
      if (pending >= 2000) return reply.code(429).send({ error: "too_many_proposals" });
      const token = request.tokenId ? db().prepare("SELECT name FROM api_tokens WHERE id = ?").get(request.tokenId) : undefined;
      const id = randomUUID();
      db()
        .prepare(
          `INSERT INTO proposals (id, token_id, token_name, operation, method, path, body, summary, reason, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, request.tokenId ?? null, (token?.name as string | undefined) ?? null, operation, method, path, json, summary, reason, new Date().toISOString());
      return { id };
    });

    app.get<{ Querystring: { status?: string } }>("/", async (request, reply) => {
      if (!request.tokenScope && !requireRole(request, reply, "owner", "editor")) return;
      const status = request.query.status;
      if (status && !STATUSES.includes(status)) return reply.code(400).send({ error: "invalid" });
      const rows = db()
        .prepare(`SELECT * FROM proposals ${status ? "WHERE status = ?" : ""} ORDER BY status <> 'pending', created_at DESC LIMIT 3000`)
        .all(...(status ? [status] : []));
      return rows.map(row);
    });

    app.post<{ Params: { id: string } }>("/:id/accept", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const found = db().prepare("SELECT * FROM proposals WHERE id = ?").get(request.params.id);
      if (!found) return reply.code(404).send({ error: "not_found" });
      const p = row(found);
      if (p.status !== "pending" && p.status !== "failed") return reply.code(409).send({ error: "already_decided" });
      if (!allowed(p.operation, p.method, p.path)) return reply.code(400).send({ error: "invalid" });
      // Rejoue l'appel avec la session de la personne qui accepte : mêmes droits, mêmes contrôles.
      const response = await app.inject({
        method: p.method as "POST" | "PATCH" | "DELETE",
        url: p.path,
        headers: {
          cookie: request.headers.cookie ?? "",
          "x-csrf-token": String(request.headers["x-csrf-token"] ?? ""),
          "content-type": "application/json",
        },
        payload: JSON.stringify(p.body),
      });
      const result = response.headers["content-type"]?.toString().includes("json") ? (response.json() as unknown) : null;
      const ok = response.statusCode < 300;
      db()
        .prepare("UPDATE proposals SET status = ?, decided_at = ?, decided_by = ?, result = ? WHERE id = ?")
        .run(ok ? "accepted" : "failed", new Date().toISOString(), request.user!.username, JSON.stringify(result), p.id);
      audit(db(), {
        action: ok ? "proposal_accepted" : "proposal_failed",
        userId: request.user!.id,
        username: request.user!.username,
        ip: request.ip,
        detail: { id: p.id, operation: p.operation, summary: p.summary },
      });
      if (!ok) return reply.code(422).send({ error: (result as { error?: string } | null)?.error ?? "proposal_failed" });
      return { ok: true, result };
    });

    app.post<{ Params: { id: string } }>("/:id/reject", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const changed = db()
        .prepare("UPDATE proposals SET status = 'rejected', decided_at = ?, decided_by = ? WHERE id = ? AND status IN ('pending', 'failed')")
        .run(new Date().toISOString(), request.user!.username, request.params.id);
      if (changed.changes === 0) return reply.code(404).send({ error: "not_found" });
      return { ok: true };
    });
  };
