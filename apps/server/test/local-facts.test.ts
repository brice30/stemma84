// Contexte historique et faits d'histoire locale : lieux, vie de la personne, récit, accès. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let jean: string;
const FLOOD = { title: "Crue du torrent", date: "3 novembre 1840", commune: "Villefictive", departmentCode: "30", source: "Le Petit Exemple" };
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" });
  jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id;
  await owner.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825", placeName: "Villefictive", placeDepartment: "30" });
  await owner.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "1874" });
});
afterEach(async () => t.close());

const titles = (list: { fr: { title: string } }[]) => list.map((f) => f.fr.title);
const life = async (who = owner) => titles((await who.request("GET", `/api/tree/timeline?id=${jean}&history=1`)).json.history);

describe("contexte historique", () => {
  it("suit la vie et les lieux de la personne, et n'est donné que sur demande", async () => {
    const seen = await life();
    expect(seen).toEqual(expect.arrayContaining(["Choléra de 1832", "Phylloxéra", "Guerre franco-prussienne", "Restauration"]));
    expect(seen).not.toContain("Première Guerre mondiale");
    expect(seen).not.toContain("Guerre des Camisards");
    expect(seen).not.toContain("La Savoie et Nice deviennent françaises");
    expect((await owner.request("GET", `/api/tree/timeline?id=${jean}`)).json.history).toBeUndefined();
    expect((await owner.request("GET", "/api/timeline")).json.history).toBeUndefined();
    expect(titles((await owner.request("GET", "/api/timeline?history=1")).json.history)).toEqual(expect.arrayContaining(["Guerre des Camisards", "Première Guerre mondiale"]));
  });

  it("sans décès, va jusqu'à la dernière trace de la famille, ou jusqu'à aujourd'hui", async () => {
    const person = async (given: string, birth: string) => {
      const id = (await owner.request("POST", "/api/persons", { given, surname: "Fictif", sex: "F" })).json.id as string;
      await owner.request("POST", "/api/events", { personId: id, type: "BIRT", date: birth });
      return id;
    };
    const seen = async (id: string) => titles((await owner.request("GET", `/api/tree/timeline?id=${id}&history=1`)).json.history);
    const anne = await person("Anne", "1830");
    expect(await seen(anne)).not.toContain("Choléra de 1853-1854");
    const child = (await owner.request("POST", `/api/persons/${anne}/relatives`, { relation: "child", newPerson: { given: "Rose", surname: "Fictif", sex: "F" } })).json.personId;
    await owner.request("POST", "/api/events", { personId: child, type: "BIRT", date: "1860" });
    expect(await seen(anne)).toContain("Choléra de 1853-1854");
    expect(await seen(anne)).not.toContain("Guerre franco-prussienne");
    expect(await seen(await person("Zoé", "1980"))).toContain("Pièces et billets en euros");
  });

  it("montre un fait local à ceux qui ont vécu là, puis se modifie, se supprime et s'annule", async () => {
    const paul = (await owner.request("POST", "/api/persons", { given: "Paul", surname: "Fictif", sex: "M" })).json.id;
    await owner.request("POST", "/api/events", { personId: paul, type: "BIRT", date: "1820", placeName: "Autreville", placeDepartment: "30" });
    await owner.request("POST", "/api/events", { personId: paul, type: "DEAT", date: "1880" });
    const created = await owner.request("POST", "/api/local-facts", FLOOD);
    expect(created.status, JSON.stringify(created.json)).toBe(200);
    expect(await life()).toContain("Crue du torrent");
    expect(titles((await owner.request("GET", `/api/tree/timeline?id=${paul}&history=1`)).json.history)).not.toContain("Crue du torrent");

    expect((await owner.request("PATCH", `/api/local-facts/${created.json.id}`, { title: "Grande crue", end: "1839" })).json.error).toBe("bad_years");
    expect((await owner.request("PATCH", `/api/local-facts/${created.json.id}`, { title: "Grande crue", commune: "" })).status).toBe(200);
    expect(await life()).toContain("Grande crue");
    expect(titles((await owner.request("GET", `/api/tree/timeline?id=${paul}&history=1`)).json.history)).toContain("Grande crue");
    expect((await owner.request("DELETE", `/api/local-facts/${created.json.id}`, {})).status).toBe(200);
    expect(await life()).not.toContain("Grande crue");
    const revisions = (await owner.request("GET", "/api/revisions")).json;
    expect(JSON.stringify(revisions)).toContain("Grande crue");
  });

  it("refuse un fait sans titre, sans date lisible ou avec un lien dangereux", async () => {
    const error = async (body: object) => (await owner.request("POST", "/api/local-facts", { ...FLOOD, ...body })).json.error;
    expect(await error({ title: " " })).toBe("title_required");
    expect(await error({ date: "un jour" })).toBe("bad_date");
    expect(await error({ url: "javascript:alert(1)" })).toBe("bad_url");
    expect(await error({ end: "1830" })).toBe("bad_years");
  });

  it("cache un fait privé aux lecteurs, qui ne peuvent rien ajouter", async () => {
    await owner.request("POST", "/api/local-facts", FLOOD);
    await owner.request("POST", "/api/local-facts", { ...FLOOD, title: "Affaire de famille", isPrivate: true });
    const { password } = (await owner.request("POST", "/api/accounts", { username: "cousin", displayName: "Cousin", role: "reader" })).json;
    const reader = browser(t.app);
    await reader.request("POST", "/api/auth/login", { username: "cousin", password });
    await reader.request("POST", "/api/auth/password", { currentPassword: password, newPassword: "tortue violon marmite" });
    const seen = await life(reader);
    expect(seen).toContain("Crue du torrent");
    expect(seen).not.toContain("Affaire de famille");
    expect((await reader.request("POST", "/api/local-facts", FLOOD)).status).toBe(403);
  });

  it("met quelques repères dans le récit, avec leur référence, si on les demande", async () => {
    await owner.request("POST", "/api/local-facts", FLOOD);
    const story = async (more: string) => (await owner.request("GET", `/api/story?personId=${jean}&scope=person${more}`)).json;
    const s = await story("&history=1");
    const context = s.chapters[0].sections[0].paragraphs.find((p: { kind: string }) => p.kind === "context").runs.join("");
    expect(context).toMatch(/^Dans ces années-là, avec son âge : Choléra de 1832 \(6 ou 7 ans\) ; .*Crue du torrent, 1840 \(15 ans\)/);
    // Deux grandes inventions au plus s'ajoutent, à leur date.
    expect(context).toContain("Train de voyageurs Paris-Saint-Germain, 1837 (12 ans)");
    expect(context).toContain("Télégraphe électrique ouvert au public, 1851");
    expect(context).not.toContain("Restauration");
    expect(s.history).toContainEqual({ title: "Crue du torrent", years: "1840", source: "Le Petit Exemple" });
    const without = await story("");
    expect(without.history).toEqual([]);
    expect(JSON.stringify(without)).not.toContain("Crue du torrent");
  });
});
