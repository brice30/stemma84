// Vérifier vite les recensements lus par l'IA : lignes sûres, ordre des foyers, annulation. Arbre fictif.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
type Any = Record<string, any>;
let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => t.close());

const post = async (url: string, body: Any) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, JSON.stringify(r.json)).toBeLessThan(300);
  return r.json as Any;
};
const person = async (given: string, surname: string, sex: string, birth?: string, death?: string) => {
  const { id } = await post("/api/persons", { given, surname, sex });
  if (birth) await post("/api/events", { personId: id, type: "BIRT", date: birth });
  if (death) await post("/api/events", { personId: id, type: "DEAT", date: death });
  return id as string;
};
/** Louis et Marie, leurs fils Jules et Paul. */
async function family() {
  const louis = await person("Louis", "Dupont", "M", "3 mai 1850");
  const marie = await person("Marie", "Lefèvre", "F", "1855");
  const jules = await person("Jules", "Dupont", "M", "8 juin 1880");
  const paul = await person("Paul", "Dupont", "M", "1884");
  const { familyId } = await post(`/api/persons/${louis}/relatives`, { relation: "partner", personId: marie });
  for (const c of [jules, paul]) await post(`/api/persons/${louis}/relatives`, { relation: "child", personId: c, familyId });
  return { louis, marie, jules, paul, familyId: familyId as string };
}
const M = (key: string, given: string, surname: string, relation: string, age: string, more: Any = {}): Any => ({ key, given, surname, relation, age, ...more });
const lines = (marie?: string) => [
  M("a", "Louis", "Dupont", "chef", "40 ans", { sex: "M" }),
  M("b", "Marie", "Dupont", "sa femme", "36 ans", { hintId: marie }),
  M("c", "Jules", "Dupont", "leur fils", "10 ans"),
  M("d", "Paul", "Dupont", "leur fils", "7 ans"),
  M("e", "Rose", "Martin", "domestique", "18 ans"),
];
const sure = async (members: Any[], date = "1891") => (await post("/api/census/suggest", { date, place: null, members })).sure as Record<string, string>;

describe("les lignes sûres", () => {
  it("coche la famille que l'arbre confirme, l'épouse sous son nom de mariage quand l'IA la désigne", async () => {
    const f = await family();
    expect(await sure(lines())).toEqual({ a: f.louis, c: f.jules, d: f.paul });
    expect(await sure(lines(f.marie))).toEqual({ a: f.louis, b: f.marie, c: f.jules, d: f.paul });
  });

  it("laisse une question pour un âge qui s'écarte, une ligne mal lue, ou l'avis contraire de l'IA", async () => {
    const f = await family();
    const cousin = await person("Paul", "Dupont", "M", "1883");
    const list = lines(f.marie);
    list[2]!.age = "5 ans";
    expect(await sure(list)).toEqual({ a: f.louis, b: f.marie, d: f.paul });
    list[0]!.doubtful = true;
    expect(await sure(list)).toEqual({ b: f.marie, d: f.paul });
    const other = lines(f.marie);
    other[3]!.hintId = cousin;
    expect(await sure(other)).toEqual({ a: f.louis, b: f.marie, c: f.jules });
  });

  it("ne suit jamais l'IA seule : sans lien dans l'arbre, rien n'est coché", async () => {
    const jean = await person("Jean", "Exemple", "M", "1850");
    const anne = await person("Anne", "Essai", "F", "1855");
    expect(await sure([M("a", "Jean", "Exemple", "chef", "40 ans", { hintId: jean }), M("b", "Anne", "Essai", "sa femme", "35 ans", { hintId: anne })])).toEqual({});
  });

  it("ne choisit pas entre deux frères de même prénom, ni un mort", async () => {
    const f = await family();
    const second = await person("Paul", "Dupont", "M", "1885");
    await post(`/api/persons/${f.louis}/relatives`, { relation: "child", personId: second, familyId: f.familyId });
    expect(await sure(lines(f.marie))).toEqual({ a: f.louis, b: f.marie, c: f.jules });
    await post("/api/events", { personId: second, type: "DEAT", date: "1886" });
    expect(await sure(lines(f.marie))).toEqual({ a: f.louis, b: f.marie, c: f.jules, d: f.paul });
  });

  it("un couple seul n'est sûr qu'après un premier recensement ensemble, et pas deux fois la même année", async () => {
    const f = await family();
    const couple = (age: [string, string]) => [M("a", "Louis", "Dupont", "chef", age[0], { sex: "M" }), M("b", "Marie", "Lefèvre", "sa femme", age[1])];
    expect(await sure(couple(["40 ans", "35 ans"]))).toEqual({});
    const entry = { date: "1891", place: null, source: { new: { callNumber: "10 M 1" } }, members: couple(["40 ans", "35 ans"]).map((m, i) => ({ ...m, personId: [f.louis, f.marie][i] })) };
    const { fingerprint } = await post("/api/census/preview", entry);
    await post("/api/census", { ...entry, fingerprint });
    expect(await sure(couple(["45 ans", "40 ans"]), "1896")).toEqual({ a: f.louis, b: f.marie });
    expect(await sure(couple(["40 ans", "35 ans"]))).toEqual({});
  });
});

