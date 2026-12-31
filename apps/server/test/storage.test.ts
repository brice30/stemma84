// Espace disque : niveaux d'alerte, place occupée, accès réservé au propriétaire.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { diskLevel, readUsage } from "../src/routes/storage.ts";
import { browser, testServer } from "./helpers.ts";

const GB = 1024 ** 3;
let t: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => {
  t = await testServer();
});
afterEach(async () => {
  await t.close();
});

it("prévient selon le pourcentage et les Go restants, ensemble", () => {
  expect(diskLevel(120 * GB, 500 * GB)).toBe("ok");
  expect(diskLevel(40 * GB, 500 * GB)).toBe("low");
  expect(diskLevel(8 * GB, 500 * GB)).toBe("critical");
  expect(diskLevel(300 * GB, 8000 * GB)).toBe("ok"); // 4 % d'un gros NAS : encore largement la place
  expect(diskLevel(20 * GB, 60 * GB)).toBe("ok"); // petit disque, un tiers libre
});

it("compte à part les images de tous les arbres, les sauvegardes et le reste", async () => {
  const before = await readUsage(t.config.dataDir, t.config.backupDir);
  const add = (relative: string, size: number) => {
    const file = path.join(t.dir, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, Buffer.alloc(size));
  };
  add("media/a.jpg", 1000);
  add("arbres/cousins/media/b.jpg", 200);
  add("arbres/cousins/stemma84.db", 30);
  add("backups/media/ab/copie", 4);
  const after = await readUsage(t.config.dataDir, t.config.backupDir);
  expect([after.images - before.images, after.backups - before.backups, after.other - before.other]).toEqual([1200, 4, 30]);
});

it("répond au propriétaire seulement", async () => {
  expect((await browser(t.app).request("GET", "/api/storage")).status).toBe(401);
  const owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" });
  const { status, json } = await owner.request("GET", "/api/storage");
  expect(status).toBe(200);
  expect(json.disks).toHaveLength(1); // données et sauvegardes sur le même disque
  expect(json.disks[0].freeBytes).toBeGreaterThan(0);
  expect(json.disks[0].freeBytes).toBeLessThanOrEqual(json.disks[0].totalBytes);
  expect((await owner.request("GET", "/api/storage/usage")).json.other).toBeGreaterThan(0);

  const account = await owner.request("POST", "/api/accounts", { username: "cousine", displayName: "Une cousine", role: "editor" });
  const editor = browser(t.app);
  await editor.request("POST", "/api/auth/login", { username: "cousine", password: account.json.password });
  await editor.request("POST", "/api/auth/password", { currentPassword: account.json.password, newPassword: "tortue violon marmite" });
  expect((await editor.request("GET", "/api/storage")).status).toBe(403);
});
