// Naissance créée avec chaque fiche ; décès et naissances manquants proposés. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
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

const person = async (given: string) => (await b.request("POST", "/api/persons", { given, surname: "Exemple", sex: "M" })).json.id as string;
const event = (personId: string, type: string, date?: string) => b.request("POST", "/api/events", { personId, type, ...(date ? { date } : {}) });
const relative = async (id: string, relation: string, given: string) =>
  (await b.request("POST", `/api/persons/${id}/relatives`, { relation, newPerson: { given, surname: "Exemple", sex: "M" } })).json.personId as string;
const events = async (id: string) => (await b.request("GET", `/api/persons/${id}`)).json.events as { type: string }[];
const missing = async () => (await b.request("GET", "/api/corrections/missing")).json as { items: { key: string; type: string; person: { id: string }; evidence: { from: string } | null }[]; ignored: string[] };
const deaths = async () => new Map((await missing()).items.filter((i) => i.type === "DEAT").map((i) => [i.person.id, i.evidence!.from]));

describe("naissance de chaque fiche", () => {
  it("est créée avec la personne, seule ou comme parent", async () => {
    const jean = await person("Jean");
    const pere = await relative(jean, "father", "Pierre");
    for (const id of [jean, pere]) expect((await events(id)).map((e) => e.type)).toEqual(["BIRT"]);
  });
  it("se complète au lieu d'être doublée, une seule fois", async () => {
    const jean = await person("Jean");
    await event(jean, "BIRT", "12/03/1825");
    expect(await events(jean)).toHaveLength(1);
    await event(jean, "BIRT", "14/03/1825");
    expect(await events(jean)).toHaveLength(2);
  });
});

describe("événements manquants", () => {
  it("propose le décès d'après ses dates, un enfant ou un descendant de plus de 100 ans", async () => {
    const jean = await person("Jean");
    await event(jean, "BIRT", "1825");
    const pere = await relative(jean, "father", "Pierre");
    const aieul = await relative(pere, "father", "Antoine");
    const recent = await person("Louis");
    await event(recent, "BIRT", "1990");
    const flou = await person("Paul");
    await event(flou, "BIRT", "après 1900");
    const mort = await person("Henri");
    await event(mort, "BIRT", "1800");
    await event(mort, "BURI");
    expect(await deaths()).toEqual(new Map([[jean, "own"], [pere, "child"], [aieul, "descendant"]]));
  });
  it("ajoute le décès choisi, une seule fois, et laisse écarter les autres", async () => {
    const jean = await person("Jean");
    await event(jean, "BIRT", "1825");
    const pere = await relative(jean, "father", "Pierre");
    const add = () => b.request("POST", "/api/corrections/missing", { type: "DEAT", personIds: [jean] });
    expect((await add()).json).toEqual({ count: 1 });
    expect((await add()).json).toEqual({ count: 0 });
    expect((await events(jean)).filter((e) => e.type === "DEAT")).toHaveLength(1);
    await b.request("POST", "/api/checks/ignore", { key: `missing:DEAT:${pere}` });
    expect(await missing()).toEqual({ items: [], ignored: [`missing:DEAT:${pere}`] });
  });
  it("propose la naissance d'une fiche qui n'en a pas", async () => {
    const jean = await person("Jean");
    const [birth] = (await events(jean)) as unknown as { id: string }[];
    await b.request("DELETE", `/api/events/${birth!.id}`);
    expect((await missing()).items).toMatchObject([{ type: "BIRT", person: { id: jean } }]);
    expect((await b.request("POST", "/api/corrections/missing", { type: "BIRT", personIds: [jean] })).json).toEqual({ count: 1 });
    expect((await missing()).items).toEqual([]);
  });
});
