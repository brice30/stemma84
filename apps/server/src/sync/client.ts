/**
 * Synchronisation, côté application Windows (serveur lancé avec STEMMA_DESKTOP=1).
 * Le portable garde une copie complète de l'arbre et des images du serveur de
 * référence ; on y travaille hors ligne, puis « Synchroniser » échange les
 * modifications dans les deux sens. Règles : docs/synchronisation.md.
 *
 *   GET  /api/desktop/sync             état : relié ou non, modifications en attente, échange en cours
 *   POST /api/desktop/sync/connect {url, key}
 *                                      relie le portable et recopie l'arbre du serveur (sauvegarde avant)
 *   POST /api/desktop/sync/sign-in {url, username, password, code}
 *                                      même chose, sans clé : se connecte au serveur avec le compte
 *                                      habituel, qui devient aussi celui de ce PC
 *   POST /api/desktop/sync/run         envoie les modifications du portable, puis reçoit celles du serveur
 *   POST /api/desktop/sync/recopy      recopie tout l'arbre du serveur (après une restauration sur le serveur)
 *   POST /api/desktop/sync/disconnect  oublie le serveur (l'arbre reste sur le portable)
 *
 * Les échanges durent (images) : ils tournent en arrière-plan, l'interface lit
 * leur avancement sur GET /api/desktop/sync.
 *
 * Application reliée à un serveur (config.desktopMode = "server") : le compte du
 * PC est celui du serveur, même identifiant et même mot de passe ; il suit à
 * chaque échange, et l'application lance les échanges elle-même (desktop/main.cjs).
 */
import { createHash } from "node:crypto";
import { hostname } from "node:os";
import { TREE_PATH } from "../trees/paths.ts";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { ServerConfig } from "../config.ts";
import type { Store } from "../db/store.ts";
import type { BackupService } from "../backup/service.ts";
import { requireRole } from "../auth/guard.ts";
import { countUsers, createUser, deleteAllSessions, findOwner } from "../auth/accounts.ts";
import { audit } from "../auth/audit.ts";
import { knownMigrations } from "../db/database.ts";
import { deviceOf, setDevice, transaction } from "../tree/write.ts";
import { SYNC_KEY_PREFIX, SYNC_TABLES, followMediaPath, getMeta, isSyncTable, lastSeq, mediaFile, setMeta, treeEpoch, upsertRow, type Row, type SyncTable } from "./common.ts";

/** Appel au serveur de référence ; remplacé dans les tests. */
export type RemoteFetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json(): Promise<unknown>; arrayBuffer(): Promise<ArrayBuffer>; headers?: { getSetCookie(): string[] } }>;
let remoteFetch: RemoteFetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(10 * 60_000) });
export const setRemoteFetch = (f: RemoteFetch) => {
  remoteFetch = f;
};

/** Erreur d'un échange, en code traduit par l'interface (sync.error.*). */
class SyncError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export interface SyncJob {
  kind: "copy" | "sync";
  running: boolean;
  /** Étape en cours : « download », « send », « receive », « files ». */
  step: string;
  done: number;
  total: number;
  error: string | null;
  startedAt: string;
  endedAt: string | null;
  result: { sent: number; received: number; conflicts: number; filesSent: number; filesReceived: number; missingFiles: number } | null;
}

