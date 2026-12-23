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
});
