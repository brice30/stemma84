// Journal des recherches de l'IA : elle l'écrit et le relit, l'arbre dit ce qui est nouveau. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const PASSWORD = "cheval agrafe batterie";
let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let jean: string;
const post = async (url: string, body: object) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: PASSWORD });
  jean = (await post("/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).id;
  await post("/api/events", { personId: jean, type: "DEAT", date: "1860" });
});
afterEach(async () => t.close());

const ai = async (scope: "read" | "propose", who = owner) => {
  const { token } = (await who.request("POST", "/api/tokens", { name: `IA ${scope}`, scope })).json;
  const send = async (method: "GET" | "POST" | "DELETE", url: string, payload?: object) => {
    const r = await t.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload ? { payload } : {}) });
    return { status: r.statusCode, json: r.json() };
  };
  /** Un outil du serveur MCP ; `null` : il n'existe pas pour ce jeton. */
  const tool = async (name: string, args: object) => {
    const r = await t.app.inject({
      method: "POST", url: "/api/mcp",
      headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream", "content-type": "application/json" },
      payload: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
    });
    const { result } = r.json();
    return result && !result.isError ? JSON.parse(result.content[0].text) : null;
  };
  return { send, tool };
};
const SEARCH = { lookedFor: "Naissance de Jean FICTIF, vers 1790", searchedIn: "Saint-Fictif, baptêmes 1785-1795", result: "nothing", terms: "FICTIF, FICTIFS", summary: "Registre 1792 absent" };
const wait = () => new Promise((r) => setTimeout(r, 5));
const news = async () => {
  const [s] = (await owner.request("GET", `/api/ai-searches?personId=${jean}`)).json.searches;
  return s.news as { total: number; items: { kind: string; added: boolean; person: string | null; label: string | null }[] };
};

