import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/db/database.ts";
import { loadConfig } from "../src/config.ts";
import { testServer } from "./helpers.ts";

describe("server", () => {
  it("creates the schema", () => {
    const db = openDatabase(":memory:");
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((r) => r.name);
    expect(tables).toEqual(expect.arrayContaining(["persons", "sources", "users", "sessions", "audit_log"]));
    db.close();
  });

  it("answers the health check without signing in, with security headers", async () => {
    const t = await testServer();
    const response = await t.app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok", version: JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version, schemaMigrations: 41 });
    expect(response.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(response.headers["cache-control"]).toBe("no-store");
    await t.close();
  });

  it("rejects invalid settings", () => {
    expect(() => loadConfig({ STEMMA_PORT: "abc" })).toThrow(/STEMMA_PORT/);
    expect(() => loadConfig({ STEMMA_BACKUP_TIME: "25:00" })).toThrow(/STEMMA_BACKUP_TIME/);
  });

  it("requires 2FA for the owner only when behind a proxy, unless overridden", () => {
    expect(loadConfig({}).requireOwner2fa).toBe(false);
    expect(loadConfig({ STEMMA_TRUST_PROXY: "172.16.0.0/12" }).requireOwner2fa).toBe(true);
    expect(loadConfig({ STEMMA_PUBLIC_URL: "https://dupont.exemple.org" }).requireOwner2fa).toBe(true);
    expect(loadConfig({ STEMMA_PUBLIC_URL: "http://nas.exemple.org:8484" }).requireOwner2fa).toBe(false);
    expect(loadConfig({ STEMMA_TRUST_PROXY: "10.0.0.1", STEMMA_REQUIRE_2FA: "false" }).requireOwner2fa).toBe(false);
  });

  it("treats the empty variables declared by the Docker image as not set", () => {
    const config = loadConfig({ STEMMA_TRUST_PROXY: "", STEMMA_PUBLIC_URL: " " });
    expect(config).toMatchObject({ trustProxy: null, publicUrl: null, requireOwner2fa: false });
  });
});
