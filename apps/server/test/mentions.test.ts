// Personnes nommées dans un acte (témoins, parrain, déclarant…) reliées à leur fiche. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
let t: Awaited<ReturnType<typeof testServer>>;
let b: ReturnType<typeof browser>;
let jean: string, louis: string, birth: string, act: string;

const person = async (given: string, surname: string, year?: string) => {
  const id = (await b.request("POST", "/api/persons", { given, surname, sex: "M" })).json.id as string;
  if (year) await b.request("POST", "/api/events", { personId: id, type: "BIRT", date: year });
  return id;
};
const source = async () => (await b.request("GET", `/api/sources/${act}`)).json;
const record = async (id: string) => (await b.request("GET", `/api/persons/${id}`)).json;

beforeEach(async () => {
  t = await testServer();
  b = browser(t.app);
  await b.request("POST", "/api/auth/setup", OWNER);
  jean = await person("Jean", "Dupont");
  louis = await person("Louis Marie", "Fictif", "1790");
  birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" })).json.id;
  act = (
    await b.request("POST", "/api/citations", {
      eventId: birth,
      newSource: { title: "Acte", transcription: "En présence de Louis FICTIF, cultivateur, et de Paul Exemple. Louis a signé. Père : Pierre Dupont." },
    })
  ).json.sourceId;
});
afterEach(async () => {
  await t.close();
});

describe("personnes nommées dans un acte", () => {
  it("relie un témoin, visible sur l'acte, sur l'événement et sur sa fiche", async () => {
    const link = { eventId: birth, personId: louis, role: "witness", note: "voisin, 35 ans" };
    const { id } = (await b.request("POST", "/api/participants", link)).json;
    expect((await source()).mentions).toEqual([{ id, eventId: birth, role: "witness", note: "voisin, 35 ans", person: { id: louis, surname: "FICTIF", given: "Louis Marie", years: "1790–" } }]);
    expect((await source()).citations[0].eventId).toBe(birth);
    expect((await record(jean)).events[0].participants).toMatchObject([{ id, role: "witness", person: { id: louis } }]);
    expect((await record(louis)).mentions).toMatchObject([{ id, role: "witness", eventType: "BIRT", people: [{ id: jean }], sources: [{ id: act }] }]);

    // Le même lien n'est pas créé deux fois.
    expect((await b.request("POST", "/api/participants", link)).json.id).toBe(id);
    expect((await source()).mentions).toHaveLength(1);

    await b.request("PATCH", `/api/participants/${id}`, { role: "declarant", note: "" });
    expect((await source()).mentions[0]).toMatchObject({ role: "declarant", note: null });
    await b.request("DELETE", `/api/participants/${id}`);
    expect((await source()).mentions).toEqual([]);
    expect((await record(louis)).mentions).toEqual([]);
  });

  it("refuse le sujet de l'acte, un rôle ou une personne inconnus", async () => {
    const status = async (body: object) => (await b.request("POST", "/api/participants", { eventId: birth, personId: louis, role: "witness", ...body })).status;
    expect(await status({ personId: jean })).toBeGreaterThanOrEqual(400);
    expect(await status({ role: "cousin" })).toBe(400);
    expect(await status({ personId: "absent" })).toBeGreaterThanOrEqual(400);
    expect((await source()).mentions).toEqual([]);
  });

  it("propose les personnes de l'arbre que nomme la transcription", async () => {
    const named = async () => ((await b.request("GET", `/api/sources/${act}/named`)).json as { id: string }[]).map((p) => p.id);
    const paul = await person("Paul", "Exemple");
    await person("Louis", "Exemple", "1800"); // « Louis a signé » suit de près « Exemple » : accepté comme piste
    await person("Louis", "Fictif", "1850"); // né après l'acte
    await person("Louis", "Fictif", "1650"); // bien trop vieux
    await person("Paul", "Absent", "1800"); // nom de famille absent
    await b.request("POST", `/api/persons/${jean}/relatives`, { relation: "father", newPerson: { given: "Pierre", surname: "Dupont" } }); // père du sujet
    const list = await named();
    expect(list).toHaveLength(3);
    expect(list).toEqual(expect.arrayContaining([louis, paul]));
    await b.request("POST", `/api/persons/${paul}/relatives`, { relation: "father", newPerson: { given: "Henri", surname: "Exemple" } });
    expect((await b.request("GET", `/api/sources/${act}/named`)).json.find((p: { id: string }) => p.id === paul).parents).toEqual(["Henri"]);
    await b.request("POST", "/api/participants", { eventId: birth, personId: louis, role: "witness" });
    expect(await named()).not.toContain(louis);
    expect((await b.request("GET", "/api/sources/absent/named")).status).toBe(404);
  });
});
