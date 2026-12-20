// Textes de l'interface : l'anglais couvre tout le français, avec les mêmes
// emplacements {…} ; noms de parenté en anglais. Pas de navigateur ici.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n-en.ts";
import { errorText, hasText, setLocale, t, yearText, type TextKey } from "../src/i18n.ts";
import { ApiError } from "../src/api.ts";
import { kinshipName, article } from "../src/tree/kinshipName.ts";

afterEach(() => setLocale("fr"));

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

describe("language outside a browser", () => {
  it("stays in French when Node reports an English system (tests on GitHub)", async () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    vi.resetModules();
    try {
      const fresh = await import("../src/i18n.ts");
      expect(fresh.getLocale()).toBe("fr");
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});

describe("interface texts", () => {
  it("has every text in English, with the same placeholders", () => {
    setLocale("fr");
    for (const key of Object.keys(en) as TextKey[]) {
      expect(hasText(key), key).toBe(true);
      expect(placeholders(en[key]), key).toBe(placeholders(t(key)));
    }
  });

  it("switches language", () => {
    expect(t("nav.people")).toBe("Individus");
    setLocale("en");
    expect(t("nav.people")).toBe("People");
    expect(t("common.dateTime", { date: "17/12/2026", time: "03:00" })).toBe("17/12/2026 at 03:00");
    expect(yearText("1825 – v. 1890")).toBe("1825 – c. 1890");
    expect(yearText("av. 1802")).toBe("bef. 1802");
    setLocale("fr");
    expect(yearText("v. 1890")).toBe("v. 1890");
  });

  it("names relationships in English", () => {
    setLocale("en");
    expect(kinshipName(0, 1, false, "M")).toBe("father");
    expect(kinshipName(0, 3, false, "F")).toBe("great-grandmother");
    expect(kinshipName(0, 6, false, "M")).toBe("4× great-grandfather");
    expect(kinshipName(1, 1, true, "F")).toBe("half-sister");
    expect(kinshipName(1, 3, false, "M")).toBe("great-uncle");
    expect(kinshipName(3, 1, false, "F")).toBe("great-niece");
    expect(kinshipName(2, 2, false, "M")).toBe("first cousin");
    expect(kinshipName(3, 3, false, "F")).toBe("second cousin");
    expect(kinshipName(2, 3, false, "M")).toBe("first cousin once removed");
    expect(kinshipName(5, 3, false, "U")).toBe("second cousin twice removed");
    expect(article("first cousin", "M")).toBe("the ");
    setLocale("fr");
    expect(kinshipName(3, 3, false, "F")).toBe("cousine issue de germain");
  });
});

describe("error messages", () => {
  it("always end with the code, and the reference of a server error", () => {
    setLocale("fr");
    expect(errorText(new ApiError(500, "internal", { ref: "3fa2c91b", cause: "EISDIR" }))).toMatch(
      /^Erreur imprévue sur le serveur\..*\(Code : internal · cause : EISDIR · référence : 3fa2c91b\)$/,
    );
    expect(errorText(new ApiError(500, "backup_delete_failed", { message: "EACCES : refusé" }))).toMatch(
      /EACCES : refusé.*\(Code : backup_delete_failed\)$/,
    );
    expect(errorText(new ApiError(418, "jamais_vu", {}))).toBe("Une erreur est survenue. (Code : jamais_vu)");
    expect(errorText(new TypeError("Failed to fetch"))).toMatch(/^Le serveur ne répond pas.*\(Code : network\)$/);
    expect(errorText(new Error("x is undefined"))).toMatch(/\(Code : client · cause : x is undefined\)$/);
  });
});

describe("activity log", () => {
  it("has a text for every kind of entry the server writes", () => {
    // Le journal construit la clé « activity. » + action : un oubli plantait l'onglet.
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const file = path.join(dir, name);
        if (statSync(file).isDirectory()) walk(file);
        else if (file.endsWith(".ts")) files.push(file);
      }
    };
    walk(path.resolve(__dirname, "../../server/src"));
    const actions = new Set<string>();
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const m of source.matchAll(/action: (?:ok \? )?"([a-z_]+)"(?: : "([a-z_]+)")?/g)) {
        actions.add(m[1]!);
        if (m[2]) actions.add(m[2]);
      }
      for (const m of source.matchAll(/log\(request, "([a-z_]+)"/g)) actions.add(m[1]!);
    }
    expect(actions.size).toBeGreaterThan(10);
    const missing = [...actions].filter((a) => !hasText(`activity.${a}`));
    expect(missing).toEqual([]);
  });
});