describe("journal des recherches de l'IA", () => {
  it("s'écrit et se relit par les outils de l'IA, et se voit sur la fiche", async () => {
    const { tool } = await ai("propose");
    expect((await tool("get_person", { id: jean })).aiSearches).toBeUndefined();
    expect(await tool("log_ai_search", { ...SEARCH, personId: jean })).toEqual({ id: expect.any(String) });
    await tool("log_ai_search", { lookedFor: "Le nom FICTIF en Lozère", searchedIn: "Gallica", result: "partial" });
    const all = await tool("list_ai_searches", {});
    expect(all.total).toBe(2);
    expect(all.searches[0]).toMatchObject({ person: null, news: null, result: "partial" });
    const mine = await tool("list_ai_searches", { personId: jean });
    expect(mine.searches).toEqual([expect.objectContaining({ ...SEARCH, person: { id: jean, name: "FICTIF Jean" }, by: "IA propose", news: { total: 0, items: [] } })]);
    expect((await tool("list_ai_searches", { query: "lozere" })).total).toBe(1);
    expect((await tool("get_person", { id: jean })).aiSearches).toMatchObject({ total: 1, recent: [{ lookedFor: SEARCH.lookedFor, result: "nothing", newsSince: 0 }] });
    // Rien n'est entré dans l'arbre ni dans l'historique.
    expect((await owner.request("GET", "/api/revisions")).json.revisions.some((r: object) => JSON.stringify(r).includes("ai_searches"))).toBe(false);
  });

  it("dit ce que l'arbre a appris depuis, sur la personne et ses proches seulement", async () => {
    const { send } = await ai("propose");
    const other = (await post("/api/persons", { given: "Luc", surname: "Ailleurs", sex: "M" })).id;
    await wait();
    await send("POST", "/api/ai-searches", { ...SEARCH, personId: jean });
    await wait();
    await post("/api/events", { personId: other, type: "DEAT", date: "1850" });
    expect(await news()).toEqual({ total: 0, items: [] });
    // Un père, son mariage, un acte, une note : tout cela est nouveau.
    const { personId: father } = await post(`/api/persons/${jean}/relatives`, { relation: "father", newPerson: { given: "Paul", surname: "Fictif" } });
    expect((await news()).items.filter((n) => n.kind === "relative")).toEqual([expect.objectContaining({ added: true, person: "FICTIF Paul" })]);
    const { id: burial } = await post("/api/events", { personId: father, type: "BURI", date: "1801" });
    await post("/api/citations", { eventId: burial, newSource: { title: "Sépulture de Paul", kind: "parish" } });
    const found = (await news()).items;
    expect(found).toContainEqual(expect.objectContaining({ kind: "event", added: true, person: "FICTIF Paul", label: "BURI" }));
    expect(found).toContainEqual(expect.objectContaining({ kind: "source", added: true }));
    // Une date corrigée compte comme un changement, pas comme un ajout.
    const death = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "DEAT").id;
    await owner.request("PATCH", `/api/events/${death}`, { date: "3 mars 1861" });
    expect((await news()).items).toContainEqual(expect.objectContaining({ kind: "event", added: false, label: "DEAT" }));
    // La recherche refaite repart de zéro.
    await wait();
    await send("POST", "/api/ai-searches", { ...SEARCH, personId: jean, whyAgain: "Le père est connu" });
    expect(await news()).toEqual({ total: 0, items: [] });
  });

  it("refuse une ligne incomplète, un jeton en lecture seule et l'effacement par l'IA", async () => {
    const { send, tool } = await ai("propose");
    for (const bad of [{ lookedFor: " " }, { searchedIn: undefined }, { result: "bof" }, { url: "javascript:alert(1)" }]) expect((await send("POST", "/api/ai-searches", { ...SEARCH, ...bad })).status).toBe(400);
    expect((await send("POST", "/api/ai-searches", { ...SEARCH, personId: "inconnu" })).status).toBe(404);
    const { id } = await tool("log_ai_search", SEARCH);
    expect((await send("DELETE", `/api/ai-searches/${id}`)).status).toBe(403);
    const reading = await ai("read");
    expect((await reading.send("POST", "/api/ai-searches", SEARCH)).status).toBe(403);
    expect(await reading.tool("log_ai_search", SEARCH)).toBeNull();
    expect((await reading.tool("list_ai_searches", {})).total).toBe(1);
    expect((await owner.request("POST", "/api/ai-searches", SEARCH)).status).toBe(403);
    expect((await owner.request("DELETE", `/api/ai-searches/${id}`, {})).status).toBe(200);
    expect((await reading.tool("list_ai_searches", {})).total).toBe(0);
  });

  it("reste fermé aux lecteurs, et limité à sa propre IA pour un compte d'une branche", async () => {
    const { send } = await ai("propose");
    await send("POST", "/api/ai-searches", { ...SEARCH, personId: jean });
    const other = (await post("/api/persons", { given: "Luc", surname: "Ailleurs", sex: "M" })).id;
    const signIn = async (username: string, more: object) => {
      const { password } = await post("/api/accounts", { username, displayName: username, ...more });
      const b = browser(t.app);
      await b.request("POST", "/api/auth/login", { username, password });
      await b.request("POST", "/api/auth/password", { currentPassword: password, newPassword: `${PASSWORD} deux` });
      return b;
    };
    const reader = await signIn("cousin", { role: "reader" });
    expect((await reader.request("GET", "/api/ai-searches")).status).toBe(403);
    const editor = await signIn("tante", { role: "editor", ai: true, branch: { personId: jean, kind: "descendants" } });
    expect((await editor.request("GET", "/api/ai-searches")).json).toEqual({ total: 0, searches: [] });
    const branchAi = await ai("propose", editor);
    expect((await branchAi.send("POST", "/api/ai-searches", { ...SEARCH, personId: other })).status).toBe(404);
    expect((await branchAi.send("POST", "/api/ai-searches", { ...SEARCH, personId: jean })).status).toBe(200);
    expect((await editor.request("GET", "/api/ai-searches")).json.searches[0].person.id).toBe(jean);
    expect((await owner.request("GET", "/api/ai-searches")).json.total).toBe(2);
  });

  it("suit la fiche fusionnée, et l'annulation", async () => {
    const twin = (await post("/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).id;
    const { send } = await ai("propose");
    await send("POST", "/api/ai-searches", { ...SEARCH, personId: twin });
    const compared = (await owner.request("GET", `/api/persons/${jean}/merge/${twin}`)).json;
    await post(`/api/persons/${jean}/merge/${twin}`, { choices: Object.fromEntries(compared.details.map((x: { key: string }) => [x.key, "a"])), confirm: true });
    const personOf = async () => (await owner.request("GET", "/api/ai-searches")).json.searches[0].person?.id;
    expect(await personOf()).toBe(jean);
    const last = (await owner.request("GET", "/api/revisions")).json.revisions[0];
    await post(`/api/revisions/${last.id}/undo`, {});
    expect(await personOf()).toBe(twin);
  });
});
