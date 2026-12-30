// « Je sais quelque chose » : messages de la famille par lien de partage. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "../src/routes/contributions.ts";
import { browser, testServer } from "./helpers.ts";

const PASSWORD = "cheval agrafe batterie";
let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let jean: string;
let secret: string;
const post = async (url: string, body: object) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};
async function visitor(body: object = { contributes: true }) {
  const link = await post("/api/accounts/links", { label: "Cousinade", days: 30, ...body });
  const v = browser(t.app);
  expect((await v.request("POST", "/api/auth/link", { token: link.token })).status).toBe(200);
  return { v, id: link.id as string };
}
const message = (more: object = {}) => ({ personId: jean, topic: "add", message: "Il était meunier.\nMa mère le disait.", sender: "Tante Fictive", contact: "tante@example.org", ...more });
const list = async () => (await owner.request("GET", "/api/contributions")).json;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: PASSWORD });
  jean = (await post("/api/persons", { given: "Jean", surname: "Exemple", sex: "M" })).id;
  secret = (await post("/api/persons", { given: "Rose", surname: "Cachée", sex: "F" })).id;
  await post("/api/events", { personId: jean, type: "BIRT", date: "1790" });
  await post("/api/events", { personId: secret, type: "BIRT", date: "1792" });
  await owner.request("PATCH", `/api/persons/${secret}`, { isPrivate: true });
});
afterEach(async () => t.close());

