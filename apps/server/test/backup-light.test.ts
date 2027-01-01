// Sauvegarde légère : l'original sert de copie, et rien de ce qu'une sauvegarde désigne ne se perd. Données inventées.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";
import { readTarIndex } from "../src/backup/archive.ts";
import { listFiles } from "../src/backup/service.ts";
import { eraseFiles, removeMedia } from "../src/media/remove.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const DAY = 24 * 3600_000;

let t: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => {
  t = await testServer();
});
afterEach(async () => {
  await t.close();
});

const sha = (content: string) => createHash("sha256").update(content).digest("hex");
const file = (relative: string) => path.join(t.config.mediaDir, relative);
const copies = () => listFiles(path.join(t.config.backupDir, "media"));
function addMedia(relative: string, content: string) {
  mkdirSync(path.dirname(file(relative)), { recursive: true });
  writeFileSync(file(relative), content);
  const now = new Date().toISOString();
  t.store.db
    .prepare(
      `INSERT INTO media (id, path, original_name, mime_type, sha256, size_bytes, created_at, updated_at, version)
       VALUES (?, ?, ?, 'image/jpeg', ?, ?, ?, ?, '1')`,
    )
    .run(relative, relative, relative, sha(content), content.length, now, now);
}
const erase = (relative: string) => eraseFiles(t.store.db, t.config.mediaDir, removeMedia(t.store.db, [relative]));

describe("sauvegarde légère", () => {
  it("efface les copies, garde tout vérifiable, et les refait au retour en complète", async () => {
    addMedia("actes/un.jpg", "image un");
    addMedia("actes/deux.jpg", "image deux");
    const old = await t.backups.backup("manual", "avant");
    expect(copies()).toHaveLength(2);

    await t.backups.setMode("light");
    expect(copies()).toEqual([]);
    expect(await t.backups.verify(old.id)).toEqual({ ok: true, problems: [] });

    await t.backups.setMode("full");
    expect(copies()).toHaveLength(2);
  });

  it("ne supprime pas la copie d'une image abîmée ou absente", async () => {
    addMedia("actes/abimee.jpg", "bonne image");
    addMedia("actes/absente.jpg", "image disparue");
    const old = await t.backups.backup("manual", "avant");
    writeFileSync(file("actes/abimee.jpg"), "mauvaise !!");
    renameSync(file("actes/absente.jpg"), path.join(t.dir, "ailleurs.jpg"));
    await t.backups.setMode("light");
    expect(copies()).toHaveLength(2);
    expect(t.backups.list()[0]!.warnings).toHaveLength(2);
    expect(await t.backups.verify(old.id)).toEqual({ ok: true, problems: [] });
  });

  it("met de côté une image effacée, et la rend à la restauration", async () => {
    await t.backups.setMode("light");
    addMedia("actes/un.jpg", "image un");
    addMedia("actes/jamais-sauvee.jpg", "autre");
    erase("actes/jamais-sauvee.jpg");
    const saved = await t.backups.backup("manual", "avec");
    expect(copies()).toEqual([]); // aucune sauvegarde n'a besoin de l'autre

    erase("actes/un.jpg");
    expect(existsSync(file("actes/un.jpg"))).toBe(false);
    expect(copies()).toHaveLength(1);
    await t.backups.backup("daily", "nuit");
    expect(copies()).toHaveLength(1);

    const { missingMedia } = await t.backups.restore(saved.id);
    expect(missingMedia).toEqual([]);
    expect(readFileSync(file("actes/un.jpg"), "utf8")).toBe("image un");
  });

  it("restaure malgré des fichiers renommés et échangés, dans les deux sens", async () => {
    await t.backups.setMode("light");
    addMedia("actes/a.jpg", "contenu A");
    addMedia("actes/b.jpg", "contenu B");
    const before = await t.backups.backup("manual", "avant");
    renameSync(file("actes/a.jpg"), file("actes/c.jpg"));
    renameSync(file("actes/b.jpg"), file("actes/a.jpg"));
    t.store.db.prepare("UPDATE media SET path = 'actes/c.jpg' WHERE id = 'actes/a.jpg'").run();
    t.store.db.prepare("UPDATE media SET path = 'actes/a.jpg' WHERE id = 'actes/b.jpg'").run();
    addMedia("actes/nouvelle.jpg", "ajoutée depuis");
    expect(await t.backups.verify(before.id)).toEqual({ ok: true, problems: [] });

    const { missingMedia, safetyBackup } = await t.backups.restore(before.id);
    expect(missingMedia).toEqual([]);
    expect(readFileSync(file("actes/a.jpg"), "utf8")).toBe("contenu A");
    expect(readFileSync(file("actes/b.jpg"), "utf8")).toBe("contenu B");

    const back = await t.backups.restore(safetyBackup.id);
    expect(back.missingMedia).toEqual([]);
    expect(readFileSync(file("actes/c.jpg"), "utf8")).toBe("contenu A");
    expect(readFileSync(file("actes/nouvelle.jpg"), "utf8")).toBe("ajoutée depuis");
  });

  it("met toutes les images dans l'archive téléchargée, et note la date une fois envoyée", async () => {
    const owner = browser(t.app);
    await owner.request("POST", "/api/auth/setup", OWNER);
    addMedia("actes/un.jpg", "image un");
    expect((await owner.request("PUT", "/api/backups/settings", { mode: "light" })).json.status.mode).toBe("light");
    const { json } = await owner.request("POST", "/api/backups/archive", {});
    expect(t.backups.status().lastDownloadAt).toBeNull();
    const sent = await owner.request("GET", json.downloadUrl);
    const tar = path.join(t.dir, "archive.tar");
    writeFileSync(tar, sent.response.rawPayload);
    expect((await readTarIndex(tar)).some((e) => e.name.endsWith("media/actes/un.jpg"))).toBe(true);
    expect(t.backups.status().lastDownloadAt).not.toBeNull();
  });
});

describe("rappel de télécharger une sauvegarde complète", () => {
  const due = (days: number) => t.backups.status(new Date(Date.now() + days * DAY)).reminderDue;

  it("suit la fréquence choisie, se repousse d'une semaine, et se tait sur « jamais »", () => {
    expect([due(0), due(29), due(31)]).toEqual([false, false, true]);
    t.backups.setReminder("quarterly");
    expect([due(31), due(92)]).toEqual([false, true]);
    t.backups.setReminder("never");
    expect(due(400)).toBe(false);
    t.backups.setReminder("monthly");
    t.backups.remindLater(false, new Date(Date.now() + 31 * DAY));
    expect([due(32), due(39)]).toEqual([false, true]);
    // « Passer cette fois » : il revient à l'échéance suivante, le réglage ne change pas.
    t.backups.remindLater(true, new Date(Date.now() + 39 * DAY));
    expect([due(47), due(68), due(70)]).toEqual([false, false, true]);
    expect(t.backups.status().reminder).toBe("monthly");
    t.backups.downloaded(new Date(Date.now() + 39 * DAY));
    expect([due(40), due(70)]).toEqual([false, true]);
  });

  it("est réservé au propriétaire, et refuse une valeur inconnue", async () => {
    expect((await browser(t.app).request("PUT", "/api/backups/settings", { reminder: "never" })).status).toBe(401);
    const owner = browser(t.app);
    await owner.request("POST", "/api/auth/setup", OWNER);
    expect((await owner.request("PUT", "/api/backups/settings", { reminder: "parfois" })).status).toBe(400);
    expect((await owner.request("PUT", "/api/backups/settings", { reminder: "never" })).json.status.reminder).toBe("never");
  });
});