describe("l'ordre des foyers à vérifier", () => {
  const propose = async (date: string, placeName: string, surname: string, ids: string[]) => {
    const { token } = await post("/api/tokens", { name: `Essai ${date} ${surname}`, scope: "propose" });
    const body = { date, placeName, placeDepartment: "30", newSource: { callNumber: `10 M ${date}`, view: "1" }, members: ids.map((personId, i) => ({ given: `P${i}`, surname, relation: i ? "fils" : "chef", personId })) };
    const r = await t.app.inject({ method: "POST", url: "/api/proposals", headers: { authorization: `Bearer ${token}` }, payload: { operation: "enter_census", method: "POST", path: "/api/census", body, summary: `${surname} ${date}`, reason: "Essai" } });
    expect(r.statusCode, r.body).toBeLessThan(300);
    return { id: (r.json() as Any).id as string, body };
  };
  const queue = async () => (await owner.request("GET", "/api/census/queue")).json as Any[];

  it("va famille par famille, de la plus ancienne année à la plus récente, et remet un foyer annulé", async () => {
    const f = await family();
    const autre = await person("Jean", "Martin", "M");
    const d96 = await propose("1896", "Villeneuve-Exemple", "Dupont", [f.louis, f.jules]);
    const m = await propose("1881", "Villeneuve-Exemple", "Martin", [autre]);
    const d06 = await propose("1906", "Villeneuve-Exemple", "Dupont", [f.jules]);
    const d86 = await propose("1886", "Villeneuve-Exemple", "Dupont", [f.louis]);
    const order = [d86.id, d96.id, d06.id, m.id];
    expect((await queue()).map((q) => q.id)).toEqual(order);
    expect((await queue())[0]).toMatchObject({ year: 1886, place: "Villeneuve-Exemple", sourceId: null, other: false });

    const entry = { date: "1886", place: null, source: { new: { callNumber: "10 M 1886" } }, members: [M("a", "Louis", "Dupont", "chef", "36 ans", { personId: f.louis })] };
    const { fingerprint } = await post("/api/census/preview", entry);
    const { revisionId } = await post("/api/census", { ...entry, fingerprint, proposalId: d86.id });
    expect((await queue()).map((q) => q.id)).toEqual(order.slice(1));
    const undo = await post(`/api/revisions/${revisionId}/undo`, {});
    expect((await queue()).map((q) => q.id)).toEqual(order);
    // Annuler l'annulation rétablit la saisie : le foyer n'attend plus.
    await post(`/api/revisions/${undo.revisionId}/undo`, {});
    expect((await queue()).map((q) => q.id)).toEqual(order.slice(1));
  });
});
