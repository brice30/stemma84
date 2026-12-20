// Textes de l'interface : l'anglais couvre tout le français, avec les mêmes
// emplacements {…} ; noms de parenté en anglais. Pas de navigateur ici.
import { afterEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n-en.ts";
import { hasText, setLocale, t, yearText, type TextKey } from "../src/i18n.ts";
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
