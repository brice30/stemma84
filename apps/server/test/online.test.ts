// Code d'installation, et adresse publique confirmée par le propriétaire. Comptes et adresses inventés.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";
import { loadConfig } from "../src/config.ts";
import { setupCode, SETUP_CODE_FILE } from "../src/auth/setup-code.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const SITE = "https://dupont.exemple.org";
const PROXY = { remoteAddress: "172.17.0.1", headers: { "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.7" } };

let t: Awaited<ReturnType<typeof testServer>>;
afterEach(async () => {
  await t.close();
});

describe("code d'installation", () => {
  it("est exigé sur un serveur ouvert au réseau, sert une fois, puis disparaît", async () => {
    t = await testServer({ STEMMA_HOST: "0.0.0.0" });
    const b = browser(t.app);
    const status = (await b.request("GET", "/api/auth/status")).json;
    expect(status).toMatchObject({ setupRequired: true, setupCodeRequired: true });
    const code = setupCode(t.config)!;
    expect(code).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(setupCode(t.config)).toBe(code); // le même après un redémarrage
    expect(JSON.stringify(status)).not.toContain(code);
    const file = path.join(t.dir, SETUP_CODE_FILE);
    expect(readFileSync(file, "utf8")).toContain(code);

    expect((await b.request("POST", "/api/auth/setup", OWNER)).json).toEqual({ error: "setup_code_invalid" });
    expect((await b.request("POST", "/api/auth/setup", { ...OWNER, code: "aaaa-aaaa" })).status).toBe(403);
    expect((await b.request("POST", "/api/auth/setup", { ...OWNER, code: ` ${code.toUpperCase().replace("-", " ")} ` })).status).toBe(200);
    expect(existsSync(file)).toBe(false);
    expect((await browser(t.app).request("GET", "/api/auth/status")).json.setupCodeRequired).toBeUndefined();
  });

  it("ralentit celui qui devine", async () => {
    t = await testServer({ STEMMA_HOST: "0.0.0.0" });
    const b = browser(t.app);
    for (let i = 0; i < 5; i++) await b.request("POST", "/api/auth/setup", { ...OWNER, code: "aaaa-aaaa" });
    expect((await b.request("POST", "/api/auth/setup", { ...OWNER, code: setupCode(t.config)! })).status).toBe(429);
  });

  it("n'est pas demandé sur cet ordinateur seulement, et refuse un code fixé trop court", async () => {
    t = await testServer();
    expect(setupCode(t.config)).toBeNull();
    expect(() => loadConfig({ STEMMA_SETUP_CODE: "1234" })).toThrow(/STEMMA_SETUP_CODE/);
  });
});

