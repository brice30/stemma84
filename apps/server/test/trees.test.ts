// Plusieurs arbres sur le même serveur : séparation, compte du propriétaire,
// adresses, suppression et remise. Données fictives. Le serveur écoute vraiment
// (port libre) : c'est lui qui remet chaque requête à l'arbre de son adresse.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";
import { deviceOf, setDevice } from "../src/tree/write.ts";
import { TreeHost } from "../src/trees/host.ts";
import { routeToTree, slugOf, validTreeId } from "../src/trees/paths.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const NEW_PASSWORD = "autre phrase bien longue";

let dir: string;
let host: TreeHost;
let origin: string;

async function start() {
  host = await TreeHost.start(loadConfig({ STEMMA_DATA_DIR: dir }));
  await host.main.app.listen({ port: 0, host: "127.0.0.1" });
  origin = `http://127.0.0.1:${(host.main.app.server.address() as AddressInfo).port}`;
  host.started();
}

/** Un navigateur : garde les cookies de chaque arbre, et le jeton CSRF. */
function visitor() {
  const cookies = new Map<string, string>();
  let csrf = "";
  return {
    cookies,
    async request(method: string, url: string, body?: unknown) {
      const headers: Record<string, string> = { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; ") };
      if (method !== "GET") headers["x-csrf-token"] = csrf;
      if (body !== undefined) headers["content-type"] = "application/json";
      const response = await fetch(origin + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
      for (const cookie of response.headers.getSetCookie()) {
        const [name, value] = cookie.split(";")[0]!.split("=") as [string, string];
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
      const json = response.headers.get("content-type")?.includes("json") ? await response.json() : null;
      if (json?.csrfToken) csrf = json.csrfToken;
      return { status: response.status, json, headers: response.headers };
    },
  };
}
let me: ReturnType<typeof visitor>;
const names = async (v: ReturnType<typeof visitor>) => (await v.request("GET", "/api/trees")).json.trees.map((t: { id: string }) => t.id);
const create = async (name: string) => {
  const { status, json } = await me.request("POST", "/api/trees", { name });
  expect(status).toBe(200);
  expect((await me.request("POST", `/api/trees/${json.id}/open`, {})).json.path).toBe(json.path);
  return json as { id: string; path: string };
};
const person = (surname: string) => ({ sex: "M", surname, given: "Paul" });

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "stemma84-trees-"));
  await start();
  me = visitor();
  await me.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => {
  await host.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe("adresses des arbres", () => {
  it("retrouve l'arbre et retire son chemin", () => {
    expect(routeToTree("/api/persons?q=a")).toBeNull();
    expect(routeToTree("/arbres/cousins/api/persons?q=a")).toEqual({ id: "cousins", url: "/api/persons?q=a" });
    expect(routeToTree("/arbres/cousins")).toEqual({ id: "cousins", url: "/" });
    expect(routeToTree("/arbres/cousins?x=1")).toEqual({ id: "cousins", url: "/?x=1" });
    expect(routeToTree("/arbres/../api")).toBeNull();
    expect(routeToTree("/.well-known/oauth-authorization-server/arbres/cousins")).toEqual({ id: "cousins", url: "/.well-known/oauth-authorization-server" });
    expect(routeToTree("/.well-known/oauth-protected-resource/arbres/cousins/api/mcp")).toEqual({ id: "cousins", url: "/.well-known/oauth-protected-resource/api/mcp" });
  });
  it("fait un identifiant d'un nom", () => {
    expect(slugOf("Famille de Zoé & Cœur")).toBe("famille-de-zoe-coeur");
    expect(slugOf("家族")).toBe("arbre");
    expect(validTreeId(slugOf("x".repeat(31) + " y"))).toBe(true);
    for (const bad of ["", "..", "A", "a/b", "-a", "a-", "@eaDir"]) expect(validTreeId(bad)).toBe(false);
  });
});

describe("arbres indépendants", () => {
  it("sépare les personnes, les fichiers, les sauvegardes et les réglages", async () => {
    const root = (await me.request("POST", "/api/persons", person("DUPONT"))).json.id;
    await me.request("PUT", "/api/preferences", { general: { rootPersonId: root }, display: { nameOrder: "given_surname" } });
    const { id, path: at } = await create("Cousins d'exemple");
    expect(at).toBe("/arbres/cousins-d-exemple/");
    expect((await me.request("GET", `${at}api/persons`)).json.total ?? 0).toBe(0);
    expect((await me.request("POST", `${at}api/persons`, person("FICTIF"))).status).toBe(200);
    expect((await me.request("GET", `${at}api/persons/${root}`)).status).toBe(404);
    const count = (tree = host.main) => Number(tree.store.realDb.prepare("SELECT COUNT(*) AS n FROM persons").get()!.n);
    expect([count(), count(host.tree(id))]).toEqual([1, 1]);
    // Les réglages d'affichage sont repris, pas l'individu principal.
    const preferences = (await me.request("GET", `${at}api/preferences`)).json;
    expect(preferences.display.nameOrder).toBe("given_surname");
    expect(preferences.general.rootPersonId).toBeNull();
    const config = host.tree(id)!.config;
    expect(config.mediaDir).toBe(path.join(dir, "arbres", id, "media"));
    await me.request("POST", `${at}api/backups`, {});
    expect(existsSync(path.join(dir, "backups", "arbres", id, "snapshots"))).toBe(true);
    expect(host.main.backups.list().length).toBe(0);
    expect(host.tree(id)!.backups.list().length).toBe(1);
  });

  it("garde ses arbres et leurs noms après un redémarrage, même si l'un ne s'ouvre pas", async () => {
    const { id } = await create("Cousins");
    const other = await create("Voisins");
    await me.request("PATCH", "/api/trees/principal", { name: "Ma famille" });
    await me.request("PATCH", `/api/trees/${id}`, { name: "Cousins du Sud" });
    await host.close();
    for (const end of ["", "-wal", "-shm"]) rmSync(path.join(dir, "arbres", other.id, `stemma84.db${end}`), { force: true });
    writeFileSync(path.join(dir, "arbres", other.id, "stemma84.db"), "ceci n'est pas une base".repeat(100));
    mkdirSync(path.join(dir, "arbres", "@eaDir"));
    await start();
    const { trees } = (await me.request("GET", "/api/trees")).json;
    expect(trees.map((t: { name: string; broken: boolean }) => [t.name, t.broken])).toEqual([["Ma famille", false], ["Cousins du Sud", false], ["Voisins", true]]);
    expect((await me.request("GET", `/arbres/${id}/api/persons`)).status).toBe(200);
  });

  it("refuse un nom vide ou déjà pris, et une adresse inconnue", async () => {
    await create("Cousins");
    expect((await me.request("POST", "/api/trees", { name: " " })).json.error).toBe("tree_name_required");
    expect((await me.request("POST", "/api/trees", { name: "cousins" })).json.error).toBe("tree_name_taken");
    expect((await me.request("GET", "/arbres/inconnu/api/persons")).json.error).toBe("tree_not_found");
    const page = await me.request("GET", "/arbres/inconnu/");
    expect([page.status, page.headers.get("location")]).toEqual([302, "/"]);
  });

  it("annonce au connecteur de l'IA l'adresse de l'arbre", async () => {
    const { path: at } = await create("Cousins");
    const base = `${origin}/arbres/cousins`;
    const refused = await me.request("POST", `${at}api/mcp`, {});
    expect(refused.headers.get("www-authenticate")).toContain(`${base}/.well-known/oauth-protected-resource/api/mcp`);
    for (const url of [`${at}.well-known/oauth-protected-resource/api/mcp`, "/.well-known/oauth-protected-resource/arbres/cousins/api/mcp"])
      expect((await me.request("GET", url)).json).toMatchObject({ resource: `${base}/api/mcp`, authorization_servers: [base] });
    expect((await me.request("GET", "/.well-known/oauth-authorization-server/arbres/cousins")).json).toMatchObject({ issuer: base, token_endpoint: `${base}/oauth/token` });
  });

  it("donne à chaque arbre son nom d'appareil pour la synchronisation", async () => {
    const { id } = await create("Cousins");
    setDevice("desktop-exemple", host.tree(id)!.store.realDb);
    expect([deviceOf(host.main.store.realDb), deviceOf(host.tree(id)!.store.realDb)]).toEqual(["server", "desktop-exemple"]);
  });
});

describe("comptes", () => {
  it("garde le même mot de passe partout pour le propriétaire", async () => {
    const { path: at } = await create("Cousins");
    const other = visitor();
    expect((await other.request("POST", `${at}api/auth/login`, OWNER)).status).toBe(200);
    expect((await me.request("POST", `${at}api/auth/password`, { currentPassword: OWNER.password, newPassword: NEW_PASSWORD })).status).toBe(200);
    // L'autre appareil est déconnecté ; le nouveau mot de passe vaut dans le premier arbre aussi.
    expect((await other.request("GET", `${at}api/persons`)).status).toBe(401);
    expect((await other.request("POST", "/api/auth/login", OWNER)).status).toBe(401);
    expect((await other.request("POST", "/api/auth/login", { ...OWNER, password: NEW_PASSWORD })).status).toBe(200);
    expect((await me.request("GET", "/api/persons")).status).toBe(200);
  });

  it("coupe l'IA et les portables dans tous ses arbres, à sa demande", async () => {
    const { id, path: at } = await create("Cousins");
    for (const url of ["/api/tokens", `${at}api/tokens`]) expect((await me.request("POST", url, { name: "IA", scope: "read" })).status).toBe(200);
    const open = () => [host.main, host.tree(id)!].map((tree) => Number(tree.store.realDb.prepare("SELECT count(*) AS n FROM api_tokens WHERE revoked_at IS NULL").get()!.n));
    expect(open()).toEqual([1, 1]);
    expect((await me.request("POST", `${at}api/auth/password`, { currentPassword: OWNER.password, newPassword: NEW_PASSWORD, cutAccess: true })).status).toBe(200);
    expect(open()).toEqual([0, 0]);
  });

  it("change le mot de passe oublié dans tous les arbres, et déconnecte partout", async () => {
    const { path: at } = await create("Cousins");
    const { key } = (await me.request("POST", `${at}api/auth/reset-key`, { password: OWNER.password })).json;
    expect((await me.request("GET", `${at}api/persons`)).status).toBe(200);
    // La clé créée dans un arbre vaut dans l'autre.
    expect((await visitor().request("POST", "/api/auth/reset", { username: "Proprietaire", key, password: NEW_PASSWORD })).status).toBe(200);
    expect((await me.request("GET", "/api/persons")).status).toBe(401);
    expect((await me.request("GET", `${at}api/persons`)).status).toBe(401);
    expect((await visitor().request("POST", `${at}api/auth/reset`, { username: OWNER.username, key, password: NEW_PASSWORD })).status).toBe(401);
    expect((await visitor().request("POST", `${at}api/auth/login`, { ...OWNER, password: NEW_PASSWORD })).status).toBe(200);
  });

  it("déconnecte de tous les arbres à la fois", async () => {
    const { path: at } = await create("Cousins");
    expect((await me.request("GET", `${at}api/persons`)).status).toBe(200);
    await me.request("POST", "/api/auth/logout", {});
    expect((await me.request("GET", `${at}api/persons`)).status).toBe(401);
  });

  it("ne montre à un autre compte que son arbre, et ne lui laisse rien gérer", async () => {
    const { id, path: at } = await create("Cousins");
    const { password } = (await me.request("POST", `${at}api/accounts`, { username: "cousine", displayName: "Cousine", role: "editor" })).json;
    const cousin = visitor();
    await cousin.request("POST", `${at}api/auth/login`, { username: "cousine", password });
    await cousin.request("POST", `${at}api/auth/password`, { currentPassword: password, newPassword: NEW_PASSWORD });
    const seen = (await cousin.request("GET", `${at}api/trees`)).json;
    expect(seen).toMatchObject({ current: id, canManage: false, removed: [] });
    expect(seen.trees.map((t: { id: string; persons: null }) => [t.id, t.persons])).toEqual([[id, null]]);
    expect((await cousin.request("GET", "/api/persons")).status).toBe(401);
    expect((await cousin.request("POST", "/api/auth/login", { username: "cousine", password: NEW_PASSWORD })).status).toBe(401);
    expect((await cousin.request("POST", `${at}api/trees`, { name: "Pirate" })).status).toBe(403);
    expect((await cousin.request("POST", `${at}api/trees/principal/open`, {})).status).toBe(404);
    expect((await cousin.request("DELETE", `${at}api/trees/${id}`, { confirm: "Cousins" })).status).toBe(403);
  });

  it("refuse les arbres à un jeton de l'IA", async () => {
    const { token } = (await me.request("POST", "/api/tokens", { name: "essai", scope: "propose" })).json;
    const response = await fetch(`${origin}/api/trees`, { headers: { authorization: `Bearer ${token}` } });
    expect(response.status).toBe(403);
  });
});

describe("supprimer et remettre", () => {
  it("met l'arbre de côté, le remet, puis l'efface", async () => {
    const { id, path: at } = await create("Cousins");
    await me.request("POST", `${at}api/persons`, person("FICTIF"));
    expect((await me.request("DELETE", "/api/trees/principal", { confirm: "" })).json.error).toBe("tree_current");
    expect((await me.request("DELETE", `${at}api/trees/principal`, { confirm: "" })).json.error).toBe("tree_main");
    expect((await me.request("DELETE", `/api/trees/${id}`, { confirm: "non" })).json.error).toBe("tree_confirm");
    expect((await me.request("DELETE", `/api/trees/${id}`, { confirm: "cousins" })).status).toBe(200);
    expect(await names(me)).toEqual(["principal"]);
    expect((await me.request("GET", `${at}api/persons`)).status).toBe(404);
    expect(existsSync(path.join(dir, "arbres-supprimes", id, "stemma84.db"))).toBe(true);

    // Un nouvel arbre du même nom prend une autre adresse, et empêche de remettre l'ancien.
    const again = await create("Cousins");
    expect(again.id).toBe("cousins-2");
    expect((await me.request("POST", `/api/trees/removed/${id}/restore`, {})).json.error).toBe("tree_name_taken");
    await me.request("PATCH", `/api/trees/${again.id}`, { name: "Autres cousins" });
    expect((await me.request("POST", `/api/trees/removed/${id}/restore`, {})).status).toBe(200);
    expect((await me.request("GET", `${at}api/persons`)).status).toBe(200);
    expect(host.tree(id)!.store.realDb.prepare("SELECT COUNT(*) AS n FROM persons").get()!.n).toBe(1);

    await me.request("DELETE", `/api/trees/${id}`, { confirm: "Cousins" });
    expect((await me.request("DELETE", `/api/trees/removed/${id}`, { confirm: "" })).json.error).toBe("tree_confirm");
    expect((await me.request("DELETE", `/api/trees/removed/${id}`, { confirm: "Cousins" })).status).toBe(200);
    expect(existsSync(path.join(dir, "arbres-supprimes", id))).toBe(false);
    expect((await me.request("GET", "/api/trees")).json.removed).toEqual([]);
  });
});
