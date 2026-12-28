// Le wiki se fabrique sans lien cassé ni sujet d'aide oublié : sinon la vérification de GitHub échoue après la publication.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

it("fabrique toutes les pages du wiki", () => {
  const root = path.join(import.meta.dirname, "../../..");
  const out = mkdtempSync(path.join(tmpdir(), "stemma-wiki-"));
  try {
    execFileSync(process.execPath, ["scripts/wiki.mjs", out], { cwd: root, stdio: "pipe" });
    expect(readdirSync(out).length).toBeGreaterThan(10);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
