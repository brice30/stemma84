/**
 * Backup routes, under /api/backups. Owner only.
 *
 *   GET    /                 state (alert, last success, next run) and the list of backups
 *   POST   /                 backs up now
 *   PUT    /settings         { mode?: full|light, reminder?: monthly|quarterly|never }
 *   POST   /reminder/later   { skip? } : repousse le rappel d'une semaine, ou jusqu'à l'échéance suivante (skip)
 *   POST   /:id/verify       reads a backup back entirely, changes nothing
 *   POST   /:id/restore      restores it (the current state is backed up first)
 *   PUT    /:id/lock         { locked } : verrouille ou déverrouille (verrouillée, elle n'est jamais effacée)
 *   DELETE /:id              deletes a backup (409 si elle est verrouillée)
 *   POST   /archive          prepares a downloadable archive, optionally with a password
 *   GET    /archive/:token   downloads it (link valid 10 minutes, once)
 *   POST   /upload           envoi d'une archive téléchargée (corps brut, application/octet-stream)
 *                            -> { uploadId, encrypted, size }
 *   POST   /upload/:id/import  { password? } : déchiffre si besoin, vérifie et ajoute
 *                            l'archive à la liste des sauvegardes (type « imported »),
 *                            sans rien changer à l'arbre ; on la restaure ensuite.
 *   DELETE /upload/:id       abandonne un envoi
 *
 * L'envoi et l'import sont séparés pour que le mot de passe d'une archive
 * chiffrée voyage dans un corps JSON, jamais dans une adresse ou un en-tête.
 * Les envois non importés sont effacés au bout de deux heures.
 *
 * The download is in two steps so that the browser can save a large archive
 * straight to disk, while the password travels in a POST body, never in a URL.
 */