describe("messages de la famille", () => {
  it("reste fermé tant que le propriétaire ne l'a pas permis, et n'ouvre rien d'autre", async () => {
    const { v, id } = await visitor({});
    expect((await v.request("GET", "/api/auth/status")).json.user.contributes).toBe(false);
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(403);
    expect((await owner.request("PATCH", `/api/accounts/${id}`, { contributes: "oui" })).status).toBe(400);
    expect((await owner.request("PATCH", `/api/accounts/${id}`, { contributes: true })).status).toBe(200);
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(200);
    const mine = (await list())[0].id;
    for (const [method, url] of [["GET", "/api/contributions"], ["GET", "/api/contributions/count"], ["POST", `/api/contributions/${mine}/accept`], ["POST", `/api/contributions/${mine}/refuse`], ["POST", `/api/contributions/${mine}/reopen`], ["DELETE", `/api/contributions/${mine}`], ["POST", "/api/notes"], ["PATCH", `/api/persons/${jean}`]] as const)
      expect((await v.request(method, url, method === "GET" ? undefined : { as: "note", personId: jean, text: "x" })).status, `${method} ${url}`).toBe(403);
    // Permission retirée, puis lien suspendu : effet immédiat.
    await owner.request("PATCH", `/api/accounts/${id}`, { contributes: false });
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(403);
    await owner.request("PATCH", `/api/accounts/${id}`, { contributes: true, disabled: true });
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(401);
    expect((await browser(t.app).request("POST", "/api/contributions", message())).status).toBe(401);
    expect(await list()).toHaveLength(1);
  });

  it("exige le jeton anti-falsification et du JSON", async () => {
    const link = await post("/api/accounts/links", { label: "Lien", contributes: true });
    const opened = await t.app.inject({ method: "POST", url: "/api/auth/link", payload: { token: link.token } });
    const cookie = String(opened.headers["set-cookie"]).split(";")[0]!;
    const send = (headers: object, payload: object | string) => t.app.inject({ method: "POST", url: "/api/contributions", headers: { cookie, ...headers }, payload });
    expect((await send({}, message())).statusCode).toBe(403);
    expect((await send({ "x-csrf-token": opened.json().csrfToken, "content-type": "text/plain" }, "x")).statusCode).toBe(415);
    expect((await send({ "x-csrf-token": opened.json().csrfToken }, message())).statusCode).toBe(200);
    expect((await send({ "x-csrf-token": opened.json().csrfToken }, message({ message: "x".repeat(40_000) }))).statusCode).toBe(413);
  });

  it("vérifie le message et ne trahit pas une fiche masquée", async () => {
    const { v } = await visitor();
    const refused = async (more: object) => {
      const r = await v.request("POST", "/api/contributions", message(more));
      return [r.status, r.json.error];
    };
    expect(await refused({ message: " \n " })).toEqual([422, "message_required"]);
    expect(await refused({ message: "x".repeat(4001) })).toEqual([422, "message_too_long"]);
    expect(await refused({ sender: "" })).toEqual([422, "sender_required"]);
    expect(await refused({ topic: "roman" })).toEqual([422, "invalid"]);
    expect(await refused({ personId: secret })).toEqual(await refused({ personId: "inconnue" }));
    expect(await list()).toEqual([]);
    // Caractères invisibles et de sens d'écriture : retirés.
    expect((await v.request("POST", "/api/contributions", message({ sender: "Tan\u202ete\nFictive", message: "a\u0000b\u200bc\r\nd", contact: "" }))).status).toBe(200);
    expect((await list())[0]).toMatchObject({ sender: "Tante Fictive", message: "abc\nd", contact: null, via: "Cousinade", person: { id: jean, name: "EXEMPLE Jean" }, status: "pending" });
  });

  it("limite le nombre de messages, par adresse et par lien", async () => {
    const { v, id } = await visitor();
    for (let i = 0; i < LIMITS.perAddressHour; i++) expect((await v.request("POST", "/api/contributions", message())).status).toBe(200);
    const more = await v.request("POST", "/api/contributions", message());
    expect([more.status, more.json.error]).toEqual([429, "too_many_messages"]);
    expect(await list()).toHaveLength(LIMITS.perAddressHour);
    // Effacer les messages ne rouvre pas aussitôt la porte.
    for (const c of await list()) await owner.request("DELETE", `/api/contributions/${c.id}`);
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(429);
    expect(t.store.db.prepare("SELECT COUNT(*) AS n FROM contributions WHERE user_id = ?").get(id)!.n).toBe(0);
  });

  it("limite aussi l'ensemble des messages en attente", async () => {
    const { v, id } = await visitor();
    const add = t.store.db.prepare("INSERT INTO contributions (id, user_id, via, topic, message, sender, created_at) VALUES (?, ?, 'x', 'add', 'x', 'x', ?)");
    for (let i = 0; i < LIMITS.perAccessDay; i++) add.run(`j${i}`, id, new Date().toISOString());
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(429);
    t.store.db.exec("DELETE FROM contributions");
    for (let i = 0; i < LIMITS.pending; i++) add.run(`v${i}`, "autre", "2020-01-01T00:00:00.000Z");
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(429);
    await owner.request("DELETE", "/api/contributions/v0");
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(200);
  });

  it("se garde en note privée ou en recherche, une seule fois", async () => {
    const { v } = await visitor();
    await v.request("POST", "/api/contributions", message());
    await v.request("POST", "/api/contributions", message({ personId: undefined, message: "Sur la famille" }));
    expect((await owner.request("GET", "/api/contributions/count")).json).toEqual({ pending: 2 });
    const [general, about] = await list().then((l) => [l.find((c: { person: unknown }) => !c.person), l.find((c: { person: unknown }) => c.person)]);
    await post(`/api/contributions/${about.id}/accept`, { as: "note", text: "Meunier, d'après sa petite-fille.", title: "Message" });
    const record = (await owner.request("GET", `/api/persons/${jean}`)).json;
    expect(record.notes).toEqual([expect.objectContaining({ title: "Message", text: "Meunier, d'après sa petite-fille." })]);
    expect(t.store.db.prepare("SELECT is_private AS p FROM notes WHERE person_id = ?").get(jean)!.p).toBe(1);
    expect(JSON.stringify((await v.request("GET", `/api/persons/${jean}`)).json)).not.toContain("Meunier");
    expect((await owner.request("POST", `/api/contributions/${about.id}/accept`, { as: "none" })).json.error).toBe("message_decided");

    expect((await owner.request("POST", `/api/contributions/${general.id}/accept`, { as: "research", text: "x" })).json.error).toBe("person_required");
    await post(`/api/contributions/${general.id}/accept`, { as: "research", personId: jean, text: "Vérifier le métier", title: "Tante" });
    expect((await owner.request("GET", "/api/research")).json.find((r: { notes: string }) => r.notes === "Vérifier le métier")).toMatchObject({ origin: "Tante", status: "todo" });
    expect((await owner.request("GET", "/api/contributions/count")).json).toEqual({ pending: 0 });
    // La recherche porte le nom de l'expéditeur : invisible des liens de partage, jusqu'à ce qu'on la rende publique.
    const seen = async () => [JSON.stringify((await v.request("GET", "/api/research")).json), JSON.stringify((await v.request("GET", `/api/persons/${jean}`)).json)].map((x) => x.includes("Vérifier le métier"));
    expect(await seen()).toEqual([false, false]);
    const gedcom = async (more: string) => String((await owner.request("GET", `/api/gedcom/export?${more}`)).response.body);
    expect(await gedcom("")).toContain("Vérifier le métier");
    expect(await gedcom("private=without")).not.toContain("Vérifier le métier");
    const task = (await owner.request("GET", "/api/research")).json.find((r: { notes: string }) => r.notes === "Vérifier le métier");
    expect(task.isPrivate).toBe(true);
    // Remis à lire : pas de seconde recherche tant que la première existe.
    await post(`/api/contributions/${general.id}/reopen`, {});
    expect((await list()).find((c: { id: string }) => c.id === general.id)).toMatchObject({ status: "pending", kept: "research" });
    expect((await owner.request("POST", `/api/contributions/${general.id}/accept`, { as: "note", personId: jean, text: "x" })).json.error).toBe("message_kept");
    await owner.request("PATCH", `/api/research/${task.id}`, { isPrivate: false });
    expect(await seen()).toEqual([true, true]);
    await owner.request("DELETE", `/api/research/${task.id}`);
    await post(`/api/contributions/${general.id}/accept`, { as: "note", personId: jean, text: "Vérifié" });
    // Refusé, remis à lire, effacé.
    await post(`/api/contributions/${general.id}/reopen`, {});
    await post(`/api/contributions/${general.id}/refuse`, {});
    expect((await list()).find((c: { id: string }) => c.id === general.id)).toMatchObject({ status: "refused", result: null });
    expect((await owner.request("DELETE", `/api/contributions/${general.id}`)).status).toBe(200);
    expect(await list()).toHaveLength(1);
  });

  it("n'est lu ni par l'IA, ni par un éditeur, ni dans la copie des lecteurs", async () => {
    const { v } = await visitor();
    await v.request("POST", "/api/contributions", message());
    const { token } = await post("/api/tokens", { name: "IA", scope: "propose" });
    const ai = (method: "GET" | "POST", url: string) => t.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(method === "POST" ? { payload: message() } : {}) });
    expect((await ai("GET", "/api/contributions")).statusCode).toBe(403);
    expect((await ai("POST", "/api/contributions")).statusCode).toBe(403);
    const account = await post("/api/accounts", { username: "editeur", displayName: "Éditeur", role: "editor", contributes: true });
    const editor = browser(t.app);
    await editor.request("POST", "/api/auth/login", { username: "editeur", password: account.password });
    await editor.request("POST", "/api/auth/password", { currentPassword: account.password, newPassword: `${PASSWORD} deux` });
    expect((await editor.request("GET", "/api/auth/status")).json.user.contributes).toBe(false);
    expect((await editor.request("GET", "/api/contributions")).status).toBe(403);
    const { readerDatabase } = await import("../src/privacy/reader-view.ts");
    expect(readerDatabase(t.store.realDb).prepare("SELECT COUNT(*) AS n FROM contributions").get()!.n).toBe(0);
    const { SYNC_TABLES } = await import("../src/sync/common.ts");
    expect(SYNC_TABLES).not.toContain("contributions");
  });

  it("marche pour un lien limité à une branche, sur ses fiches seulement", async () => {
    const other = (await post("/api/persons", { given: "Luc", surname: "Ailleurs", sex: "M" })).id;
    await post("/api/events", { personId: other, type: "BIRT", date: "1791" });
    const { v } = await visitor({ contributes: true, branch: { personId: jean, kind: "descendants" } });
    expect((await v.request("POST", "/api/contributions", message())).status).toBe(200);
    expect((await v.request("POST", "/api/contributions", message({ personId: other }))).status).toBe(404);
  });

  it("suit la fiche fusionnée, l'annulation, et survit au lien et à la fiche supprimés", async () => {
    const { v, id } = await visitor();
    const twin = (await post("/api/persons", { given: "Jean", surname: "Exemple", sex: "M" })).id;
    await post("/api/events", { personId: twin, type: "BAPM", date: "1790" });
    expect((await v.request("POST", "/api/contributions", message({ personId: twin }))).status).toBe(200);
    const compared = (await owner.request("GET", `/api/persons/${jean}/merge/${twin}`)).json;
    await post(`/api/persons/${jean}/merge/${twin}`, { choices: Object.fromEntries(compared.details.map((x: { key: string }) => [x.key, "a"])), confirm: true });
    expect((await list())[0].person.id).toBe(jean);
    const last = (await owner.request("GET", "/api/revisions")).json.revisions[0];
    await post(`/api/revisions/${last.id}/undo`, {});
    expect((await list())[0].person.id).toBe(twin);
    await owner.request("DELETE", `/api/accounts/${id}`);
    await owner.request("DELETE", `/api/persons/${twin}`);
    expect((await list())[0]).toMatchObject({ person: null, personLabel: "EXEMPLE Jean", via: "Cousinade" });
  });
});