/** Modifications du portable pas encore envoyées, regroupées par ligne. */
export function localChanges(db: DatabaseSync, after: number) {
  const entries = db
    .prepare("SELECT seq, table_name, row_id, version, payload FROM change_log WHERE seq > ? ORDER BY seq")
    .all(after) as { seq: number; table_name: string; row_id: string; version: string; payload: string | null }[];
  const byRow = new Map<string, { table: SyncTable; id: string; columns: Record<string, unknown>; versions: Record<string, string> }>();
  let maxSeq = after;
  for (const e of entries) {
    maxSeq = Math.max(maxSeq, Number(e.seq));
    if (!isSyncTable(e.table_name)) continue;
    const key = `${e.table_name}/${e.row_id}`;
    let change = byRow.get(key);
    if (!change) byRow.set(key, (change = { table: e.table_name, id: e.row_id, columns: {}, versions: {} }));
    const payload = e.payload === null ? null : (JSON.parse(e.payload) as Record<string, unknown>);
    for (const column of payload ? Object.keys(payload) : ["deleted_at"]) change.versions[column] = String(e.version);
  }
  // Les valeurs envoyées sont celles d'aujourd'hui (la dernière modification de chaque colonne).
  const changes = [...byRow.values()].map((c) => {
    const row = db.prepare(`SELECT * FROM ${c.table} WHERE id = ?`).get(c.id) as Row | undefined;
    for (const column of Object.keys(c.versions)) c.columns[column] = row ? (row[column] ?? null) : null;
    return { ...c, row: row ?? null };
  });
  return { changes: changes.filter((c) => c.row), maxSeq };
}

/** Adresse d'un serveur telle qu'on la tape ; celle d'un autre arbre garde son chemin (« https://…/arbres/cousins »). */
export function serverAddress(typed: unknown): string | null {
  const text = String(typed ?? "").trim();
  try {
    const parsed = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin + (TREE_PATH.exec(parsed.pathname)?.[0] ?? "");
  } catch {
    return null;
  }
}

interface ServerAccount {
  username: string;
  displayName: string;
  passwordHash: string;
}
/** Le propriétaire de ce PC prend le nom et le mot de passe du compte du serveur. */
function followAccount(db: DatabaseSync, account: ServerAccount | undefined, keepSessions = false): void {
  const owner = findOwner(db);
  if (!owner || !account || (owner.username === account.username && owner.displayName === account.displayName && owner.passwordHash === account.passwordHash)) return;
  // Un autre compte de ce PC porte déjà ce nom : on ne le lui prend pas.
  const taken = db.prepare("SELECT 1 FROM users WHERE username = ? COLLATE NOCASE AND id <> ?").get(account.username, owner.id);
  db.prepare("UPDATE users SET username = ?, display_name = ?, password_hash = ?, updated_at = ? WHERE id = ?").run(
    taken ? owner.username : account.username,
    account.displayName,
    account.passwordHash,
    new Date().toISOString(),
    owner.id,
  );
  if (owner.passwordHash !== account.passwordHash && !keepSessions) deleteAllSessions(db, owner.id);
}

/**
 * Version des tables avec laquelle l'arbre a été reçu en entier (« full_schema »). Une version plus
 * ancienne laisse de côté les colonnes qu'elle ne connaît pas : après une mise à jour, tout est redemandé une fois.
 */
const schemaVersion = () => knownMigrations().at(-1) ?? "";

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

