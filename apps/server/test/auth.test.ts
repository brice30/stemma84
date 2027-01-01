// End-to-end tests of signing in, through HTTP requests on a temporary server.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { attemptKeys, recordFailure } from "../src/auth/accounts.ts";
import { browser, testServer } from "./helpers.ts";
import { SERVER_VERSION } from "../src/routes/health.ts";
import { totpCode } from "../src/security/totp.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => {
  t = await testServer();
});
afterEach(async () => {
  await t.close();
});

describe("first start", () => {
  it("asks for the owner account, then refuses a second setup", async () => {
    const b = browser(t.app);
    expect((await b.request("GET", "/api/auth/status")).json).toMatchObject({ setupRequired: true, user: null });
    expect((await b.request("POST", "/api/auth/setup", { ...OWNER, password: "court" })).json).toEqual({
      error: "password_too_short",
    });
    const setup = await b.request("POST", "/api/auth/setup", OWNER);
    expect(setup.status).toBe(200);
    expect(setup.json).toMatchObject({ user: { username: "proprietaire", role: "owner" } });
    expect((await browser(t.app).request("POST", "/api/auth/setup", OWNER)).status).toBe(409);
  });

  it("gives the version before sign-in and warns when backups exist but the database is empty", async () => {
    const b = browser(t.app);
    expect((await b.request("GET", "/api/auth/status")).json).toMatchObject({ version: SERVER_VERSION, existingBackups: 0 });
    // Conteneur recréé sans son dossier de données : les sauvegardes sont là, la base est vide.
    const snapshots = path.join(t.config.backupDir, "snapshots");
    mkdirSync(snapshots, { recursive: true });
    mkdirSync(path.join(snapshots, "2026-12-01T03-00-00Z-ab12"));
    mkdirSync(path.join(snapshots, "@eaDir")); // dossier du NAS : pas une sauvegarde
    expect((await b.request("GET", "/api/auth/status")).json).toMatchObject({ setupRequired: true, existingBackups: 1 });
    await b.request("POST", "/api/auth/setup", OWNER);
    expect((await browser(t.app).request("GET", "/api/auth/status")).json).toMatchObject({ setupRequired: false, existingBackups: 0, version: SERVER_VERSION });
  });

  it("never stores the password", async () => {
    await browser(t.app).request("POST", "/api/auth/setup", OWNER);
    const row = t.store.db.prepare("SELECT password_hash FROM users").get();
    expect(String(row?.password_hash)).toMatch(/^scrypt\$/);
    expect(String(row?.password_hash)).not.toContain("cheval");
  });
});

