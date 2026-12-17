// Copie de la base avant une nouvelle version. Données fictives.
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { copyBeforeUpgrade, COPIES_FOLDER, rememberVersion } from "../src/db/before-upgrade.ts";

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
});
