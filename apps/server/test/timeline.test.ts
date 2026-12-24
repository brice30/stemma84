// Frise chronologique de l'arbre : tout, une personne, ses ancêtres, un lieu. Arbre fictif.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => t.close());

describe("frise chronologique", () => {
  it("met les événements datés dans l'ordre, et filtre par personne, lignée ou lieu", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    const father = (await owner.request("POST", `/api/persons/${jean}/relatives`, { relation: "father", newPerson: { given: "Pierre", surname: "Fictif", sex: "M" } })).json.personId as string;
    await owner.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825", placeName: "Villefictive" });
    await owner.request("POST", "/api/events", { personId: father, type: "BIRT", date: "1790" });
    await owner.request("POST", "/api/events", { personId: jean, type: "DEAT" });

    const all = (await owner.request("GET", "/api/timeline")).json;
    expect(all.events.map((e: { type: string; people: { id: string }[] }) => [e.type, e.people[0]!.id])).toEqual([["BIRT", father], ["BIRT", jean]]);
    expect(all.events[1]).toMatchObject({ dateText: expect.stringContaining("1825"), place: expect.stringContaining("Villefictive") });

    expect((await owner.request("GET", `/api/timeline?person=${jean}`)).json.events).toHaveLength(1);
    expect((await owner.request("GET", `/api/timeline?person=${jean}&scope=ancestors`)).json.events).toHaveLength(2);
    expect((await owner.request("GET", `/api/timeline?person=${father}&scope=descendants`)).json.events).toHaveLength(2);
    const place = all.events[1].placeId as string;
    expect((await owner.request("GET", `/api/timeline?place=${place}`)).json.events).toHaveLength(1);
    expect((await owner.request("GET", "/api/timeline?person=inconnu")).status).toBe(404);
  });

  it("place les articles de presse à la date du numéro, pour les personnes qu'ils citent", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    const marie = (await owner.request("POST", "/api/persons", { given: "Marie", surname: "Exemple", sex: "F" })).json.id as string;
    await owner.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "1880" });
    const article = (
      await owner.request("POST", "/api/sources", { title: "Avis de décès", kind: "press", document: "Le Petit Exemple", documentDate: "14/07/1934", articleGenre: "death", page: "3", pressColumn: "2" })
    ).json.id as string;
    await owner.request("POST", "/api/citations", { personId: jean, sourceId: article, note: "le défunt" });
    await owner.request("POST", "/api/citations", { personId: marie, sourceId: article, note: "sa veuve" });

    const detail = (await owner.request("GET", `/api/sources/${article}`)).json;
    expect(detail).toMatchObject({ page: "3", pressColumn: "2", articleGenre: "death", document: "Le Petit Exemple" });
    expect((await owner.request("PATCH", `/api/sources/${article}`, { articleGenre: "inconnu" })).status).toBe(400);

    const all = (await owner.request("GET", "/api/timeline")).json.events;
    expect(all.map((e: { type: string }) => e.type)).toEqual(["BIRT", "PRESS"]);
    expect(all[1]).toMatchObject({ sourceId: article, newspaper: "Le Petit Exemple", genre: "death", sort: expect.stringContaining("1934") });
    expect(all[1].people.map((p: { id: string }) => p.id).sort()).toEqual([jean, marie].sort());
    expect((await owner.request("GET", `/api/timeline?person=${marie}`)).json.events.map((e: { type: string }) => e.type)).toEqual(["PRESS"]);
  });
});