describe("sign-in", () => {
  beforeEach(async () => {
    await browser(t.app).request("POST", "/api/auth/setup", OWNER);
  });

  it("protects the API until signed in", async () => {
    const b = browser(t.app);
    expect((await b.request("GET", "/api/backups")).status).toBe(401);
    const login = await b.request("POST", "/api/auth/login", { username: "PROPRIETAIRE", password: OWNER.password });
    expect(login.status).toBe(200);
    expect(login.response.headers["set-cookie"]).toMatch(/HttpOnly; SameSite=Strict/);
    expect((await b.request("GET", "/api/backups")).status).toBe(200);
    await b.request("POST", "/api/auth/logout", {});
    expect((await b.request("GET", "/api/backups")).status).toBe(401);
  });

  it("gives the same answer for a wrong password and an unknown name", async () => {
    const b = browser(t.app);
    const wrong = await b.request("POST", "/api/auth/login", { username: "proprietaire", password: "mauvais mot de passe" });
    const unknown = await b.request("POST", "/api/auth/login", { username: "personne", password: "mauvais mot de passe" });
    expect(wrong.json).toEqual({ error: "invalid_credentials" });
    expect(unknown.json).toEqual(wrong.json);
  });

  it("slows down password guessing", async () => {
    const b = browser(t.app);
    for (let i = 0; i < 5; i++) await b.request("POST", "/api/auth/login", { username: "proprietaire", password: `essai numero ${i}` });
    const locked = await b.request("POST", "/api/auth/login", OWNER);
    expect(locked.status).toBe(429);
    expect(locked.json).toMatchObject({ error: "too_many_attempts" });
  });

  it("n'est pas bloqué par un inconnu qui se trompe depuis une autre adresse", async () => {
    const from = (ip: string, password: string) => t.app.inject({ method: "POST", url: "/api/auth/login", remoteAddress: ip, payload: { username: "proprietaire", password } });
    expect((await from("192.0.2.10", OWNER.password)).statusCode).toBe(200);
    for (let i = 0; i < 12; i++) recordFailure(t.store.db, attemptKeys("proprietaire", "198.51.100.7"));
    expect((await from("198.51.100.7", OWNER.password)).statusCode).toBe(429);
    expect((await from("203.0.113.5", OWNER.password)).statusCode).toBe(200);
    // Beaucoup d'adresses à la fois : le compte se ferme aux inconnus, pas à une adresse déjà connue.
    for (let i = 0; i < 60; i++) recordFailure(t.store.db, attemptKeys("proprietaire", `198.51.100.${20 + i}`));
    expect((await from("203.0.113.99", OWNER.password)).statusCode).toBe(429);
    expect((await from("192.0.2.10", OWNER.password)).statusCode).toBe(200);
  });

  it("refuses a change without the CSRF token, and non-JSON requests", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/login", OWNER);
    b.forgetCsrf();
    expect((await b.request("POST", "/api/backups", {})).status).toBe(403);
    const form = await t.app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: "username=proprietaire",
    });
    expect(form.statusCode).toBe(415);
  });

  it("signs out the other devices when the password changes", async () => {
    const pc = browser(t.app);
    const ipad = browser(t.app);
    await pc.request("POST", "/api/auth/login", OWNER);
    await ipad.request("POST", "/api/auth/login", OWNER);
    const change = await pc.request("POST", "/api/auth/password", { currentPassword: OWNER.password, newPassword: "un tout nouveau secret" });
    expect(change.status).toBe(200);
    expect((await pc.request("GET", "/api/backups")).status).toBe(200);
    expect((await ipad.request("GET", "/api/backups")).status).toBe(401);
  });
});

describe("preferences", () => {
  it("are read by any signed-in user and changed by the owner only", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    const read = await b.request("GET", "/api/preferences");
    expect(read.json).toMatchObject({ consistency: { maxSpouseAgeGap: 30 } });
    const saved = await b.request("PUT", "/api/preferences", { general: { nameSearch: "contains" }, consistency: { maxSpouseAgeGap: "x" } });
    expect(saved.json).toMatchObject({ general: { nameSearch: "contains" }, consistency: { maxSpouseAgeGap: 30 } });
    expect((await b.request("GET", "/api/preferences")).json).toMatchObject({ general: { nameSearch: "contains" } });
    expect((await browser(t.app).request("GET", "/api/preferences")).status).toBe(401);
  });
});

describe("two-factor authentication", () => {
  it("is enabled with a code, then required at sign-in; recovery codes work once", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    const start = await b.request("POST", "/api/auth/two-factor/start", {});
    const secret = (start.json as { secret: string }).secret;
    expect((start.json as { otpauthUrl: string }).otpauthUrl).toContain("otpauth://totp/Stemma84");
    expect((await b.request("POST", "/api/auth/two-factor/enable", { code: "000000" })).status).toBe(400);
    const now = Math.floor(Date.now() / 30000);
    const enable = await b.request("POST", "/api/auth/two-factor/enable", { code: totpCode(secret, now) });
    const recovery = (enable.json as { recoveryCodes: string[] }).recoveryCodes;
    expect(recovery).toHaveLength(10);

    const other = browser(t.app);
    expect((await other.request("POST", "/api/auth/login", OWNER)).json).toEqual({ error: "code_required" });
    expect((await other.request("POST", "/api/auth/login", { ...OWNER, code: "123456" })).json).toEqual({ error: "invalid_code" });
    expect((await other.request("POST", "/api/auth/login", { ...OWNER, code: totpCode(secret, now + 1) })).status).toBe(200);

    const third = browser(t.app);
    expect((await third.request("POST", "/api/auth/login", { ...OWNER, code: recovery[0] })).status).toBe(200);
    const fourth = browser(t.app);
    expect((await fourth.request("POST", "/api/auth/login", { ...OWNER, code: recovery[0] })).json).toEqual({ error: "invalid_code" });
  });

  it("blocks the owner until 2FA is on when the server is behind a proxy", async () => {
    const proxied = await testServer({ STEMMA_TRUST_PROXY: "127.0.0.1", STEMMA_SETUP_CODE: "essai-1234" });
    const b = browser(proxied.app);
    const setup = await b.request("POST", "/api/auth/setup", { ...OWNER, code: "ESSAI 1234" });
    expect(setup.json).toMatchObject({ obligation: "enable_two_factor" });
    expect((await b.request("GET", "/api/backups")).json).toEqual({ error: "enable_two_factor" });
    await proxied.close();
  });
});

