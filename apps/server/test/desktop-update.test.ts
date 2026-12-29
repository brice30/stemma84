/** Recherche de mise à jour de l'application Windows (desktop/update.cjs). */
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const { isNewer, readRelease, latestRelease, isDue } = createRequire(import.meta.url)("../../../desktop/update.cjs");
const release = (version: string, file = `Stemma84-Setup-${version}.exe`, state = "uploaded") => ({ tag_name: `v${version}`, assets: [{ name: file, state }] });

describe("mise à jour de l'application Windows", () => {
  it("compare les versions nombre par nombre", () => {
    expect(isNewer("0.10.0", "0.9.9")).toBe(true);
    expect(isNewer("1.0.0", "0.99.99")).toBe(true);
    expect(isNewer("0.31.0", "0.31.0")).toBe(false);
    expect(isNewer("0.30.1", "0.31.0")).toBe(false);
  });

  it("attend que l'installateur soit joint, et construit lui-même les adresses", () => {
    expect(readRelease(release("0.32.0"))).toMatchObject({
      version: "0.32.0",
      download: "https://github.com/brice30/stemma84/releases/download/v0.32.0/Stemma84-Setup-0.32.0.exe",
    });
    expect(readRelease({ tag_name: "v0.32.0", assets: [] })).toBeNull();
    expect(readRelease(release("0.32.0", undefined, "starter"))).toBeNull();
    expect(readRelease({ tag_name: "v0.32.0/../x", assets: [] })).toBeNull();
    expect(readRelease({ message: "rate limit" })).toBeNull();
  });

  it("signale un refus du site au lieu de dire que tout est à jour", async () => {
    await expect(latestRelease(async () => ({ ok: false, status: 403 }))).rejects.toThrow("403");
  });

  it("vérifie une fois par jour, sauf si c'est coupé", () => {
    const now = Date.parse("2026-12-28T12:00:00Z");
    const hour = 3600 * 1000;
    expect(isDue({}, now)).toBe(true);
    expect(isDue({ lastCheck: now - hour }, now)).toBe(false);
    expect(isDue({ lastCheck: now - 25 * hour }, now)).toBe(true);
    expect(isDue({ auto: false }, now)).toBe(false);
    // Horloge du PC remise à l'heure : une date future ne bloque pas tout.
    expect(isDue({ lastCheck: now + 100 * hour }, now)).toBe(true);
  });
});
