// Listes ouvertes depuis le tableau de bord : chaque liste doit correspondre au chiffre cliqué. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES } from "@stemma84/core";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
let t: Awaited<ReturnType<typeof testServer>>;
let b: ReturnType<typeof browser>;
let jean: string, pierre: string, anne: string, louis: string, paul: string, marie: string;

const event = async (body: object) => (await b.request("POST", "/api/events", body)).json.id as string;
const relative = async (id: string, relation: string, newPerson: object) =>
  (await b.request("POST", `/api/persons/${id}/relatives`, { relation, newPerson })).json as { personId: string; familyId: string };
interface Item { id: string; sosa?: number; events?: { type: string }[]; age?: number; gap?: number; elder?: boolean; withIds?: string[] }
const list = async (kind: string, value = "", more = "") => {
  const r = await b.request("GET", `/api/dashboard/people?kind=${kind}&value=${encodeURIComponent(value)}${more}`);
  expect(r.status).toBe(200);
  return r.json as { order: string; people: Item[]; places?: object };
};
const ids = async (...a: Parameters<typeof list>) => (await list(...a)).people.map((p) => p.id);

beforeEach(async () => {
  t = await testServer();
  b = browser(t.app);
  await b.request("POST", "/api/auth/setup", OWNER);
  jean = (await b.request("POST", "/api/persons", { given: "Jean Claude", surname: "Dupont", sex: "M" })).json.id;
  const father = await relative(jean, "father", { given: "Pierre", surname: "Dupont" });
  pierre = father.personId;
  anne = (await relative(jean, "mother", { given: "Anne", surname: "Martin" })).personId;
  louis = (await relative(pierre, "father", { given: "Claude Louis", surname: "Dupont" })).personId;
  paul = (await relative(jean, "sibling", { given: "Paul", surname: "Dupont", sex: "M" })).personId;
  marie = (await relative(jean, "sibling", { given: "Marie", surname: "Dupont", sex: "F" })).personId;
  await event({ personId: jean, type: "BIRT", date: "12 mars 1825", placeName: "Villeneuve-Exemple" });
  for (const id of [paul, marie]) await event({ personId: id, type: "BIRT", date: "3 mai 1828" });
  await event({ personId: pierre, type: "BIRT", date: "1793" });
  const sourced = await event({ personId: anne, type: "BIRT", date: "1798" });
  await b.request("POST", "/api/citations", { eventId: sourced, newSource: { title: "Acte" } });
  await event({ familyId: father.familyId, type: "MARR", date: "1820" });
  await event({ personId: pierre, type: "OCCU", label: "Meunier", date: "1822" });
  await b.request("PUT", "/api/preferences", { ...DEFAULT_PREFERENCES, general: { ...DEFAULT_PREFERENCES.general, rootPersonId: jean } });
});
afterEach(() => t.close());

describe("personnes derrière un chiffre du tableau de bord", () => {
  it("montre une génération, dans l'ordre Sosa, avec les places trouvées", async () => {
    expect(await list("generation", "2")).toEqual({ order: "list", people: [{ id: pierre, sosa: 2 }, { id: anne, sosa: 3 }], places: { found: 2, possible: 2 } });
    expect(await list("generation", "3")).toMatchObject({ people: [{ id: louis, sosa: 4 }], places: { found: 1, possible: 4 } });
    expect(await ids("generation", "1")).toEqual([jean]);
    expect(await ids("generation", "9")).toEqual([]);
    expect(await ids("generation", "all")).toEqual([pierre, anne, louis]);
    expect((await b.request("GET", "/api/dashboard/generations")).json.map((g: { generation: number }) => g.generation)).toEqual([2, 3]);
  });

  it("donne autant de personnes que le chiffre affiché", async () => {
    const d = (await b.request("GET", "/api/dashboard")).json;
    for (const n of d.names.topSurnames) expect((await ids("surname", n.name)).length).toBe(n.count);
    for (const n of d.names.topGiven) expect((await ids("given", n.name)).length).toBe(n.count);
    for (const n of d.names.topOccupations) expect((await ids("occupation", n.name)).length).toBe(n.count);
    for (const g of d.ancestors.generations) expect((await ids("generation", String(g.generation))).length).toBe(g.distinct);
    for (const o of d.ancestors.origins) expect((await ids("origin", o.name)).length).toBe(o.count);
    for (const p of d.periods) expect((await ids("event", "BIRT", `&from=${p.from}&to=${p.to}`)).length).toBe(p.births);
    for (const u of d.unionAge) expect((await ids("unionAge", "M", `&from=${u.from}&to=${u.to}`)).length).toBe(u.menCount);
    for (const g of d.spouseGap) expect((await ids("spouseGap", "all", `&from=${g.from}&to=${g.to}`)).length).toBe(2 * g.count);
    expect((await ids("union", "married")).length).toBe(2 * d.unions.married);
    expect((await ids("generation", "all")).length).toBe(d.ancestors.total);
    expect((await ids("recent")).length).toBe(d.people.recent);
    expect((await ids("sex", "F")).length).toBe(d.people.female);
    expect(d.places.top[0].id).toBeTruthy();
  });

  it("dit pourquoi chacun est dans la liste", async () => {
    // Naissance de Pierre et mariage ; la naissance d'Anne est sourcée, pas son mariage.
    const unsourced = await list("unsourced", "2");
    expect(unsourced.people.map((p) => [p.id, p.events!.map((e) => e.type).sort()])).toEqual([[pierre, ["BIRT", "MARR"]], [anne, ["MARR"]]]);
    expect((await list("spouseGap", "man")).people).toMatchObject([{ id: pierre, gap: 5, elder: true, withIds: [anne] }, { id: anne, gap: 5, elder: false }]);
    expect(await ids("spouseGap", "woman")).toEqual([]);
    expect((await list("unionAge", "M")).people).toMatchObject([{ id: pierre, age: 27 }]);
  });

  it("réunit les jumeaux, et trouve un prénom à n'importe quelle place", async () => {
    const twins = await list("births", "all");
    expect(twins.people.map((p) => p.id).sort()).toEqual([paul, marie].sort());
    expect(twins.people[0]!.withIds).toEqual([twins.people[1]!.id]);
    expect((await ids("births", "mixed")).length).toBe(2);
    expect((await ids("births", "1800")).length).toBe(2);
    for (const none of ["boys", "repeated", "undated", "1850"]) expect(await ids("births", none)).toEqual([]);
    expect(await ids("given", "Claude")).toEqual([louis]);
    expect((await ids("anyGiven", "claude")).sort()).toEqual([jean, louis].sort());
  });

  it("refuse une liste inconnue", async () => {
    expect((await b.request("GET", "/api/dashboard/people?kind=autre")).status).toBe(400);
    expect((await b.request("GET", "/api/dashboard/people?kind=event&value=DROP")).status).toBe(400);
  });
});