import path from "node:path";
import { createWriteStream, readdirSync, rmSync, statSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import type { FastifyPluginAsync } from "fastify";
import { ArchiveError, DOWNLOAD_REASON, type BackupManifest, type BackupService, BackupDeleteError, BackupLockedError } from "../backup/service.ts";
import { archiveFileName, decryptFile, encryptStream, isEncryptedArchive, tarStream } from "../backup/archive.ts";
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
    locked: m.locked === true,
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

    app.put("/settings", async (request, reply) => {
      const { mode, reminder } = (request.body ?? {}) as { mode?: unknown; reminder?: unknown };
      if (mode !== undefined && mode !== "full" && mode !== "light") return reply.code(400).send({ error: "invalid" });
      if (reminder !== undefined && reminder !== "monthly" && reminder !== "quarterly" && reminder !== "never") return reply.code(400).send({ error: "invalid" });
      if (reminder) backups.setReminder(reminder);
      if (mode) await backups.setMode(mode, by(request));
      return { status: backups.status() };
    });

    app.post("/reminder/later", async (request) => ({
      remindAfter: backups.remindLater((request.body as { skip?: unknown } | undefined)?.skip === true),
    }));

    // --- Archive envoyée depuis l'application -------------------------------
    // Le corps n'est pas lu en mémoire : il est écrit tel quel sur le disque.
    app.addContentTypeParser("application/octet-stream", (_request, payload, done) => done(null, payload));
    const UPLOAD_ID = /^[A-Za-z0-9_-]{20,100}$/;
    const uploadFile = (id: string) => path.join(backups.incomingDir(), `${id}.upload`);
    const forgetOldUploads = () => {
      const dir = backups.incomingDir();
      for (const name of readdirSync(dir)) {
        const file = path.join(dir, name);
        if (Date.now() - statSync(file).mtimeMs > 2 * 3600_000) rmSync(file, { force: true });
      }
    };

    app.post("/upload", async (request, reply) => {
      if (!(request.body && typeof (request.body as Readable).pipe === "function")) return reply.code(415).send({ error: "invalid" });
      forgetOldUploads();
      const uploadId = randomToken();
      const file = uploadFile(uploadId);
      try {
        await pipeline(request.body as Readable, createWriteStream(file));
      } catch {
        rmSync(file, { force: true });
        return reply.code(400).send({ error: "upload_failed" });
      }
      const { size } = statSync(file);
      if (size < 1024) {
        rmSync(file, { force: true });
        return reply.code(422).send({ error: "not_backup_archive" });
      }
      return { uploadId, encrypted: await isEncryptedArchive(file), size };
    });

    app.post<{ Params: { id: string } }>("/upload/:id/import", async (request, reply) => {
      if (!UPLOAD_ID.test(request.params.id)) return reply.code(404).send({ error: "not_found" });
      const file = uploadFile(request.params.id);
      let size: number;
      try {
        size = statSync(file).size;
      } catch {
        return reply.code(404).send({ error: "upload_expired" });
      }
      const raw = (request.body as { password?: unknown } | undefined)?.password;
      const password = typeof raw === "string" ? raw : "";
      let tar = file;
      if (await isEncryptedArchive(file)) {
        if (!password) return reply.code(400).send({ error: "archive_password_required" });
        tar = `${file}.tar`;
        try {
          await decryptFile(file, tar, password);
        } catch {
          return reply.code(400).send({ error: "archive_wrong_password" });
        }
      }
      try {
        const manifest = await backups.importArchive(tar, by(request));
        rmSync(file, { force: true });
        return { imported: summary(manifest), size };
      } catch (error) {
        if (error instanceof ArchiveError) {
          rmSync(file, { force: true });
          return reply.code(422).send({ error: error.code, message: error.message });
        }
        throw error;
      } finally {
        if (tar !== file) rmSync(tar, { force: true });
      }
    });

    app.delete<{ Params: { id: string } }>("/upload/:id", async (request, reply) => {
      if (!UPLOAD_ID.test(request.params.id)) return reply.code(404).send({ error: "not_found" });
      rmSync(uploadFile(request.params.id), { force: true });
      return { ok: true };
    });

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
        return { restored: summary(result.restored), safetyBackup: summary(result.safetyBackup), missingMedia: result.missingMedia };
      } catch (error) {
        return reply.code(422).send({ error: "restore_failed", message: (error as Error).message });
      }
    });

    app.put<{ Params: { id: string } }>("/:id/lock", async (request, reply) => {
      const locked = (request.body as { locked?: unknown } | undefined)?.locked;
      if (typeof locked !== "boolean") return reply.code(400).send({ error: "invalid" });
      if (!backups.get(request.params.id)) return reply.code(404).send({ error: "not_found" });
      const manifest = await backups.setLocked(request.params.id, locked);
      return manifest ? summary(manifest) : reply.code(404).send({ error: "not_found" });
    });

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) => {
      try {
        if (!(await backups.delete(request.params.id))) return reply.code(404).send({ error: "not_found" });
      } catch (error) {
        if (error instanceof BackupLockedError) return reply.code(409).send({ error: "backup_locked" });
        if (!(error instanceof BackupDeleteError)) throw error;
        // Le plus souvent, des droits du NAS sur le dossier des sauvegardes.
        return reply.code(500).send({ error: "backup_delete_failed", message: `${error.code} : ${error.message}` });
      }
      return { ok: true };
    });

    app.post("/archive", async (request, reply) => {
      const raw = (request.body as { password?: unknown } | undefined)?.password;
      const password = typeof raw === "string" && raw !== "" ? raw : null;
      if (password !== null && password.length < 12) return reply.code(400).send({ error: "password_too_short" });
      const manifest = await backups.backup("manual", DOWNLOAD_REASON, by(request));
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
        mediaFile: (entry) => backups.mediaFile(entry),
      });
      // « end » : tout a été lu, donc envoyé. Un téléchargement interrompu ne compte pas.
      stream.on("end", () => backups.downloaded());
      if (pending.password) stream = stream.pipe(await encryptStream(pending.password));
      return reply
        .header("Content-Type", pending.password ? "application/octet-stream" : "application/x-tar")
        .header("Content-Disposition", `attachment; filename="${fileName}"`)
        .send(stream);
    });
  };
