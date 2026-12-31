import { afterEach, describe, expect, it, vi } from "vitest";
import { readTheme, shownTheme } from "../src/settings/theme.ts";

afterEach(() => vi.unstubAllGlobals());
const stored = (value: string | null) => vi.stubGlobal("localStorage", { getItem: () => value });

describe("mode clair ou sombre", () => {
  it("suit l'appareil en mode automatique, sinon garde le choix", () => {
    expect(shownTheme("auto", true)).toBe("dark");
    expect(shownTheme("auto", false)).toBe("light");
    expect(shownTheme("light", true)).toBe("light");
    expect(shownTheme("dark", false)).toBe("dark");
  });

  it("est automatique sans choix, ou si la valeur retenue est inconnue", () => {
    stored(null);
    expect(readTheme()).toBe("auto");
    stored("bleu");
    expect(readTheme()).toBe("auto");
    stored("dark");
    expect(readTheme()).toBe("dark");
  });
});