export const syncClientRoutes =
  (store: Store, config: ServerConfig, backups: BackupService): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;
    // Le portable déjà relié signe ses modifications de son nom d'appareil.
    const tag = getMeta(db(), "device_tag");
    if (tag) setDevice(tag, db());
    let job: SyncJob | null = null;
    const linkedMode = config.desktopMode === "server";
    const withAccount = linkedMode ? "account=1" : "";

    const remote = async (pathAndQuery: string, init: { method?: string; body?: unknown } = {}) => {
      const url = getMeta(db(), "remote_url");
      const key = getMeta(db(), "remote_key");
      if (!url || !key) throw new SyncError("not_connected");
      return call(url, key, pathAndQuery, init);
    };
    const call = async (url: string, key: string, pathAndQuery: string, init: { method?: string; body?: unknown } = {}) => {
      let response;
      try {
        response = await remoteFetch(`${url}${pathAndQuery}`, {
          method: init.method ?? "GET",
          headers: { authorization: `Bearer ${key}`, ...(init.body === undefined ? {} : { "content-type": "application/json" }) },
          body: init.body === undefined ? undefined : JSON.stringify(init.body),
        });
      } catch {
        throw new SyncError("offline");
      }
      if (response.status === 401 || response.status === 403) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new SyncError(body.error === "forbidden" ? "forbidden" : "bad_key");
      }
      if (response.status === 404 && pathAndQuery.startsWith("/api/sync/")) throw new SyncError("server_too_old");
      if (response.status === 409) throw new SyncError("server_replaced");
      if (response.status >= 400) throw new SyncError("server_error");
      return response;
    };

    /** Télécharge les images dont le fichier manque sur le portable. */
    const fetchMissingFiles = async (j: SyncJob, url: string, key: string) => {
      const rows = db().prepare("SELECT id, path, sha256 FROM media WHERE deleted_at IS NULL").all();
      const missing = rows.filter((m) => {
        const file = mediaFile(config.mediaDir, m.path);
        return file && !existsSync(file);
      });
      j.step = "files";
      j.done = 0;
      j.total = missing.length;
      let received = 0;
      let failed = 0;
      for (const m of missing) {
        try {
          const response = await call(url, key, `/api/media/${String(m.id)}/file`);
          const data = Buffer.from(await response.arrayBuffer());
          if (sha256(data) !== String(m.sha256)) throw new Error("sha256");
          const file = mediaFile(config.mediaDir, m.path)!;
          mkdirSync(path.dirname(file), { recursive: true });
          writeFileSync(file, data);
          received++;
        } catch (error) {
          if (error instanceof SyncError && error.code === "offline") throw error;
          failed++;
        }
        j.done++;
      }
      return { received, failed };
    };

    /** Remplace l'arbre du portable par la copie du serveur (une sauvegarde est faite avant). */
    const copyFromServer = async (j: SyncJob, url: string, key: string, by: { userId: string; username: string }, justSignedIn = false) => {
      j.step = "download";
      const snapshot = (await (await call(url, key, `/api/sync/snapshot${withAccount && `?${withAccount}`}`)).json()) as {
        epoch: string;
        seq: number;
        device: { id: string; name: string; tag: string };
        preferences: string | null;
        tables: Record<string, Row[]>;
        account?: ServerAccount;
      };
      await backups.beforeOperation("Avant la copie de l'arbre du serveur", by);
      await backups.exclusive(() =>
        transaction(db(), () => {
          const d = db();
          d.exec("PRAGMA defer_foreign_keys = ON");
          for (const table of [...SYNC_TABLES].reverse()) d.exec(`DELETE FROM ${table}`);
          d.exec("DELETE FROM change_log; DELETE FROM revisions");
          for (const table of SYNC_TABLES) for (const row of snapshot.tables[table] ?? []) upsertRow(d, table, row);
          if (snapshot.preferences) savePreferences(d, snapshot.preferences);
          if (linkedMode) followAccount(d, snapshot.account, justSignedIn);
          setMeta(d, "remote_url", url);
          setMeta(d, "remote_key", key);
          setMeta(d, "remote_epoch", snapshot.epoch);
          setMeta(d, "pulled_seq", String(snapshot.seq));
          setMeta(d, "pushed_seq", String(lastSeq(d)));
          setMeta(d, "device_tag", snapshot.device.tag);
          setMeta(d, "device_name", snapshot.device.name);
          setMeta(d, "local_epoch", treeEpoch(d));
          setMeta(d, "needs_copy", null);
          setMeta(d, "full_schema", schemaVersion());
          setMeta(d, "last_sync_at", new Date().toISOString());
        }),
      );
      setDevice(snapshot.device.tag, db());
      const files = await fetchMissingFiles(j, url, key);
      const received = Object.values(snapshot.tables).reduce((n, rows) => n + rows.length, 0);
      return { sent: 0, received, conflicts: 0, filesSent: 0, filesReceived: files.received, missingFiles: files.failed };
    };

    /** Un échange : envoyer ce qui a changé ici, puis recevoir ce qui a changé sur le serveur. */
    const synchronise = async (j: SyncJob) => {
      const d = db();
      const url = getMeta(d, "remote_url");
      const key = getMeta(d, "remote_key");
      if (!url || !key) throw new SyncError("not_connected");
      if (getMeta(d, "needs_copy")) throw new SyncError("server_replaced");
      // Arbre du portable remplacé (restauration, import) depuis la copie : on ne sait plus ce qui a changé.
      if (getMeta(d, "local_epoch") !== treeEpoch(d)) throw new SyncError("local_replaced");
      const epoch = getMeta(d, "remote_epoch");
      const pulled = Number(getMeta(d, "pulled_seq") ?? 0);
      const pushedBefore = Number(getMeta(d, "pushed_seq") ?? 0);

      // 1. Envoyer.
      j.step = "send";
      const { changes, maxSeq } = localChanges(d, pushedBefore);
      let pushResult: { conflicts: number; needFiles: string[] } = { conflicts: 0, needFiles: [] };
      try {
        pushResult = (await (await call(url, key, "/api/sync/push", { method: "POST", body: { epoch, since: pulled, changes } })).json()) as typeof pushResult;
      } catch (error) {
        if (error instanceof SyncError && error.code === "server_replaced") setMeta(d, "needs_copy", "1");
        throw error;
      }
      setMeta(d, "pushed_seq", String(maxSeq));
      // Images que le serveur n'a pas, de cet échange ou d'un échange interrompu : leurs fichiers partent ensuite.
      let filesSent = 0;
      let filesRefused = 0;
      j.step = "files";
      j.done = 0;
      j.total = pushResult.needFiles.length;
      for (const id of pushResult.needFiles) {
        const m = d.prepare("SELECT path FROM media WHERE id = ?").get(id);
        const file = m ? mediaFile(config.mediaDir, m.path) : null;
        if (file && existsSync(file)) {
          try {
            await call(url, key, `/api/sync/media/${id}`, { method: "POST", body: { data: readFileSync(file).toString("base64") } });
            filesSent++;
          } catch (error) {
            // Une image refusée (fichier changé, trop grand) n'arrête pas l'échange ; une coupure, si.
            if (!(error instanceof SyncError) || error.code !== "server_error") throw error;
            filesRefused++;
          }
        }
        j.done++;
      }

      // 2. Recevoir.
      j.step = "receive";
      const full = getMeta(d, "full_schema") !== schemaVersion();
      let answer: { full?: boolean; epoch: string; seq: number; rows: Record<string, Row[]>; preferences: string | null; account?: ServerAccount };
      try {
        answer = (await (await call(url, key, `/api/sync/changes?since=${pulled}&epoch=${encodeURIComponent(epoch ?? "")}${full ? "&full=1" : ""}${withAccount && `&${withAccount}`}`)).json()) as typeof answer;
      } catch (error) {
        if (error instanceof SyncError && error.code === "server_replaced") setMeta(d, "needs_copy", "1");
        throw error;
      }
      let received = 0;
      let skipped = 0;
      transaction(d, () => {
        d.exec("PRAGMA defer_foreign_keys = ON");
        // Une ligne modifiée ici pendant l'échange garde la valeur du portable : elle partira la prochaine fois.
        const editedMeanwhile = d.prepare("SELECT 1 FROM change_log WHERE table_name = ? AND row_id = ? AND seq > ? LIMIT 1");
        for (const table of SYNC_TABLES) {
          for (const row of answer.rows[table] ?? []) {
            if (editedMeanwhile.get(table, String(row.id), maxSeq)) {
              skipped++;
              continue;
            }
            if (table === "media") {
              const old = d.prepare("SELECT path FROM media WHERE id = ?").get(String(row.id));
              followMediaPath(config.mediaDir, (old?.path as string | undefined) ?? null, (row.path as string | null) ?? null);
            }
            upsertRow(d, table, row);
            received++;
          }
        }
        if (answer.preferences) savePreferences(d, answer.preferences);
        if (linkedMode) followAccount(d, answer.account);
        // Une ligne laissée de côté : on repart du même point la prochaine fois, pour que le serveur
        // voie que le même champ a changé des deux côtés, et garde l'autre valeur dans les conflits.
        if (skipped === 0) {
          setMeta(d, "pulled_seq", String(answer.seq));
          if (answer.full) setMeta(d, "full_schema", schemaVersion());
        }
        setMeta(d, "last_sync_at", new Date().toISOString());
      });
      const files = await fetchMissingFiles(j, url, key);
      return { sent: changes.length, received, conflicts: pushResult.conflicts, filesSent, filesReceived: files.received, missingFiles: files.failed + filesRefused };
    };

    /** Lance un échange en arrière-plan ; un seul à la fois. */
    const start = (kind: SyncJob["kind"], work: (j: SyncJob) => Promise<SyncJob["result"]>) => {
      if (job?.running) return false;
      const j: SyncJob = { kind, running: true, step: "", done: 0, total: 0, error: null, startedAt: new Date().toISOString(), endedAt: null, result: null };
      job = j;
      void work(j).then(
        (result) => {
          j.result = result;
          j.running = false;
          j.endedAt = new Date().toISOString();
          setMeta(db(), "last_result", JSON.stringify({ kind, at: j.endedAt, ...result }));
        },
        (error: unknown) => {
          j.error = error instanceof SyncError ? error.code : "failed";
          if (!(error instanceof SyncError)) app.log.error(error, "Synchronisation impossible");
          j.running = false;
          j.endedAt = new Date().toISOString();
        },
      );
      return true;
    };

    app.addHook("preHandler", async (request, reply) => {
      // Premier lancement : aucun compte sur ce PC, celui du serveur va le devenir (voir auth/guard.ts).
      if (request.url.split("?")[0]!.endsWith("/sync/sign-in") && countUsers(db()) === 0) return;
      if (!requireRole(request, reply, "owner", "editor")) return reply;
    });

    app.get("/sync", async () => {
      const d = db();
      const pushed = Number(getMeta(d, "pushed_seq") ?? 0);
      const pending = Number(
        d.prepare(`SELECT COUNT(*) AS n FROM (SELECT DISTINCT table_name, row_id FROM change_log WHERE seq > ? AND table_name IN (${SYNC_TABLES.map(() => "?").join(", ")}))`).get(pushed, ...SYNC_TABLES)?.n ?? 0,
      );
      const lastResult = getMeta(d, "last_result");
      return {
        mode: config.desktopMode,
        connected: Boolean(getMeta(d, "remote_url")),
        server: getMeta(d, "remote_url"),
        deviceName: getMeta(d, "device_name"),
        device: deviceOf(d),
        lastSyncAt: getMeta(d, "last_sync_at"),
        pending,
        needsCopy: Boolean(getMeta(d, "needs_copy")) || (Boolean(getMeta(d, "remote_url")) && getMeta(d, "local_epoch") !== treeEpoch(d)),
        lastResult: lastResult ? JSON.parse(lastResult) : null,
        job,
      };
    });

    app.post("/sync/connect", async (request, reply) => {
      const body = (request.body ?? {}) as { url?: unknown; key?: unknown };
      const key = typeof body.key === "string" ? body.key.trim() : "";
      const url = serverAddress(body.url);
      if (!url) return reply.code(400).send({ error: "bad_url" });
      if (!key.startsWith(SYNC_KEY_PREFIX)) return reply.code(400).send({ error: "bad_key" });
      const by = { userId: request.user!.id, username: request.user!.username };
      if (!start("copy", (j) => copyFromServer(j, url, key, by, true))) return reply.code(409).send({ error: "busy" });
      return { ok: true };
    });

    /** Se connecte au serveur, y crée la clé de ce PC, puis referme la session : le mot de passe n'est gardé nulle part. */
    const keyFrom = async (url: string, body: Record<string, unknown>): Promise<string> => {
      const post = async (path: string, payload: unknown, headers: Record<string, string> = {}) => {
        try {
          return await remoteFetch(`${url}${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(payload) });
        } catch {
          throw new SyncError("offline");
        }
      };
      const read = async (response: { json(): Promise<unknown> }) => ((await response.json().catch(() => null)) ?? {}) as { error?: string; csrfToken?: string; obligation?: string | null; key?: string };
      const login = await post("/api/auth/login", { username: body.username, password: body.password, code: body.code });
      const session = await read(login);
      if (login.status === 401 || login.status === 429) throw new SyncError(session.error ?? "invalid_credentials");
      if (login.status !== 200 || !session.csrfToken) throw new SyncError("not_stemma84");
      const signedIn = { cookie: (login.headers?.getSetCookie() ?? []).map((c) => c.split(";")[0]).join("; "), "x-csrf-token": session.csrfToken };
      try {
        if (session.obligation) throw new SyncError("obligation");
        const created = await post("/api/sync/devices", { name: hostname().slice(0, 60) || "PC" }, signedIn);
        if (created.status === 404) throw new SyncError("server_too_old");
        if (created.status === 403) throw new SyncError("owner_only");
        const { key } = await read(created);
        if (!key) throw new SyncError("server_error");
        return key;
      } finally {
        await post("/api/auth/logout", {}, signedIn).catch(() => undefined);
      }
    };

    app.post("/sync/sign-in", async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const text = (name: string) => (typeof body[name] === "string" ? (body[name] as string) : "");
      const url = serverAddress(body.url);
      if (!url) return reply.code(400).send({ error: "bad_url" });
      if (job?.running) return reply.code(409).send({ error: "busy" });
      let key: string;
      try {
        key = await keyFrom(url, { username: text("username").trim(), password: text("password"), code: text("code").trim() });
      } catch (error) {
        if (!(error instanceof SyncError)) throw error;
        return reply.code(400).send({ error: error.code });
      }
      let user = request.user;
      if (!user) {
        if (countUsers(db()) > 0) return reply.code(409).send({ error: "already_set_up" });
        const username = text("username").trim();
        user = await createUser(db(), { username, displayName: username, password: text("password"), role: "owner" });
        audit(db(), { action: "account_created", userId: user.id, username, ip: request.ip, detail: { role: "owner" } });
      }
      const by = { userId: user.id, username: user.username };
      if (!start("copy", (j) => copyFromServer(j, url, key, by, true))) return reply.code(409).send({ error: "busy" });
      return { ok: true };
    });

    app.post("/sync/run", async (_request, reply) => {
      if (!getMeta(db(), "remote_url")) return reply.code(400).send({ error: "not_connected" });
      if (!start("sync", synchronise)) return reply.code(409).send({ error: "busy" });
      return { ok: true };
    });

    app.post("/sync/recopy", async (request, reply) => {
      const url = getMeta(db(), "remote_url");
      const key = getMeta(db(), "remote_key");
      if (!url || !key) return reply.code(400).send({ error: "not_connected" });
      const by = { userId: request.user!.id, username: request.user!.username };
      if (!start("copy", (j) => copyFromServer(j, url, key, by))) return reply.code(409).send({ error: "busy" });
      return { ok: true };
    });

    app.post("/sync/disconnect", async (_request, reply) => {
      if (job?.running) return reply.code(409).send({ error: "busy" });
      const d = db();
      for (const k of ["remote_url", "remote_key", "remote_epoch", "pulled_seq", "needs_copy", "last_result", "device_name", "full_schema"]) setMeta(d, k, null);
      return { ok: true };
    });
  };

function savePreferences(db: DatabaseSync, value: string): void {
  db.prepare(
    `INSERT INTO preferences (id, value, updated_at, updated_by) VALUES (1, ?, ?, 'synchronisation')
     ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
  ).run(value, new Date().toISOString());
}
