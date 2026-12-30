// Copie de la base avant une nouvelle version. Données fictives.
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { copyBeforeUpgrade, COPIES_FOLDER, rememberVersion } from "../src/db/before-upgrade.ts";
import { openDatabase } from "../src/db/database.ts";

describe("copy before upgrade", () => {
  it("copies the database once per new version and keeps the last three copies", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "stemma84-upgrade-"));
    expect(copyBeforeUpgrade(dir, "0.4.0")).toBeNull(); // pas encore de base
    writeFileSync(path.join(dir, "stemma84.db"), "base fictive");
    const first = copyBeforeUpgrade(dir, "0.4.0", new Date("2026-12-01T10:00:00Z"));
    expect(first && existsSync(first)).toBe(true);
    rememberVersion(dir, "0.4.0");
    expect(copyBeforeUpgrade(dir, "0.4.0")).toBeNull(); // même version : rien
    for (const [i, v] of ["0.4.1", "0.4.2", "0.5.0"].entries()) {
      expect(copyBeforeUpgrade(dir, v, new Date(`2026-12-0${i + 2}T10:00:00Z`))).not.toBeNull();
      rememberVersion(dir, v);
    }
    const copies = readdirSync(path.join(dir, COPIES_FOLDER));
    expect(copies).toHaveLength(3);
    expect(copies.some((c) => c.includes("ancienne"))).toBe(false);
  });

  it("garde la copie d'avant quand la mise à jour échoue et recommence", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "stemma84-upgrade-"));
    writeFileSync(path.join(dir, "stemma84.db"), "base saine");
    rememberVersion(dir, "0.4.0");
    const first = copyBeforeUpgrade(dir, "0.5.0", new Date("2026-12-01T10:00:00Z"));
    writeFileSync(path.join(dir, "stemma84.db"), "base à moitié mise à jour");
    for (let i = 2; i < 8; i++) expect(copyBeforeUpgrade(dir, "0.5.0", new Date(`2026-12-0${i}T10:00:00Z`))).toBeNull();
    expect(readFileSync(first!, "utf8")).toBe("base saine");
    rememberVersion(dir, "0.5.0");
    expect(copyBeforeUpgrade(dir, "0.6.0", new Date("2026-12-09T10:00:00Z"))).not.toBeNull();
  });

  it("refuse d'ouvrir une base d'une version plus récente, sans y toucher", () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), "stemma84-upgrade-")), "stemma84.db");
    const db = openDatabase(file);
    db.prepare("INSERT INTO schema_migrations (name, applied_at) VALUES ('999_future.sql', '2027-01-01')").run();
    db.close();
    expect(() => openDatabase(file)).toThrow(/version plus récente/);
  });
});
