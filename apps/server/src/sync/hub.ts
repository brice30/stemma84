/**
 * Synchronisation, côté serveur : le serveur est la référence, le portable
 * (application Windows) en garde une copie complète. Fonctionnement et règles :
 * docs/synchronisation.md.
 *
 * Pour le portable (clé « stemma84sync_… », voir auth/guard.ts) :
 *   GET  /api/sync/snapshot            copie de tout l'arbre et des préférences
 *   GET  /api/sync/changes?since=N&epoch=E
 *                                      lignes modifiées depuis le numéro N du journal ; avec &full=1, toutes
 *   POST /api/sync/push {epoch, since, changes}
 *                                      modifications du portable ; conflits rangés à part
 *   POST /api/sync/media/:id {data}    fichier d'une image ajoutée sur le portable
 *   Avec &account=1, les deux premières donnent aussi le compte qui a relié le portable
 *   (nom et empreinte du mot de passe) : hors ligne, on s'y connecte comme sur le serveur.
 *   (les fichiers se lisent par GET /api/media/:id/file)
 *
 * Pour le propriétaire, dans Réglages → Synchronisation :
 *   GET    /api/sync/devices           portables reliés
 *   POST   /api/sync/devices {name}    -> {id, key} : la clé n'est montrée qu'ici, une fois
 *   DELETE /api/sync/devices/:id       retire l'accès du portable
 * Pour le propriétaire et les éditeurs :
 *   GET  /api/sync/conflicts           conflits en attente
 *   POST /api/sync/conflicts/:id/restore   rétablit la valeur écartée
 *   POST /api/sync/conflicts/:id/keep      garde la valeur retenue (le conflit est classé)
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";
import { audit } from "../auth/audit.ts";
import { findUserById } from "../auth/accounts.ts";
import { randomToken, sha256 } from "../security/crypto.ts";
import { lastChangeSeq, refreshSourceTitles, sourcesTouchedSince } from "../sources/titles.ts";
import { beginRevision, endRevision, logChange, nextVersion, restoreRow, transaction, updateRow } from "../tree/write.ts";
import { SYNC_KEY_PREFIX, isSyncTable, lastSeq, mediaFile, followMediaPath, referencesTo, readTables, tableColumns, treeEpoch, upsertRow, type Row, type SyncDevice, type SyncTable } from "./common.ts";

/** Colonnes tenues par chaque appareil lui-même, jamais échangées une à une. */
const OWN_COLUMNS = new Set(["id", "created_at", "updated_at", "version"]);
const MAX_CHANGES = 100_000;
/** Taille maximale d'une image envoyée par le portable (comme pour l'ajout d'une image d'acte). */
const MAX_FILE_BYTES = 30 * 1024 * 1024;


/** Un changement envoyé par le portable : les colonnes modifiées, leur version, et la ligne entière. */
interface PushedChange {
  table: SyncTable;
  id: string;
  columns: Record<string, SQLInputValue>;
  versions: Record<string, string>;
  row: Row | null;
}

class Refused extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const isValue = (v: unknown): v is SQLInputValue => v === null || typeof v === "string" || (typeof v === "number" && Number.isFinite(v));

function readChanges(db: DatabaseSync, raw: unknown): PushedChange[] {
  if (!Array.isArray(raw) || raw.length > MAX_CHANGES) throw new Refused("invalid");
  return raw.map((c) => {
    const change = c as Record<string, unknown>;
    if (!isSyncTable(change.table) || typeof change.id !== "string" || change.id.length === 0 || change.id.length > 100) throw new Refused("invalid");
    const known = new Set(tableColumns(db, change.table));
    const columns: Record<string, SQLInputValue> = {};
    const versions: Record<string, string> = {};
    const sentColumns = (change.columns ?? {}) as Record<string, unknown>;
    const sentVersions = (change.versions ?? {}) as Record<string, unknown>;
    if (typeof sentColumns !== "object" || typeof sentVersions !== "object") throw new Refused("invalid");
    for (const [name, value] of Object.entries(sentColumns)) {
      if (OWN_COLUMNS.has(name)) continue;
      if (!known.has(name) || !isValue(value) || typeof sentVersions[name] !== "string") throw new Refused("invalid");
      columns[name] = value;
      versions[name] = sentVersions[name] as string;
    }
    let row: Row | null = null;
    if (change.row !== undefined && change.row !== null) {
      if (typeof change.row !== "object") throw new Refused("invalid");
      row = {};
      for (const [name, value] of Object.entries(change.row as Record<string, unknown>)) {
        if (!known.has(name)) continue;
        if (!isValue(value)) throw new Refused("invalid");
        row[name] = value;
      }
      if (row.id !== change.id || typeof row.version !== "string") throw new Refused("invalid");
    }
    return { table: change.table, id: change.id, columns, versions, row };
  });
}