describe("adresse publique confirmée", () => {
  const mcp = async (b: ReturnType<typeof browser>, via = {}) => (await b.request("GET", "/api/oauth/grants", undefined, via)).json.mcpUrl;
  const signedIn = async (env = {}) => {
    t = await testServer(env);
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    return b;
  };

  it("ne croit aucun proxy avant la confirmation, puis seulement celui-là", async () => {
    const b = await signedIn({ STEMMA_REQUIRE_2FA: "false" });
    expect(await mcp(b, PROXY)).toMatch(/^http:/);
    expect((await b.request("GET", "/api/online", undefined, PROXY)).json).toEqual({ managed: false, fixed: false, publicUrl: null, ignored: null, proxyChanged: true });

    expect((await b.request("PUT", "/api/online", { url: SITE }, PROXY)).status).toBe(200);
    expect(await mcp(b)).toBe(`${SITE}/api/mcp`);
    expect((await b.request("GET", "/api/online", undefined, PROXY)).json).toMatchObject({ publicUrl: SITE, proxyChanged: false });

    // L'adresse du visiteur et le cookie « Secure » suivent le proxy confirmé…
    const login = async (remoteAddress: string) => {
      const { response } = await browser(t.app).request("POST", "/api/auth/login", OWNER, { ...PROXY, remoteAddress });
      return { secure: String(response.headers["set-cookie"]).includes("Secure"), ip: t.store.db.prepare("SELECT ip FROM sessions ORDER BY rowid DESC LIMIT 1").get()?.ip };
    };
    expect(await login("172.17.0.1")).toEqual({ secure: true, ip: "203.0.113.7" });
    expect(await login("::ffff:172.17.0.1")).toEqual({ secure: true, ip: "203.0.113.7" });
    // … pas un visiteur qui se fait passer pour un proxy.
    expect(await login("198.51.100.9")).toEqual({ secure: false, ip: "198.51.100.9" });

    await b.request("DELETE", "/api/online");
    expect(await mcp(b)).toMatch(/^http:/);
  });

  it("rend la double authentification obligatoire pour le propriétaire", async () => {
    const b = await signedIn();
    await b.request("PUT", "/api/online", { url: SITE }, PROXY);
    expect((await b.request("GET", "/api/backups")).json).toEqual({ error: "enable_two_factor" });
  });

  it("ne retient pas une adresse publique comme proxy, ni une autre adresse que celle de la page", async () => {
    const b = await signedIn({ STEMMA_REQUIRE_2FA: "false" });
    for (const url of ["http://dupont.exemple.org", "https://dupont.exemple.org/chemin", "n'importe quoi", 3])
      expect((await b.request("PUT", "/api/online", { url }, PROXY)).status).toBe(400);
    expect((await b.request("PUT", "/api/online", { url: SITE }, { ...PROXY, headers: { ...PROXY.headers, origin: "https://autre.exemple.org" } })).status).toBe(400);
    await b.request("PUT", "/api/online", { url: SITE }, { ...PROXY, remoteAddress: "198.51.100.9" });
    expect(t.config.online.publicUrl).toBe(SITE);
    expect(t.config.online.trusts("198.51.100.9")).toBe(false);
  });

  it("retient un refus, et laisse la main aux variables du conteneur", async () => {
    const b = await signedIn({ STEMMA_REQUIRE_2FA: "false" });
    await b.request("PUT", "/api/online", { ignore: SITE }, PROXY);
    expect((await b.request("GET", "/api/online")).json).toMatchObject({ publicUrl: null, ignored: SITE });
    await t.close();

    t = await testServer({ STEMMA_TRUST_PROXY: "172.17.0.1", STEMMA_REQUIRE_2FA: "false", STEMMA_SETUP_CODE: "exemple-2027" });
    const c = browser(t.app);
    await c.request("POST", "/api/auth/setup", { ...OWNER, code: "exemple-2027" });
    expect((await c.request("GET", "/api/online", undefined, PROXY)).json).toMatchObject({ managed: true });
    expect((await c.request("PUT", "/api/online", { url: SITE }, PROXY)).status).toBe(409);
  });

  it("STEMMA_PUBLIC_URL seule : double authentification exigée, et le proxy reste à confirmer", async () => {
    const strict = await signedIn({ STEMMA_PUBLIC_URL: SITE });
    expect((await strict.request("GET", "/api/backups")).json).toEqual({ error: "enable_two_factor" });
    await t.close();

    const b = await signedIn({ STEMMA_PUBLIC_URL: SITE, STEMMA_REQUIRE_2FA: "false" });
    expect((await b.request("GET", "/api/online", undefined, PROXY)).json).toEqual({ managed: false, fixed: true, publicUrl: SITE, ignored: null, proxyChanged: true });
    // Une autre adresse ne remplace pas celle de la variable.
    expect((await b.request("PUT", "/api/online", { url: "https://autre.exemple.org" }, PROXY)).status).toBe(409);
    expect((await b.request("PUT", "/api/online", { url: SITE }, PROXY)).status).toBe(200);
    expect((await b.request("GET", "/api/online", undefined, PROXY)).json).toMatchObject({ publicUrl: SITE, proxyChanged: false });
    const { response } = await browser(t.app).request("POST", "/api/auth/login", OWNER, PROXY);
    expect(String(response.headers["set-cookie"])).toContain("Secure");
  });
});
