// Journal des dépouillements : saisie, contrôles, accès. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const ENTRY = { commune: "Saint-Fictif", departmentCode: "30", acts: ["marriage", "birth", "birth"], yearFrom: 1793, yearTo: 1802, result: "nothing", searchedFor: "DUPONT" };

let t: Awaited<ReturnType<typeof testServer>>;
let b: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  b = browser(t.app);
  await b.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => {
  await t.close();
});

const list = async () => (await b.request("GET", "/api/search-log")).json;

describe("journal des dépouillements", () => {
  it("ajoute, modifie et supprime une ligne", async () => {
    const created = await b.request("POST", "/api/search-log", ENTRY);
    expect(created.status).toBe(200);
    expect(await list()).toMatchObject([{ commune: "Saint-Fictif", acts: ["birth", "marriage"], yearFrom: 1793, yearTo: 1802, result: "nothing", searchedFor: "DUPONT" }]);

    expect((await b.request("PATCH", `/api/search-log/${created.json.id}`, { result: "found" })).status).toBe(200);
    expect((await list())[0].result).toBe("found");

    expect((await b.request("DELETE", `/api/search-log/${created.json.id}`, {})).status).toBe(200);
    expect(await list()).toEqual([]);
  });

  it("reprend la première année quand la dernière manque", async () => {
    await b.request("POST", "/api/search-log", { ...ENTRY, yearTo: undefined });
    expect((await list())[0]).toMatchObject({ yearFrom: 1793, yearTo: 1793 });
  });

  it("refuse une ligne incomplète ou des années à l'envers, sans rien changer", async () => {
    const error = async (body: object) => (await b.request("POST", "/api/search-log", body)).json.error;
    expect(await error({ ...ENTRY, commune: " " })).toBe("commune_required");
    expect(await error({ ...ENTRY, acts: [] })).toBe("acts_required");
    expect(await error({ ...ENTRY, acts: ["bidon"] })).toBe("invalid");
    expect(await error({ ...ENTRY, yearFrom: 93 })).toBe("bad_year");
    expect(await error({ ...ENTRY, yearTo: 1700 })).toBe("bad_years");
    expect(await error({ ...ENTRY, url: "javascript:alert(1)" })).toBe("bad_url");
    expect(await list()).toEqual([]);

    const { id } = (await b.request("POST", "/api/search-log", ENTRY)).json;
    expect((await b.request("PATCH", `/api/search-log/${id}`, { yearFrom: 1850 })).json.error).toBe("bad_years");
    expect((await list())[0].yearFrom).toBe(1793);
  });

  it("n'est ni montré ni ouvert à un lecteur", async () => {
    await b.request("POST", "/api/search-log", ENTRY);
    const { password } = (await b.request("POST", "/api/accounts", { username: "cousin", displayName: "Cousin", role: "reader" })).json;
    const reader = browser(t.app);
    await reader.request("POST", "/api/auth/login", { username: "cousin", password });
    await reader.request("POST", "/api/auth/password", { currentPassword: password, newPassword: "tortue violon marmite" });
    expect((await reader.request("GET", "/api/search-log")).status).toBe(403);
    expect((await reader.request("POST", "/api/search-log", ENTRY)).status).toBe(403);
  });

  it("range une recherche dans le dépôt choisi, sinon aux archives de son département", async () => {
    const personId = (await b.request("POST", "/api/persons", { given: "Jean", surname: "Dupont", sex: "M" })).json.id;
    const ad = (await b.request("POST", "/api/repositories", { name: "AD fictives du Gard", kind: "AD", departmentCode: "30" })).json.id;
    const am = (await b.request("POST", "/api/repositories", { name: "Mairie fictive", kind: "AM" })).json.id;
    const { id } = (await b.request("POST", "/api/research", { personId, eventType: "BIRT", departmentCode: "30", whereToSearch: "Saint-Fictif" })).json;
    const task = async () => (await b.request("GET", "/api/research")).json[0];
    expect(await task()).toMatchObject({ repositoryId: null, repository: { id: ad }, commune: "Saint-Fictif" });

    await b.request("PATCH", `/api/research/${id}`, { repositoryId: am });
    expect(await task()).toMatchObject({ repositoryId: am, repository: { id: am, name: "Mairie fictive" } });
    // Fusionner les dépôts déplace aussi les recherches.
    expect((await b.request("POST", `/api/repositories/${am}/merge`, { into: ad })).status).toBe(200);
    expect((await task()).repositoryId).toBe(ad);
    expect((await b.request("PATCH", `/api/research/${id}`, { repositoryId: "inconnu" })).status).toBe(404);
  });

  it("est nommé dans l'historique", async () => {
    await b.request("POST", "/api/search-log", ENTRY);
    const history = (await b.request("GET", "/api/revisions")).json;
    expect(history.revisions[0].subjects).toEqual([{ table: "search_log", name: "Saint-Fictif 1793-1802" }]);
  });
});
