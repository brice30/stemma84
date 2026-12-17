/**
 * Backup routes, under /api/backups. Owner only.
 *
 *   GET    /                 state (alert, last success, next run) and the list of backups
 *   POST   /                 backs up now
 *   POST   /:id/verify       reads a backup back entirely, changes nothing
 *   POST   /:id/restore      restores it (the current state is backed up first)
 *   DELETE /:id              deletes a backup
 *   POST   /archive          prepares a downloadable archive, optionally with a password
 *   GET    /archive/:token   downloads it (link valid 10 minutes, once)
 *
 * The download is in two steps so that the browser can save a large archive
 * straight to disk, while the password travels in a POST body, never in a URL.
 */
import path from "node:path";
import type { FastifyPluginAsync } from "fastify";
import type { BackupManifest, BackupService } from "../backup/service.ts";
import { archiveFileName, encryptStream, tarStream } from "../backup/archive.ts";
import { requireRole } from "../auth/guard.ts";
import { randomToken } from "../security/crypto.ts";

interface PendingDownload {
  manifest: BackupManifest;
  password: string | null;
  userId: string;
  expiresAt: number;
}

/** Summary of a backup for the list (without the list of media files). */
function summary(m: BackupManifest) {
  return {
    id: m.id,
    createdAt: m.createdAt,
    kind: m.kind,
    reason: m.reason,
    counts: m.counts,
    mediaBytes: m.media.reduce((total, e) => total + e.size, 0),
    databaseBytes: m.database.size,
    warnings: m.warnings,
  };
}

export const backupRoutes =
  (backups: BackupService): FastifyPluginAsync =>
  async (app) => {
    const downloads = new Map<string, PendingDownload>();
    const by = (request: { user?: { id: string; username: string } }) =>
      request.user ? { userId: request.user.id, username: request.user.username } : undefined;

    app.addHook("preHandler", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
    });

    app.get("/", async () => ({ status: backups.status(), backups: backups.list().map(summary) }));

    app.post("/", async (request) => {
      const reason = String((request.body as { reason?: unknown } | undefined)?.reason ?? "").trim().slice(0, 200);
      return summary(await backups.backup("manual", reason, by(request)));
    });

    app.post<{ Params: { id: string } }>("/:id/verify", async (request, reply) => {
      if (!backups.get(request.params.id)) return reply.code(404).send({ error: "not_found" });
      return backups.verify(request.params.id);
    });

    app.post<{ Params: { id: string } }>("/:id/restore", async (request, reply) => {
      if (!backups.get(request.params.id)) return reply.code(404).send({ error: "not_found" });
      try {
        const result = await backups.restore(request.params.id, by(request));
        return { restored: summary(result.restored), safetyBackup: summary(result.safetyBackup) };
      } catch (error) {
        return reply.code(422).send({ error: "restore_failed", message: (error as Error).message });
      }
    });

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) => {
      if (!(await backups.delete(request.params.id))) return reply.code(404).send({ error: "not_found" });
      return { ok: true };
    });

    app.post("/archive", async (request, reply) => {
      const raw = (request.body as { password?: unknown } | undefined)?.password;
      const password = typeof raw === "string" && raw !== "" ? raw : null;
      if (password !== null && password.length < 12) return reply.code(400).send({ error: "password_too_short" });
      const manifest = await backups.backup("manual", "archive téléchargée", by(request));
      const now = Date.now();
      for (const [token, d] of downloads) if (d.expiresAt < now) downloads.delete(token);
      const token = randomToken();
      downloads.set(token, { manifest, password, userId: request.user!.id, expiresAt: now + 10 * 60_000 });
      return { downloadUrl: `/api/backups/archive/${token}`, fileName: archiveFileName(manifest, password !== null) };
    });

    app.get<{ Params: { token: string } }>("/archive/:token", async (request, reply) => {
      const pending = downloads.get(request.params.token);
      downloads.delete(request.params.token); // single use
      if (!pending || pending.expiresAt < Date.now() || pending.userId !== request.user!.id) {
        return reply.code(404).send({ error: "link_expired" });
      }
      const fileName = archiveFileName(pending.manifest, pending.password !== null);
      let stream: NodeJS.ReadableStream = tarStream({
        manifest: pending.manifest,
        databaseFile: path.join(backups.snapshotDir(pending.manifest.id), "stemma84.db"),
        blobPath: (sha) => backups.blobPath(sha),
      });
      if (pending.password) stream = stream.pipe(await encryptStream(pending.password));
      return reply
        .header("Content-Type", pending.password ? "application/octet-stream" : "application/x-tar")
        .header("Content-Disposition", `attachment; filename="${fileName}"`)
        .send(stream);
    });
  };