describe("forgotten password", () => {
  const NEW = "tortue lanterne horizon";
  const keyOf = async (b: ReturnType<typeof browser>) => (await b.request("POST", "/api/auth/reset-key", { password: OWNER.password })).json.key as string;

  it("chooses a new password with the key, once, and signs every device out", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    expect((await b.request("GET", "/api/auth/status")).json.user.hasResetKey).toBe(false);
    expect((await b.request("POST", "/api/auth/reset-key", { password: "pas le bon mot" })).json).toEqual({ error: "invalid_credentials" });
    const key = await keyOf(b);
    expect(key).toMatch(/^([a-z2-9]{5}-){3}[a-z2-9]{5}$/);
    expect(String(t.store.db.prepare("SELECT reset_key FROM users").get()?.reset_key)).not.toContain(key.slice(0, 5));
    expect((await b.request("GET", "/api/auth/status")).json.user.hasResetKey).toBe(true);

    const other = browser(t.app);
    const typed = key.toUpperCase().replaceAll("-", " ");
    // Un mot de passe refusé ne consomme pas la clé.
    expect((await other.request("POST", "/api/auth/reset", { username: OWNER.username, key: typed, password: "court" })).json).toEqual({ error: "password_too_short" });
    expect((await other.request("POST", "/api/auth/reset", { username: OWNER.username, key: typed, password: NEW })).status).toBe(200);
    expect((await b.request("GET", "/api/backups")).status).toBe(401);
    expect((await other.request("POST", "/api/auth/reset", { username: OWNER.username, key, password: NEW })).status).toBe(401);
    expect((await other.request("POST", "/api/auth/login", OWNER)).status).toBe(401);
    expect((await other.request("POST", "/api/auth/login", { ...OWNER, password: NEW })).json.user.hasResetKey).toBe(false);
  });

  it("answers the same for an unknown name, an account without key and a wrong key, then slows down", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    const guess = { username: OWNER.username, key: "", password: NEW };
    const answers = [
      await b.request("POST", "/api/auth/reset", guess),
      await b.request("POST", "/api/auth/reset", { ...guess, username: "inconnu", key: "abcde" }),
    ];
    await keyOf(b);
    answers.push(await b.request("POST", "/api/auth/reset", { ...guess, key: "abcde-abcde-abcde-abcde" }));
    for (const a of answers) expect([a.status, a.json]).toEqual([401, { error: "invalid_reset_key" }]);
    let last = 401;
    for (let i = 0; i < 20 && last === 401; i++) last = (await b.request("POST", "/api/auth/reset", guess)).status;
    expect(last).toBe(429);
  });

  it("replaces the previous key, and still asks for the phone code", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    const { secret } = (await b.request("POST", "/api/auth/two-factor/start", {})).json;
    await b.request("POST", "/api/auth/two-factor/enable", { code: totpCode(secret, Math.floor(Date.now() / 30_000)) });
    const first = await keyOf(b);
    const second = await keyOf(b);
    const other = browser(t.app);
    expect((await other.request("POST", "/api/auth/reset", { username: OWNER.username, key: first, password: NEW })).status).toBe(401);
    expect((await other.request("POST", "/api/auth/reset", { username: OWNER.username, key: second, password: NEW })).status).toBe(200);
    expect((await other.request("POST", "/api/auth/login", { ...OWNER, password: NEW })).json).toEqual({ error: "code_required" });
  });
});
