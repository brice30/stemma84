// Application Windows reliée à un serveur : se connecter avec le compte du serveur,
// échanger sans être connecté dans la fenêtre, et décider quoi faire selon la
// connexion (desktop/linked.cjs). Données fictives.
import { cpSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { serverAddress, setRemoteFetch } from "../src/sync/client.ts";
import { getMeta } from "../src/sync/common.ts";
import { setDevice } from "../src/tree/write.ts";
import { browser, testServer } from "./helpers.ts";

const { readMode, treeAt, answers, nextStep, exchange } = createRequire(import.meta.url)("../../../desktop/linked.cjs");
const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const NEXT_PASSWORD = "lanterne boussole tilleul";
const TOKEN = "secret-de-lancement";
const URL_ = "https://serveur.test";

let hub: Awaited<ReturnType<typeof testServer>>;
let laptop: Awaited<ReturnType<typeof testServer>>;
let h: ReturnType<typeof browser>;
let l: ReturnType<typeof browser>;
let online = true;

/** Demande de l'application elle-même, avec le secret qu'elle a donné à son serveur. */
const byApp = async (method: "GET" | "POST", action: string, secret = TOKEN) => {
  setDevice(getMeta(laptop.store.realDb, "device_tag") ?? "server");
  const r = await laptop.app.inject({ method, url: `/api/desktop/sync${action}`, headers: { "x-stemma-desktop": secret } });
  return { status: r.statusCode, json: r.json() };
};
const call = async (method: "GET" | "POST", action: string) => (await byApp(method, action)).json;
const run = () => exchange(call, 5000, 5);
const onHub = (method: "GET" | "POST" | "PATCH", url: string, body?: unknown) => {
  setDevice("server");
  return h.request(method, url, body);
};
const signIn = (more: object = {}) => l.request("POST", "/api/desktop/sync/sign-in", { url: "serveur.test", username: OWNER.username, password: OWNER.password, ...more });

beforeEach(async () => {
  online = true;
  hub = await testServer();
  laptop = await testServer({ STEMMA_DESKTOP: "1", STEMMA_DESKTOP_MODE: "server", STEMMA_DESKTOP_TOKEN: TOKEN });
  h = browser(hub.app);
  l = browser(laptop.app);
  await h.request("POST", "/api/auth/setup", OWNER);
  setRemoteFetch(async (url, init) => {
    if (!online) throw new Error("coupé");
    const mine = getMeta(laptop.store.realDb, "device_tag") ?? "server";
    setDevice("server");
    const r = await hub.app.inject({ method: init.method as "GET", url: url.replace(URL_, ""), headers: init.headers, payload: init.body });
    setDevice(mine);
    return {
      status: r.statusCode,
      json: async () => r.json(),
      arrayBuffer: async () => new Uint8Array(r.rawPayload).buffer as ArrayBuffer,
      headers: { getSetCookie: () => [r.headers["set-cookie"] ?? []].flat() as string[] },
    };
  });
});
afterEach(async () => {
  setDevice("server");
  await hub.close();
  await laptop.close();
});
/** La première copie est finie. */
const copied = async () => {
  for (let i = 0; i < 300; i++) {
    const state = await call("GET", "");
    if (state.job && !state.job.running) return state;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("copie trop longue");
};

describe("application qui travaille seule", () => {
  const open = async (t: typeof laptop, secret?: string) => {
    const r = await t.app.inject({ method: "POST", url: "/api/auth/open", headers: { "content-type": "application/json", ...(secret ? { "x-stemma-desktop": secret } : {}) }, payload: { displayName: "Propriétaire" } });
    return { status: r.statusCode, json: r.json(), cookie: String(r.headers["set-cookie"] ?? "").split(";")[0]! };
  };
  const persons = async (t: typeof laptop, cookie: string) => (await t.app.inject({ method: "GET", url: "/api/persons", headers: { cookie } })).statusCode;
  const onPc = () => testServer({ STEMMA_DESKTOP: "1", STEMMA_DESKTOP_MODE: "alone", STEMMA_DESKTOP_TOKEN: TOKEN });

  it("ouvre l'arbre sans mot de passe, mais seulement à la fenêtre de l'application", async () => {
    const pc = await onPc();
    expect((await browser(pc.app).request("GET", "/api/auth/status")).json).toMatchObject({ setupRequired: true, opensAlone: true });
    expect((await open(pc)).status).toBe(401);
    expect((await open(pc, "autre")).status).toBe(401);
    const first = await open(pc, TOKEN);
    expect(first.json).toMatchObject({ user: { username: "proprietaire", role: "owner" }, obligation: null });
    expect(await persons(pc, first.cookie)).toBe(200);
    // La fois suivante : le même compte, et aucun mot de passe ne l'ouvre.
    expect((await open(pc, TOKEN)).json.user.id).toBe(first.json.user.id);
    for (const password of ["", "none"]) expect((await browser(pc.app).request("POST", "/api/auth/login", { username: "proprietaire", password })).status).toBe(401);
    await pc.close();
  });

  it("retire le mot de passe d'une version précédente, même oublié", async () => {
    const pc = await onPc();
    const own = { username: "portable", displayName: "Portable", password: "marmite horloge girouette" };
    await browser(pc.app).request("POST", "/api/auth/setup", own);
    expect((await open(pc, TOKEN)).json.user.username).toBe("portable");
    expect((await browser(pc.app).request("POST", "/api/auth/login", own)).status).toBe(401);
    await pc.close();
  });

  it("reste fermée sur un serveur, et sur la copie d'un serveur", async () => {
    expect((await open(hub, TOKEN)).status).toBe(401);
    expect((await open(laptop, TOKEN)).status).toBe(401);
    await signIn();
    await copied();
    expect((await browser(laptop.app).request("GET", "/api/auth/status")).json.opensAlone).toBe(false);
    expect((await open(laptop, TOKEN)).status).toBe(401);
  });

  it("s'ouvre encore après le passage au mode relié, tant que l'arbre n'est pas relié", async () => {
    await l.request("POST", "/api/auth/setup", { username: "portable", displayName: "Portable", password: "marmite horloge girouette" });
    const before = await open(laptop, TOKEN);
    expect(before.status).toBe(200);
    // Ici le mot de passe est gardé : seul le mode « seul » le retire.
    expect((await browser(laptop.app).request("POST", "/api/auth/login", { username: "portable", password: "marmite horloge girouette" })).status).toBe(200);
    expect((await signIn()).json).toEqual({ ok: true });
  });

  it("restaurée sur un serveur, garde l'identifiant et le mot de passe du serveur", async () => {
    const pc = await onPc();
    await open(pc, TOKEN);
    const saved = await pc.backups.backup("manual", "essai");
    const target = await testServer();
    await browser(target.app).request("POST", "/api/auth/setup", OWNER);
    cpSync(pc.config.backupDir, target.config.backupDir, { recursive: true });
    await target.backups.restore(saved.id);
    expect((await browser(target.app).request("POST", "/api/auth/login", OWNER)).status).toBe(200);
    expect(target.store.db.prepare("SELECT COUNT(*) AS n FROM users").get()?.n).toBe(1);
    await target.close();
    await pc.close();
  });
});

describe("compte du serveur sur le PC", () => {
  it("relie le PC avec l'identifiant et le mot de passe du serveur, puis suit leurs changements", async () => {
    const jean = (await onHub("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    expect((await l.request("GET", "/api/auth/status")).json).toMatchObject({ setupRequired: true, desktop: "server" });
    expect((await signIn()).json).toEqual({ ok: true });
    expect(await copied()).toMatchObject({ mode: "server", connected: true, server: URL_, job: { error: null } });

    // Même identifiant, même mot de passe, même nom affiché, sans compte à créer.
    const login = await l.request("POST", "/api/auth/login", { username: OWNER.username, password: OWNER.password });
    expect(login.status).toBe(200);
    expect(login.json.user).toMatchObject({ displayName: OWNER.displayName, role: "owner" });
    expect((await l.request("GET", `/api/persons/${jean}`)).status).toBe(200);
    // La session ouverte sur le serveur pour créer la clé est refermée : il reste celle du navigateur.
    expect((await onHub("GET", "/api/auth/sessions")).json).toHaveLength(1);

    // Mot de passe changé sur le serveur : le PC le prend à l'échange suivant, et l'ancien ne vaut plus.
    await onHub("POST", "/api/auth/password", { currentPassword: OWNER.password, newPassword: NEXT_PASSWORD });
    expect((await run()).error).toBeNull();
    expect((await l.request("GET", `/api/persons/${jean}`)).status).toBe(401);
    expect((await l.request("POST", "/api/auth/login", { username: OWNER.username, password: OWNER.password })).status).toBe(401);
    expect((await l.request("POST", "/api/auth/login", { username: OWNER.username, password: NEXT_PASSWORD })).status).toBe(200);
  });

  it("renvoie au serveur pour un mot de passe oublié", async () => {
    await signIn();
    expect((await l.request("POST", "/api/auth/reset", { username: OWNER.username, key: "x", password: "tortue lanterne horizon" })).json).toEqual({ error: "password_on_server" });
  });

  it("n'installe rien quand le serveur refuse ou ne répond pas", async () => {
    expect((await signIn({ password: "pas le bon mot de passe" })).json).toEqual({ error: "invalid_credentials" });
    expect((await signIn({ url: "ftp://serveur.test" })).json).toEqual({ error: "bad_url" });
    online = false;
    expect((await signIn()).json).toEqual({ error: "offline" });
    online = true;
    // Un éditeur ne peut pas relier un PC.
    const editor = (await onHub("POST", "/api/accounts", { username: "editeur", displayName: "Éditeur", role: "editor" })).json;
    hub.store.realDb.prepare("UPDATE users SET must_change_password = 0 WHERE username = 'editeur'").run();
    expect((await signIn({ username: "editeur", password: editor.password ?? editor.temporaryPassword })).json).toEqual({ error: "owner_only" });
    expect((await l.request("GET", "/api/auth/status")).json.setupRequired).toBe(true);
  });

  it("ne laisse plus se connecter sans compte une fois le PC relié, ni échanger sans le secret", async () => {
    await signIn();
    await copied();
    expect((await browser(laptop.app).request("POST", "/api/desktop/sync/sign-in", { url: URL_, username: "x", password: "y" })).status).toBe(401);
    expect((await byApp("GET", "", "autre")).status).toBe(401);
    // Le secret ne sert qu'à l'échange.
    const r = await laptop.app.inject({ method: "GET", url: "/api/persons", headers: { "x-stemma-desktop": TOKEN } });
    expect(r.statusCode).toBe(401);
    // Le serveur, lui, ne connaît pas ce secret.
    expect((await hub.app.inject({ method: "GET", url: "/api/desktop/sync", headers: { "x-stemma-desktop": TOKEN } })).statusCode).toBe(401);
  });

  it("garde son propre compte à une application qui travaille seule", async () => {
    const alone = await testServer({ STEMMA_DESKTOP: "1" });
    const a = browser(alone.app);
    // Le premier lancement crée un compte, sans pouvoir passer par la connexion au serveur d'un inconnu.
    const own = { username: "portable", displayName: "Portable", password: "marmite horloge girouette" };
    expect((await a.request("POST", "/api/auth/setup", own)).status).toBe(200);
    expect((await a.request("POST", "/api/desktop/sync/sign-in", { url: URL_, username: OWNER.username, password: OWNER.password })).json).toEqual({ ok: true });
    for (let i = 0; i < 300 && (await a.request("GET", "/api/desktop/sync")).json.job.running; i++) await new Promise((r) => setTimeout(r, 10));
    expect((await browser(alone.app).request("POST", "/api/auth/login", own)).status).toBe(200);
    await alone.close();
  });
});

describe("échange sans intervention", () => {
  it("envoie ce qui a été fait hors ligne, et dit seulement « hors ligne » pendant la coupure", async () => {
    await signIn();
    await copied();
    await l.request("POST", "/api/auth/login", { username: OWNER.username, password: OWNER.password });
    online = false;
    setDevice(getMeta(laptop.store.realDb, "device_tag")!);
    const paul = (await l.request("POST", "/api/persons", { given: "Paul", surname: "Fictif", sex: "M" })).json.id as string;
    expect(await run()).toMatchObject({ error: "offline", finished: true, state: { pending: expect.any(Number) } });
    online = true;
    expect(await run()).toMatchObject({ error: null, state: { pending: 0 } });
    expect((await onHub("GET", `/api/persons/${paul}`)).status).toBe(200);
  });

  it("recopie un arbre remplacé sur le serveur, sauf si des modifications d'ici seraient perdues", async () => {
    await signIn();
    await copied();
    const replace = () => hub.store.realDb.prepare("UPDATE sync_meta SET value = value || 'x' WHERE key = 'epoch'").run();
    expect(replace().changes).toBe(1);
    expect(await run()).toMatchObject({ error: null, state: { needsCopy: false } });

    await l.request("POST", "/api/auth/login", { username: OWNER.username, password: OWNER.password });
    setDevice(getMeta(laptop.store.realDb, "device_tag")!);
    await l.request("POST", "/api/persons", { given: "Marie", surname: "Fictif", sex: "F" });
    replace();
    const kept = await run();
    expect(kept.error).toBe("server_replaced");
    expect(kept.state.pending).toBeGreaterThan(0);
  });
});

describe("choix du mode et passage du serveur à la copie", () => {
  it("lit le choix écrit par l'installateur", () => {
    const file = path.join(laptop.dir, "mode.txt");
    expect(readMode(file)).toBeNull();
    writeFileSync(file, "server\r\n");
    expect(readMode(file)).toBe("server");
    writeFileSync(file, "autre");
    expect(readMode(file)).toBeNull();
  });

  it("comprend l'adresse comme on la tape, et retrouve l'arbre montré par la fenêtre", () => {
    expect(serverAddress(" genealogie.example.org/ ")).toBe("https://genealogie.example.org");
    expect(serverAddress("http://192.168.1.20:8484/arbres/cousins/#/x")).toBe("http://192.168.1.20:8484/arbres/cousins");
    expect(serverAddress("")).toBeNull();
    const trees = [{ path: "/", server: URL_ }, { path: "/arbres/b/", server: `${URL_}/arbres/cousins` }];
    expect(treeAt(trees, `${URL_}/`)).toBe(trees[0]);
    expect(treeAt(trees, `${URL_}/arbres/cousins/`)).toBe(trees[1]);
    expect(treeAt(trees, `${URL_}/arbres/inconnu/`)).toBeUndefined();
  });

  it("ne reconnaît que Stemma84 à l'adresse donnée", async () => {
    const reply = (ok: boolean, body: unknown) => async () => ({ ok, json: async () => body });
    expect(await answers(reply(true, { status: "ok" }), URL_)).toBe(true);
    expect(await answers(reply(true, {}), URL_)).toBe(false);
    expect(await answers(async () => Promise.reject(new Error("coupé")), URL_)).toBe(false);
  });

  it("propose la copie après deux essais manqués, le serveur à son retour, et une seule fois", () => {
    const at = (where: string, isOnline: boolean, misses = 0, quiet = false) => nextStep({ where, online: isOnline, misses, quiet });
    expect(at("server", true)).toBe("exchange");
    expect(at("server", false, 1)).toBeNull();
    expect(at("server", false, 2)).toBe("offer-copy");
    expect(at("server", false, 3, true)).toBeNull();
    expect(at("copy", false, 5)).toBeNull();
    expect(at("copy", true)).toBe("offer-server");
    expect(at("copy", true, 0, true)).toBeNull();
  });
});
