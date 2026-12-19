// Descendants sur plusieurs générations, lien de parenté et frise. Famille fictive.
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

const person = async (given: string, surname: string, sex = "M") => (await b.request("POST", "/api/persons", { given, surname, sex })).json.id as string;
const relative = async (id: string, relation: string, newPerson: object) =>
  (await b.request("POST", `/api/persons/${id}/relatives`, { relation, newPerson })).json as { personId: string; familyId: string };

/**
 * Pierre et Anne ont deux fils, Jean et Paul. Jean a Louis, Paul a Marc ;
 * Louis a Hugo. Pierre a eu aussi Claude d'une seconde union.
 */
async function family() {
  const pierre = await person("Pierre", "Dupont");
  const anne = await relative(pierre, "partner", { given: "Anne", surname: "Martin", sex: "F" });
  const jean = (await b.request("POST", `/api/persons/${pierre}/relatives`, { relation: "child", familyId: anne.familyId, newPerson: { given: "Jean", surname: "Dupont", sex: "M" } })).json.personId as string;
  const paul = (await b.request("POST", `/api/persons/${pierre}/relatives`, { relation: "child", familyId: anne.familyId, newPerson: { given: "Paul", surname: "Dupont", sex: "M" } })).json.personId as string;
  const louis = (await relative(jean, "child", { given: "Louis", surname: "Dupont", sex: "M" })).personId;
  const marc = (await relative(paul, "child", { given: "Marc", surname: "Dupont", sex: "M" })).personId;
  const hugo = (await relative(louis, "child", { given: "Hugo", surname: "Dupont", sex: "M" })).personId;
  const second = await relative(pierre, "partner", { given: "Rose", surname: "Exemple", sex: "F" });
  const claude = (await b.request("POST", `/api/persons/${pierre}/relatives`, { relation: "child", familyId: second.familyId, newPerson: { given: "Claude", surname: "Dupont", sex: "M" } })).json.personId as string;
  return { pierre, anne: anne.personId, jean, paul, louis, marc, hugo, claude };
}

describe("vues de l'arbre", () => {
  it("donne les descendants sur plusieurs générations", async () => {
    const f = await family();
    const one = (await b.request("GET", `/api/tree?id=${f.pierre}`)).json;
    expect(one.descendants).toEqual({});
    const three = (await b.request("GET", `/api/tree?id=${f.pierre}&down=3`)).json;
    expect(three.unions).toHaveLength(2);
    expect(three.descendants[f.jean][0].children).toEqual([f.louis]);
    expect(three.descendants[f.louis][0].children).toEqual([f.hugo]);
    expect(three.people[f.hugo]).toBeDefined();
  });

  it("nomme le lien de parenté par l'ancêtre commun", async () => {
    const f = await family();
    const kin = async (a: string, c: string) => (await b.request("GET", `/api/tree/kinship?a=${a}&b=${c}`)).json;
    expect(await kin(f.louis, f.marc)).toMatchObject({ kind: "blood", up: 2, down: 2, half: false, pathA: [f.jean, f.louis], pathB: [f.paul, f.marc] });
    expect((await kin(f.louis, f.marc)).ancestors.sort()).toEqual([f.pierre, f.anne].sort());
    expect(await kin(f.pierre, f.hugo)).toMatchObject({ kind: "blood", up: 0, down: 3 });
    expect(await kin(f.jean, f.claude)).toMatchObject({ kind: "blood", up: 1, down: 1, half: true, ancestors: [f.pierre] });
    expect(await kin(f.pierre, f.anne)).toMatchObject({ kind: "spouse" });
    // Anne et Claude : pas de sang commun, lien par l'union de Pierre.
    expect((await kin(f.anne, f.claude)).kind).toBe("alliance");
    expect((await b.request("GET", `/api/tree/kinship?a=${f.anne}&b=inconnue`)).status).toBe(404);
  });

  it("range la frise dans l'ordre, avec les proches pendant la vie", async () => {
    const f = await family();
    await b.request("POST", "/api/events", { personId: f.jean, type: "BIRT", date: "1850" });
    await b.request("POST", "/api/events", { personId: f.jean, type: "DEAT", date: "1920" });
    await b.request("POST", "/api/events", { personId: f.louis, type: "BIRT", date: "1880" });
    await b.request("POST", "/api/events", { personId: f.pierre, type: "DEAT", date: "1890" });
    await b.request("POST", "/api/events", { personId: f.paul, type: "BIRT", date: "1840" });
    const line = (await b.request("GET", `/api/tree/timeline?id=${f.jean}`)).json;
    expect(line.items.map((i: { type: string; relation: string }) => `${i.type}:${i.relation}`)).toEqual(["BIRT:self", "BIRT:child", "DEAT:father", "DEAT:self"]);
  });
});
