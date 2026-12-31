// Backups on a temporary server: made-up people and media only.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";
import { decryptFile, encryptStream, entryHeaders, tarStream } from "../src/backup/archive.ts";
import { nextDailyRun, selectToKeep } from "../src/backup/service.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => {
  t = await testServer();
});
afterEach(async () => {
  await t.close();
});

const now = () => new Date().toISOString();

function addPerson(id: string) {
  t.store.db
    .prepare("INSERT INTO persons (id, sex, created_at, updated_at, version) VALUES (?, 'U', ?, ?, '1')")
    .run(id, now(), now());
}

function addMedia(relative: string, content: string) {
  const file = path.join(t.config.mediaDir, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  const sha = createHash("sha256").update(content).digest("hex");
  t.store.db
    .prepare(
      `INSERT INTO media (id, path, original_name, mime_type, sha256, size_bytes, created_at, updated_at, version)
       VALUES (?, ?, ?, 'image/jpeg', ?, ?, ?, ?, '1')`,
    )
    .run(relative, relative, relative, sha, content.length, now(), now());
}

const countPersons = () => Number(t.store.db.prepare("SELECT COUNT(*) AS n FROM persons").get()?.n);

describe("backups", () => {
  it("copies the database and the media, verifies, and stores each media file once", async () => {
    addPerson("p1");
    addMedia("naissances/AD30/acte-1.jpg", "image fictive 1");
    addMedia("deces/AD30/acte-2.jpg", "image fictive 2");
    const first = await t.backups.backup("manual", "test");
    expect(first.counts.persons).toBe(1);
    expect(first.media).toHaveLength(2);
    expect(first.warnings).toEqual([]);
    expect(await t.backups.verify(first.id)).toEqual({ ok: true, problems: [] });

    await t.backups.backup("manual", "test 2");
    const blobs = readdirSync(path.join(t.config.backupDir, "media"), { recursive: true }).filter((f) => String(f).length > 10);
    expect(blobs).toHaveLength(2); // not duplicated by the second backup
  });

  it("deletes old backups even when the NAS has put its own files in the backup folder", async () => {
    addPerson("p1");
    addMedia("actes/acte-1.jpg", "image fictive 1");
    const first = await t.backups.backup("manual", "test");
    const store = path.join(t.config.backupDir, "media");
    // Dossiers d'indexation d'un Synology, fichier d'un explorateur : pas à Stemma84.
    const prefix = readdirSync(store).find((f) => /^[0-9a-f]{2}$/.test(f))!;
    mkdirSync(path.join(store, "@eaDir", "x"), { recursive: true });
    writeFileSync(path.join(store, "@eaDir", "x", "SYNO@.fileindexdb"), "nas");
    mkdirSync(path.join(store, prefix, "@eaDir"), { recursive: true });
    writeFileSync(path.join(store, "Thumbs.db"), "nas");
    mkdirSync(path.join(t.config.backupDir, "snapshots", "@eaDir"), { recursive: true });

    expect(await t.backups.delete(first.id)).toBe(true);
    expect(readdirSync(path.join(store, prefix)).filter((f) => f !== "@eaDir")).toEqual([]); // copie inutile partie
    expect(existsSync(path.join(store, "@eaDir", "x", "SYNO@.fileindexdb"))).toBe(true); // fichiers du NAS intacts
    expect(existsSync(path.join(store, prefix, "@eaDir"))).toBe(true);
    expect(existsSync(path.join(store, "Thumbs.db"))).toBe(true);
    // Les sauvegardes suivantes se font normalement.
    const next = await t.backups.backup("daily", "test");
    expect(await t.backups.verify(next.id)).toEqual({ ok: true, problems: [] });
  });

    it("notices a damaged backup", async () => {
    addMedia("autres/photo.jpg", "image fictive");
    const b = await t.backups.backup("manual", "test");
    writeFileSync(t.backups.blobPath(b.media[0]!.sha256), "abîmé");
    const report = await t.backups.verify(b.id);
    expect(report.ok).toBe(false);
    expect(report.problems[0]).toContain("autres/photo.jpg");
  });

  it("restores, after backing up the current state, without deleting extra media", async () => {
    addPerson("p1");
    addMedia("naissances/AD30/acte-1.jpg", "version d'origine");
    const saved = await t.backups.backup("manual", "avant les erreurs");

    addPerson("p2");
    writeFileSync(path.join(t.config.mediaDir, "naissances/AD30/acte-1.jpg"), "écrasé par erreur");
    writeFileSync(path.join(t.config.mediaDir, "ajout-recent.jpg"), "ajouté après");
    expect(countPersons()).toBe(2);

    const result = await t.backups.restore(saved.id);
    expect(countPersons()).toBe(1);
    expect(readFileSync(path.join(t.config.mediaDir, "naissances/AD30/acte-1.jpg"), "utf8")).toBe("version d'origine");
    expect(existsSync(path.join(t.config.mediaDir, "ajout-recent.jpg"))).toBe(false);
    const retired = readdirSync(t.dir).find((name) => name.startsWith("media-retires-"));
    expect(retired && existsSync(path.join(t.dir, retired, "ajout-recent.jpg"))).toBe(true);

    // The restore can itself be undone.
    expect(result.safetyBackup.counts.persons).toBe(2);
    await t.backups.restore(result.safetyBackup.id);
    expect(countPersons()).toBe(2);
  });

  it("refait une copie d'image abîmée à la sauvegarde suivante, et le dit", async () => {
    addMedia("autres/photo.jpg", "image fictive");
    const first = await t.backups.backup("manual", "test");
    writeFileSync(t.backups.blobPath(first.media[0]!.sha256), "abîmé");
    const second = await t.backups.backup("manual", "test 2");
    expect(second.warnings[0]).toContain("autres/photo.jpg");
    expect((await t.backups.verify(first.id)).ok).toBe(true);
  });

  it("restaure l'arbre malgré une image abîmée, et la nomme", async () => {
    addPerson("p1");
    addMedia("autres/perdue.jpg", "image perdue");
    addMedia("autres/saine.jpg", "image saine");
    const saved = await t.backups.backup("manual", "test");
    writeFileSync(t.backups.blobPath(saved.media.find((m) => m.path === "autres/perdue.jpg")!.sha256), "abîmé");
    rmSync(path.join(t.config.mediaDir, "autres/perdue.jpg"));
    rmSync(path.join(t.config.mediaDir, "autres/saine.jpg"));
    addPerson("p2");
    const { missingMedia } = await t.backups.restore(saved.id);
    expect(missingMedia).toEqual(["autres/perdue.jpg"]);
    expect(countPersons()).toBe(1);
    expect(readFileSync(path.join(t.config.mediaDir, "autres/saine.jpg"), "utf8")).toBe("image saine");
  });

  it("refuse toujours une base abîmée, sans rien changer", async () => {
    addPerson("p1");
    const saved = await t.backups.backup("manual", "test");
    writeFileSync(path.join(t.backups.snapshotDir(saved.id), "stemma84.db"), "abîmé");
    addPerson("p2");
    await expect(t.backups.restore(saved.id)).rejects.toThrow(/invalide/);
    expect(countPersons()).toBe(2);
  });

  it("ne fait pas revenir les comptes et liens supprimés depuis la sauvegarde", async () => {
    const owner = browser(t.app);
    await owner.request("POST", "/api/auth/setup", OWNER);
    const account = await owner.request("POST", "/api/accounts", { username: "cousine", displayName: "Une cousine", role: "reader" });
    expect(account.status).toBe(200);
    const saved = await t.backups.backup("manual", "test");
    expect((await owner.request("DELETE", `/api/accounts/${account.json.id}`)).status).toBe(200);
    const users = () => t.store.realDb.prepare("SELECT username FROM users WHERE disabled_at IS NULL ORDER BY username").all().map((u) => u.username);
    const before = users();
    await t.backups.restore(saved.id);
    expect(users()).toEqual(before);
    // Le propriétaire reste connecté.
    expect((await owner.request("GET", "/api/persons")).status).toBe(200);
    expect(t.store.realDb.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it("sauvegarde avant une fusion ou une suppression en masse, une fois par heure au plus", async () => {
    const owner = browser(t.app);
    await owner.request("POST", "/api/auth/setup", OWNER);
    const person = async (given: string) => (await owner.request("POST", "/api/persons", { given, surname: "Fictif", sex: "M" })).json.id as string;
    const [a, b, c] = [await person("Jean"), await person("Jean"), await person("Jean")];
    const merge = (x: string, y: string) => owner.request("POST", `/api/persons/${x}/merge/${y}`, { choices: {}, confirm: true });
    expect((await merge(a, b)).status).toBe(200);
    expect(t.backups.list().map((s) => [s.kind, s.reason, s.counts.persons])).toEqual([["before-operation", "avant une fusion", 3]]);
    expect((await merge(a, c)).status).toBe(200);
    expect(t.backups.list()).toHaveLength(1);
  });

  it("records failures for the alert banner", async () => {
    expect(t.backups.status().alert).toBeNull();
    t.store.db.exec("DROP TABLE media"); // makes the backup fail
    await expect(t.backups.backup("manual", "test")).rejects.toThrow();
    expect(t.backups.status().alert).toBe("failed");
  });

  it("warns when no backup succeeded for 48 hours", () => {
    const later = new Date(Date.now() + 49 * 3600_000);
    expect(t.backups.status(later).alert).toBe("stale");
  });
});

describe("verrou et ménage", () => {
  const kinds = (kind: string) => t.backups.list().filter((b) => b.kind === kind);

  it("garde les 3 dernières sauvegardes avant restauration, sans toucher à celles d'avant une opération", async () => {
    const saved = await t.backups.backup("manual", "test");
    for (let i = 0; i < 4; i++) await t.backups.backup("before-operation", `opération ${i}`);
    for (let i = 0; i < 5; i++) await t.backups.restore(saved.id);
    expect(kinds("before-restore")).toHaveLength(3);
    expect(kinds("before-operation")).toHaveLength(4);
    expect(kinds("manual")).toHaveLength(1);
  });

  it("restaure la plus ancienne des 3 sans que le ménage l'efface en route", async () => {
    addPerson("p1");
    addMedia("autres/photo.jpg", "image fictive");
    const oldest = await t.backups.backup("before-restore", "test");
    // Dates distinctes : plusieurs sauvegardes peuvent tomber dans la même milliseconde.
    const file = path.join(t.backups.snapshotDir(oldest.id), "manifest.json");
    writeFileSync(file, JSON.stringify({ ...oldest, createdAt: "2026-01-01T00:00:00.000Z" }));
    await t.backups.backup("before-restore", "test");
    await t.backups.backup("before-restore", "test");
    addPerson("p2");
    await t.backups.restore(oldest.id);
    expect(countPersons()).toBe(1);
  });

  it("n'efface jamais une sauvegarde verrouillée, ni ses images", async () => {
    const owner = browser(t.app);
    await owner.request("POST", "/api/auth/setup", OWNER);
    addMedia("autres/photo.jpg", "image fictive");
    const kept = await t.backups.backup("before-restore", "à garder");
    const file = path.join(t.backups.snapshotDir(kept.id), "manifest.json");
    writeFileSync(file, JSON.stringify({ ...kept, createdAt: "2026-01-01T00:00:00.000Z" }));
    expect((await owner.request("PUT", `/api/backups/${kept.id}/lock`, { locked: true })).json).toMatchObject({ locked: true });
    t.store.db.exec("DELETE FROM media");
    for (let i = 0; i < 4; i++) await t.backups.backup("before-restore", "test");
    expect(kinds("before-restore")).toHaveLength(4); // la verrouillée ne prend pas une des 3 places
    expect(await t.backups.verify(kept.id)).toEqual({ ok: true, problems: [] });

    const refused = await owner.request("DELETE", `/api/backups/${kept.id}`);
    expect([refused.status, refused.json.error]).toEqual([409, "backup_locked"]);
    expect((await owner.request("PUT", `/api/backups/${kept.id}/lock`, {})).status).toBe(400);
    expect((await owner.request("PUT", `/api/backups/${kept.id}/lock`, { locked: false })).json).toMatchObject({ locked: false });
    expect((await owner.request("DELETE", `/api/backups/${kept.id}`)).status).toBe(200);
  });
});

describe("retention", () => {
  it("keeps the newest backup of each day, week and month", () => {
    const items = Array.from({ length: 120 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 11, 17, 3) - i * 86400000);
      return { id: `b${i}`, createdAt: d.toISOString() };
    });
    const keep = selectToKeep(items, { daily: 7, weekly: 4, monthly: 12 });
    // 7 days, plus older weekly ones, plus older monthly ones (Sept, Aug).
    expect(keep.has("b0")).toBe(true);
    expect(keep.has("b6")).toBe(true);
    expect(keep.size).toBeGreaterThanOrEqual(7 + 1);
    expect(keep.size).toBeLessThanOrEqual(7 + 4 + 12);
    expect(keep.has("b119")).toBe(false);
  });

  it("plans the next daily backup", () => {
    const at = new Date(2026, 11, 17, 2, 0);
    expect(nextDailyRun(at, "03:00").getHours()).toBe(3);
    expect(nextDailyRun(new Date(2026, 11, 17, 4, 0), "03:00").getDate()).toBe(18);
  });
});

describe("archive", () => {
  it("writes a TAR that standard tools can read, long accented names included", async () => {
    const longName = `naissances/AD30/${"AD30_5E1234_0071_naissance_LEFÈVRE_Jean-Pierre_".repeat(3)}.jpg`;
    addMedia(longName, "image fictive");
    const manifest = await t.backups.backup("manual", "test");
    const out = mkdtempSync(path.join(tmpdir(), "stemma84-tar-"));
    const tar = path.join(out, "archive.tar");
    await pipeline(
      tarStream({
        manifest,
        databaseFile: path.join(t.backups.snapshotDir(manifest.id), "stemma84.db"),
        blobPath: (sha) => t.backups.blobPath(sha),
      }),
      createWriteStream(tar),
    );
    // Windows: the system bsdtar (Git's GNU tar would read "C:" as a remote host).
    const tarTool = process.platform === "win32" ? path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
    execFileSync(tarTool, ["-xf", tar, "-C", out]);
    expect(readFileSync(path.join(out, "stemma84-sauvegarde", "media", longName), "utf8")).toBe("image fictive");
    expect(existsSync(path.join(out, "stemma84-sauvegarde", "stemma84.db"))).toBe(true);
    rmSync(out, { recursive: true, force: true });
  });

  it("uses a PAX header only when needed", () => {
    expect(entryHeaders("court.txt", 10)).toHaveLength(1);
    expect(entryHeaders("é.txt", 10)).toHaveLength(4);
  });

  it("encrypts with a password and refuses a wrong one", async () => {
    const out = mkdtempSync(path.join(tmpdir(), "stemma84-enc-"));
    const encrypted = path.join(out, "a.tar.chiffre");
    const { Readable } = await import("node:stream");
    await pipeline(Readable.from([Buffer.from("contenu secret ".repeat(1000))]), await encryptStream("un mot de passe long"), createWriteStream(encrypted));
    expect(readFileSync(encrypted).includes(Buffer.from("contenu secret"))).toBe(false);
    await expect(decryptFile(encrypted, path.join(out, "x.tar"), "mauvais mot de passe")).rejects.toThrow(/incorrect/);
    expect(existsSync(path.join(out, "x.tar"))).toBe(false);
    await decryptFile(encrypted, path.join(out, "ok.tar"), "un mot de passe long");
    expect(readFileSync(path.join(out, "ok.tar"), "utf8")).toBe("contenu secret ".repeat(1000));
    rmSync(out, { recursive: true, force: true });
  });
});

describe("backup routes", () => {
  it("are for the owner, and the download link works once", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    addMedia("autres/photo.jpg", "image fictive");
    const made = await b.request("POST", "/api/backups", { reason: "essai" });
    expect(made.json).toMatchObject({ kind: "manual", reason: "essai" });
    expect((await b.request("POST", "/api/backups", {})).json).toMatchObject({ reason: "" });
    const list = await b.request("GET", "/api/backups");
    expect((list.json as { backups: unknown[] }).backups).toHaveLength(2);

    const prepared = await b.request("POST", "/api/backups/archive", { password: "" });
    const { downloadUrl, fileName } = prepared.json as { downloadUrl: string; fileName: string };
    expect(fileName).toMatch(/^stemma84-sauvegarde-\d{4}-\d{2}-\d{2}\.tar$/);
    const download = await b.request("GET", downloadUrl);
    expect(download.status).toBe(200);
    expect(download.response.headers["content-disposition"]).toContain(fileName);
    expect(download.response.rawPayload.length % 512).toBe(0);
    expect((await b.request("GET", downloadUrl)).status).toBe(404);
    expect((await browser(t.app).request("GET", "/api/backups")).status).toBe(401);
  });
});