/** Dernière version, par colonne, des modifications faites ici (pas par ce portable) après `since`. */
function serverVersionsSince(db: DatabaseSync, table: string, id: string, since: number, tag: string): Map<string, string> {
  const out = new Map<string, string>();
  const rows = db
    .prepare("SELECT version, payload FROM change_log WHERE table_name = ? AND row_id = ? AND seq > ? AND device_id <> ? ORDER BY seq")
    .all(table, id, since, tag) as { version: string; payload: string | null }[];
  for (const r of rows) {
    const payload = r.payload === null ? { deleted_at: true } : (JSON.parse(String(r.payload)) as Record<string, unknown>);
    for (const column of Object.keys(payload)) out.set(column, String(r.version));
  }
  return out;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Applique les modifications du portable ; renvoie le nombre de conflits et les fichiers à envoyer. */
export function applyPush(db: DatabaseSync, mediaDir: string, device: SyncDevice, since: number, changes: PushedChange[]) {
  let conflicts = 0;
  let applied = 0;
  const now = new Date().toISOString();
  const conflict = db.prepare(
    `INSERT INTO sync_conflicts (id, table_name, row_id, column_name, kept_value, kept_version, kept_device, lost_value, lost_version, lost_device, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  /**
   * Conflits d'une même ligne, regroupés par sens (gardé ici / écarté là) : une date
   * tient en deux colonnes (date_gedcom, date_sort), qui se rétablissent ensemble.
   */
  type Side = { value: unknown; version: string | null; device: string };
  let pending = new Map<string, { columns: string[]; kept: Record<string, unknown>; lost: Record<string, unknown>; keptSide: Side; lostSide: Side }>();
  const record = (_c: PushedChange, column: string, kept: Side, lost: Side) => {
    const key = `${kept.device}>${lost.device}`;
    let group = pending.get(key);
    if (!group) pending.set(key, (group = { columns: [], kept: {}, lost: {}, keptSide: kept, lostSide: lost }));
    group.columns.push(column);
    group.kept[column] = kept.value ?? null;
    group.lost[column] = lost.value ?? null;
    if ((kept.version ?? "") > (group.keptSide.version ?? "")) group.keptSide = kept;
    if ((lost.version ?? "") > (group.lostSide.version ?? "")) group.lostSide = lost;
  };
  const flush = (c: PushedChange) => {
    for (const g of pending.values()) {
      conflicts++;
      conflict.run(randomUUID(), c.table, c.id, g.columns.join(","), JSON.stringify(g.kept), g.keptSide.version, g.keptSide.device, JSON.stringify(g.lost), g.lostSide.version, g.lostSide.device, now);
    }
    pending = new Map();
  };
  const references = referencesTo(db);
  const DELETED_HERE = { version: null, device: "server" };
  /** Suppressions déjà signalées : une seule fois par fiche. */
  const reported = new Set<string>();
  const deletionConflict = (table: string, id: string, kept: Side, lost: Side) => {
    const key = `${table}/${id}`;
    if (reported.has(key)) return;
    reported.add(key);
    conflicts++;
    conflict.run(randomUUID(), table, id, "deleted_at", JSON.stringify({ deleted_at: kept.value ?? null }), kept.version, kept.device, JSON.stringify({ deleted_at: null }), lost.version, lost.device, now);
  };
  /** Ajouté ou modifié ici, depuis le dernier échange, sur une fiche que le portable supprime. */
  const attachedHere = (table: string, id: string): string | null => {
    for (const r of references.get(table) ?? []) {
      if (!isSyncTable(r.table)) continue;
      const row = db
        .prepare(
          `SELECT c.version FROM ${r.table} x JOIN change_log c ON c.table_name = '${r.table}' AND c.row_id = x.id AND c.seq > ? AND c.device_id <> ?
           WHERE x.${r.column} = ? AND x.deleted_at IS NULL LIMIT 1`,
        )
        .get(since, device.tag, id) as { version: string } | undefined;
      if (row && !changes.some((c) => c.table === r.table && c.columns.deleted_at && deletesRow(c, r.column, id))) return row.version;
    }
    return null;
  };
  // Les clés étrangères sont vérifiées à la fin : une photo peut arriver après la personne qui la montre.
  db.exec("PRAGMA defer_foreign_keys = ON");
  for (const c of changes) {
    const existing = db.prepare(`SELECT * FROM ${c.table} WHERE id = ?`).get(c.id) as Row | undefined;
    if (!existing) {
      if (!c.row) continue;
      upsertRow(db, c.table, c.row);
      const payload: Row = {};
      for (const [k, v] of Object.entries(c.row)) if (!OWN_COLUMNS.has(k)) payload[k] = v;
      logChange(db, c.table, c.id, String(c.row.version), payload, device.tag);
      applied++;
      // Ajouté sur le portable à une fiche supprimée ici : la suppression reste, mais se voit dans les conflits.
      if (!c.row.deleted_at)
        for (const [target, list] of references)
          for (const r of list) {
            const parent = r.table === c.table ? c.row[r.column] : null;
            if (!parent) continue;
            const p = db.prepare(`SELECT deleted_at FROM ${target} WHERE id = ?`).get(parent);
            if (p?.deleted_at) deletionConflict(target, String(parent), { value: p.deleted_at, ...DELETED_HERE }, { value: null, version: String(c.row.version), device: device.tag });
          }
      continue;
    }
    const serverVersions = serverVersionsSince(db, c.table, c.id, since, device.tag);
    const deletedHere = existing.deleted_at !== null && serverVersions.has("deleted_at") && !("deleted_at" in c.columns);
    const apply: Row = {};
    let version = "";
    for (const [column, value] of Object.entries(c.columns)) {
      const theirs = { value, version: c.versions[column]!, device: device.tag };
      const ours = { value: existing[column], version: serverVersions.get(column) ?? null, device: "server" };
      if (same(value, existing[column])) continue;
      if (deletedHere) {
        // Modifié sur le portable, supprimé sur le serveur : la suppression reste, la valeur est gardée de côté.
        record(c, column, { value: null, version: serverVersions.get("deleted_at")!, device: "server" }, theirs);
        continue;
      }
      if (ours.version === null) {
        apply[column] = value;
      } else if (theirs.version > ours.version) {
        apply[column] = value;
        record(c, column, theirs, ours);
      } else {
        record(c, column, ours, theirs);
        continue;
      }
      if (theirs.version > version) version = theirs.version;
    }
    // Supprimé sur le portable, travaillé ici entre-temps : la suppression reste, et se rétablit depuis les conflits.
    if (apply.deleted_at && existing.deleted_at === null) {
      const theirs = { value: null, version: c.versions.deleted_at!, device: device.tag };
      const changedHere = [...serverVersions].filter(([column]) => column !== "deleted_at" && !OWN_COLUMNS.has(column) && column in existing);
      for (const [column, v] of changedHere) if (!(column in c.columns)) record(c, column, theirs, { value: existing[column], version: v, device: "server" });
      const attached = changedHere.length ? null : attachedHere(c.table, c.id);
      if (attached) deletionConflict(c.table, c.id, { ...theirs, value: apply.deleted_at }, { value: null, version: attached, device: "server" });
    }
    flush(c);
    if (Object.keys(apply).length === 0) continue;
    if (c.table === "media" && "path" in apply) followMediaPath(mediaDir, existing.path as string | null, apply.path as string | null);
    const names = Object.keys(apply);
    const rowVersion = version > String(existing.version) ? version : nextVersion(db);
    db.prepare(`UPDATE ${c.table} SET ${names.map((n) => `${n} = ?`).join(", ")}, updated_at = ?, version = ? WHERE id = ?`).run(
      ...names.map((n) => apply[n]!),
      now,
      rowVersion,
      c.id,
    );
    // Avec les valeurs d'avant : l'historique du serveur sait annuler ce qui vient d'un portable.
    logChange(db, c.table, c.id, rowVersion, apply, device.tag, Object.fromEntries(names.map((n) => [n, existing[n] ?? null])));
    applied++;
  }
  // Images dont le fichier manque ici, même d'un échange précédent (coupure pendant l'envoi) : le portable envoie celles qu'il a.
  const needFiles: string[] = [];
  for (const m of db.prepare("SELECT id, path FROM media WHERE deleted_at IS NULL").all()) {
    const file = mediaFile(mediaDir, m.path);
    if (file && !existsSync(file)) needFiles.push(String(m.id));
  }
  return { applied, conflicts, needFiles };
}

/** Cette suppression du portable porte-t-elle sur une ligne rattachée à `id` ? Elle part alors avec elle. */
const deletesRow = (c: PushedChange, column: string, id: string): boolean => c.row?.[column] === id;

/**
 * Rétablit une fiche supprimée avec tout ce qui a été supprimé en même temps qu'elle (la personne
 * d'une note, ses noms, ses événements…) : seule, elle ne se verrait nulle part. Renvoie les fiches remises.
 */
function restoreTogether(db: DatabaseSync, table: string, id: string): { table: string; id: string }[] {
  const deletion = db
    .prepare("SELECT revision_id FROM change_log WHERE table_name = ? AND row_id = ? AND (payload IS NULL OR json_extract(payload, '$.deleted_at') IS NOT NULL) ORDER BY seq DESC LIMIT 1")
    .get(table, id) as { revision_id: string | null } | undefined;
  const together = new Set<string>([`${table}/${id}`]);
  if (deletion?.revision_id)
    for (const e of db.prepare("SELECT DISTINCT table_name AS t, row_id AS r FROM change_log WHERE revision_id = ? AND (payload IS NULL OR json_extract(payload, '$.deleted_at') IS NOT NULL)").all(deletion.revision_id))
      together.add(`${String(e.t)}/${String(e.r)}`);
  const references = referencesTo(db);
  const done: { table: string; id: string }[] = [];
  const queue = [{ table, id }];
  const seen = new Set<string>();
  while (queue.length) {
    const next = queue.pop()!;
    const key = `${next.table}/${next.id}`;
    if (seen.has(key) || !together.has(key) || !isSyncTable(next.table)) continue;
    seen.add(key);
    const row = db.prepare(`SELECT * FROM ${next.table} WHERE id = ?`).get(next.id) as Row | undefined;
    if (!row) continue;
    if (restoreRow(db, next.table, next.id)) done.push(next);
    for (const [target, list] of references)
      for (const r of list) {
        if (r.table === next.table && row[r.column]) queue.push({ table: target, id: String(row[r.column]) });
        if (target === next.table && isSyncTable(r.table))
          for (const x of db.prepare(`SELECT id FROM ${r.table} WHERE ${r.column} = ? AND deleted_at IS NOT NULL`).all(next.id)) queue.push({ table: r.table, id: String(x.id) });
      }
  }
  return done;
}

/** Le portable travaille-t-il sur le même arbre ? Sinon (restauration, import), il doit tout recopier. */
function checkEpoch(db: DatabaseSync, epoch: unknown, since: unknown): number {
  const n = Number(since);
  if (epoch !== treeEpoch(db) || !Number.isInteger(n) || n < 0 || n > lastSeq(db)) throw new Refused("epoch_changed", 409);
  return n;
}

/** Libellé lisible de l'élément d'un conflit (« DUPONT Jean », « Naissance de DUPONT Jean »…). */
function conflictLabel(db: DatabaseSync, table: string, id: string): string {
  const personName = (personId: unknown) => {
    const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position LIMIT 1").get(String(personId ?? ""));
    return n ? `${String(n.surname ?? "").toUpperCase()} ${String(n.given ?? "")}`.trim() : "";
  };
  try {
    if (table === "persons") return personName(id);
    if (table === "person_names") return personName(db.prepare("SELECT person_id FROM person_names WHERE id = ?").get(id)?.person_id);
    if (table === "events") {
      const e = db.prepare("SELECT type, person_id, family_id FROM events WHERE id = ?").get(id);
      if (!e) return "";
      const who = e.person_id ? personName(e.person_id) : "";
      return `${String(e.type)}${who ? ` · ${who}` : ""}`;
    }
    if (table === "sources") return String(db.prepare("SELECT title FROM sources WHERE id = ?").get(id)?.title ?? "");
    if (table === "places") return String(db.prepare("SELECT name FROM places WHERE id = ?").get(id)?.name ?? "");
    if (table === "notes") return String(db.prepare("SELECT title FROM notes WHERE id = ?").get(id)?.title ?? "");
  } catch {
    // Colonne absente dans une table : pas de libellé.
  }
  return "";
}

const parseJson = (v: unknown) => {
  try {
    return v === null || v === undefined ? null : JSON.parse(String(v));
  } catch {
    return null;
  }
};

/** Le compte qui a relié ce portable, s'il le demande : jamais ceux des autres, ni la double authentification. */
function accountOf(db: DatabaseSync, device: { userId: string }, asked: string | undefined) {
  const user = asked === "1" ? findUserById(db, device.userId) : null;
  return user ? { account: { username: user.username, displayName: user.displayName, passwordHash: user.passwordHash } } : {};
}

export const syncHubRoutes =
  (store: Store, mediaDir: string): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;
    /** Routes du portable : clé de synchronisation exigée, et droit de modifier. */
    const deviceOf = (request: FastifyRequest, reply: FastifyReply): SyncDevice | null => {
      if (!request.syncDevice) {
        void reply.code(403).send({ error: "sync_key_required" });
        return null;
      }
      if (!requireRole(request, reply, "owner", "editor")) return null;
      return request.syncDevice;
    };
    const refused = (reply: FastifyReply, error: unknown) => {
      if (error instanceof Refused) return reply.code(error.status).send({ error: error.code });
      throw error;
    };

    app.get<{ Querystring: { account?: string } }>("/snapshot", async (request, reply) => {
      const device = deviceOf(request, reply);
      if (!device) return;
      // Lecture dans une transaction : la copie est cohérente même si quelqu'un modifie pendant ce temps.
      const d = db();
      d.exec("BEGIN");
      try {
        const preferences = d.prepare("SELECT value FROM preferences WHERE id = 1").get();
        return {
          epoch: treeEpoch(d),
          seq: lastSeq(d),
          device: { id: device.id, name: device.name, tag: device.tag },
          preferences: preferences ? String(preferences.value) : null,
          tables: readTables(d),
          ...accountOf(d, device, request.query.account),
        };
      } finally {
        d.exec("COMMIT");
      }
    });

    app.get<{ Querystring: { since?: string; epoch?: string; account?: string; full?: string } }>("/changes", async (request, reply) => {
      const device = deviceOf(request, reply);
      if (!device) return;
      const d = db();
      try {
        d.exec("BEGIN");
        try {
          const since = checkEpoch(d, request.query.epoch, request.query.since);
          const seq = lastSeq(d);
          const full = request.query.full === "1";
          const touched = full ? [] : d
            .prepare("SELECT DISTINCT table_name, row_id FROM change_log WHERE seq > ? AND seq <= ?")
            .all(since, seq) as { table_name: string; row_id: string }[];
          const rows: Partial<Record<SyncTable, Row[]>> = full ? readTables(d) : {};
          for (const t of touched) {
            if (!isSyncTable(t.table_name)) continue;
            const row = d.prepare(`SELECT * FROM ${t.table_name} WHERE id = ?`).get(t.row_id) as Row | undefined;
            if (row) (rows[t.table_name] ??= []).push(row);
          }
          const preferences = d.prepare("SELECT value FROM preferences WHERE id = 1").get();
          return { full, epoch: treeEpoch(d), seq, rows, preferences: preferences ? String(preferences.value) : null, ...accountOf(d, device, request.query.account) };
        } finally {
          d.exec("COMMIT");
        }
      } catch (error) {
        return refused(reply, error);
      }
    });

    app.post("/push", { bodyLimit: 200 * 1024 * 1024 }, async (request, reply) => {
      const device = deviceOf(request, reply);
      if (!device) return;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const d = db();
      try {
        let touchedSources = new Set<string>();
        const result = transaction(d, () => {
          const since = checkEpoch(d, body.epoch, body.since);
          const changes = readChanges(d, body.changes);
          const before = lastChangeSeq(d);
          // L'historique montre ce que le portable a envoyé, comme une révision de plus.
          beginRevision({ kind: "sync", userId: device.userId, username: device.name });
          let outcome: ReturnType<typeof applyPush>;
          try {
            outcome = applyPush(d, mediaDir, device, since, changes);
            // Les titres standard des sources suivent, comme après une saisie (voir sources/titles.ts).
            touchedSources = sourcesTouchedSince(d, before);
            refreshSourceTitles(d, touchedSources);
          } finally {
            endRevision();
          }
          d.prepare("UPDATE sync_devices SET last_sync_at = ? WHERE id = ?").run(new Date().toISOString(), device.id);
          return outcome;
        });
        if (touchedSources.size) store.onSourcesChanged?.(touchedSources);
        return { ...result, seq: lastSeq(d) };
      } catch (error) {
        return refused(reply, error);
      }
    });

    app.post<{ Params: { id: string } }>("/media/:id", { bodyLimit: Math.ceil(MAX_FILE_BYTES * 1.4) + 4096 }, async (request, reply) => {
      const device = deviceOf(request, reply);
      if (!device) return;
      const media = db().prepare("SELECT path, sha256 FROM media WHERE id = ? AND deleted_at IS NULL").get(request.params.id);
      if (!media) return reply.code(404).send({ error: "not_found" });
      const data = (request.body as { data?: unknown } | null)?.data;
      if (typeof data !== "string") return reply.code(400).send({ error: "invalid" });
      const bytes = Buffer.from(data, "base64");
      if (bytes.length > MAX_FILE_BYTES) return reply.code(413).send({ error: "too_large" });
      if (createHash("sha256").update(bytes).digest("hex") !== String(media.sha256)) return reply.code(422).send({ error: "sha256_mismatch" });
      const file = mediaFile(mediaDir, media.path);
      if (!file) return reply.code(400).send({ error: "invalid" });
      if (!existsSync(file)) {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, bytes);
      }
      return { ok: true };
    });

    app.get("/devices", async (request, reply) => {
      if (!requireRole(request, reply, "owner") || request.syncDevice) return reply.code(403).send({ error: "forbidden" });
      return db()
        .prepare("SELECT id, name, created_at, last_sync_at, revoked_at FROM sync_devices ORDER BY revoked_at IS NOT NULL, created_at DESC")
        .all()
        .map((r) => ({ id: String(r.id), name: String(r.name), createdAt: String(r.created_at), lastSyncAt: r.last_sync_at ? String(r.last_sync_at) : null, revokedAt: r.revoked_at ? String(r.revoked_at) : null }));
    });
    app.post("/devices", async (request, reply) => {
      if (!requireRole(request, reply, "owner") || request.syncDevice) return reply.code(403).send({ error: "forbidden" });
      const name = String((request.body as { name?: unknown } | null)?.name ?? "").trim();
      if (!name || name.length > 60) return reply.code(400).send({ error: "invalid" });
      const id = randomUUID();
      const key = `${SYNC_KEY_PREFIX}${randomToken()}`;
      db()
        .prepare("INSERT INTO sync_devices (id, name, token_hash, user_id, created_at) VALUES (?, ?, ?, ?, ?)")
        .run(id, name, sha256(key), request.user!.id, new Date().toISOString());
      audit(db(), { action: "sync_device_created", userId: request.user!.id, username: request.user!.username, ip: request.ip, detail: { id, name } });
      return { id, key };
    });
    app.delete<{ Params: { id: string } }>("/devices/:id", async (request, reply) => {
      if (!requireRole(request, reply, "owner") || request.syncDevice) return reply.code(403).send({ error: "forbidden" });
      const result = db().prepare("UPDATE sync_devices SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").run(new Date().toISOString(), request.params.id);
      if (result.changes === 0) return reply.code(404).send({ error: "not_found" });
      audit(db(), { action: "sync_device_revoked", userId: request.user!.id, username: request.user!.username, ip: request.ip, detail: { id: request.params.id } });
      return { ok: true };
    });

    app.get("/conflicts", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor") || request.syncDevice) return reply.code(403).send({ error: "forbidden" });
      const d = db();
      return d
        .prepare("SELECT * FROM sync_conflicts WHERE resolved_at IS NULL ORDER BY created_at DESC LIMIT 500")
        .all()
        .map((r) => ({
          id: String(r.id),
          table: String(r.table_name),
          rowId: String(r.row_id),
          columns: String(r.column_name).split(","),
          label: conflictLabel(d, String(r.table_name), String(r.row_id)),
          kept: { value: parseJson(r.kept_value), device: String(r.kept_device), version: r.kept_version ? String(r.kept_version) : null },
          lost: { value: parseJson(r.lost_value), device: String(r.lost_device), version: r.lost_version ? String(r.lost_version) : null },
          createdAt: String(r.created_at),
        }));
    });
    const resolve = (resolution: "kept" | "restored") => async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      if (!requireRole(request, reply, "owner", "editor") || request.syncDevice) return reply.code(403).send({ error: "forbidden" });
      const d = db();
      const c = d.prepare("SELECT * FROM sync_conflicts WHERE id = ? AND resolved_at IS NULL").get(request.params.id);
      if (!c) return reply.code(404).send({ error: "not_found" });
      const table = String(c.table_name);
      if (!isSyncTable(table)) return reply.code(400).send({ error: "invalid" });
      transaction(d, () => {
        if (resolution === "restored") {
          const id = String(c.row_id);
          const known = new Set(tableColumns(d, table));
          const lost = (parseJson(c.lost_value) ?? {}) as Record<string, SQLInputValue>;
          const changes: Record<string, SQLInputValue> = {};
          for (const [column, value] of Object.entries(lost)) if (known.has(column) && !["id", "created_at", "updated_at", "version"].includes(column)) changes[column] = value;
          // Valeur écartée parce que l'élément avait été supprimé ailleurs : il est rétabli avec elle.
          if (!changes.deleted_at) {
            delete changes.deleted_at;
            const back = restoreTogether(d, table, id);
            // Les autres conflits de la même suppression n'ont plus d'objet.
            for (const r of back)
              d.prepare("UPDATE sync_conflicts SET resolved_at = ?, resolution = 'restored' WHERE table_name = ? AND row_id = ? AND resolved_at IS NULL AND id <> ? AND kept_device = ? AND lost_device = ?").run(
                new Date().toISOString(), r.table, r.id, request.params.id, String(c.kept_device), String(c.lost_device),
              );
          }
          if (Object.keys(changes).length) updateRow(d, table, id, changes);
        }
        d.prepare("UPDATE sync_conflicts SET resolved_at = ?, resolution = ? WHERE id = ?").run(new Date().toISOString(), resolution, request.params.id);
      });
      return { ok: true };
    };
    app.post("/conflicts/:id/restore", resolve("restored"));
    app.post("/conflicts/:id/keep", resolve("kept"));
  };
