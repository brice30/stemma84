// Bouton « Documents » de la fiche : tous les actes avec image d'une personne. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const jpeg = (n: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, n]).toString("base64");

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

let n = 0;
const ok = async (method: "POST" | "DELETE" | "PATCH", url: string, body?: unknown) => {
  const r = await b.request(method, url, body);
  expect(r.status, url).toBe(200);
  return r.json;
};
const person = async (given: string, year?: string) => {
  const id = (await ok("POST", "/api/persons", { given, surname: "Fictif", sex: "M" })).id as string;
  if (year) await ok("POST", "/api/events", { personId: id, type: "BIRT", date: year });
  return id;
};
const event = async (body: object) => (await ok("POST", "/api/events", body)).id as string;
/** Une source nouvelle citée par cet élément, avec ce nombre d'images. */
const act = async (owner: object, title: string, images = 1, extra: object = {}) => {
  const sourceId = (await ok("POST", "/api/citations", { ...owner, newSource: { title, kind: "civil", ...extra } })).sourceId as string;
  for (let i = 0; i < images; i++) await ok("POST", `/api/sources/${sourceId}/images`, { data: jpeg(++n), fileName: `${n}.jpg` });
  return sourceId;
};
const documents = async (id: string) => (await b.request("GET", `/api/persons/${id}/documents`)).json as { sourceId: string; type: string; images: unknown[] }[];
const count = async (id: string) => (await b.request("GET", `/api/persons/${id}`)).json.documentCount as number;

describe("documents d'une personne", () => {
  it("réunit événements, unions, sources et actes où elle est nommée, par date et sans doublon", async () => {
    const jean = await person("Jean");
    const namesake = await person("Jean");
    const birth = await event({ personId: jean, type: "BIRT", date: "12 mars 1825" });
    const wife = await ok("POST", `/api/persons/${jean}/relatives`, { relation: "partner", newPerson: { given: "Anne", surname: "Exemple", sex: "F" }, kind: "married" });
    const marriage = await event({ familyId: wife.familyId, type: "MARR", date: "1850" });
    const other = await person("Louis");
    const otherBirth = await event({ personId: other, type: "BIRT", date: "1840" });
    await ok("POST", "/api/participants", { eventId: otherBirth, personId: jean, role: "witness" });

    const undated = await act({ personId: jean }, "Papier de famille", 1, { kind: "notarial" });
    const marriageAct = await act({ eventId: marriage }, "Acte de mariage", 2);
    const birthAct = await act({ eventId: birth }, "Acte de naissance");
    const witnessed = await act({ eventId: otherBirth }, "Acte de naissance");
    await act({ eventId: birth }, "Sans image", 0);
    await act({ personId: namesake }, "Homonyme");
    // Le même acte cité une seconde fois ne compte qu'une fois.
    await ok("POST", "/api/citations", { personId: jean, sourceId: birthAct });

    const list = await documents(jean);
    expect(list.map((d) => d.sourceId)).toEqual([birthAct, witnessed, marriageAct, undated]);
    expect(list.map((d) => d.type)).toEqual(["BIRT", "BIRT", "MARR", "kind:notarial"]);
    expect(list[2]!.images).toHaveLength(2);
    expect(await count(jean)).toBe(4);
    expect((await documents(wife.personId)).map((d) => d.sourceId)).toEqual([marriageAct]);
    expect(await count(namesake)).toBe(1);
    expect((await b.request("GET", "/api/persons/inconnu/documents")).status).toBe(404);
  });

  it("un lecteur ne voit pas l'acte d'une personne vivante où un défunt est nommé", async () => {
    const pierre = await person("Pierre", "1800");
    await event({ personId: pierre, type: "DEAT", date: "1870" });
    const zoe = await person("Zoé");
    const birth = await event({ personId: zoe, type: "BIRT", date: "2000" });
    await ok("POST", "/api/participants", { eventId: birth, personId: pierre, role: "other" });
    await act({ eventId: birth }, "Acte de naissance");
    expect(await count(pierre)).toBe(1);

    const password = (await ok("POST", "/api/accounts", { username: "cousine", displayName: "Cousine", role: "reader" })).password;
    const reader = browser(t.app);
    await reader.request("POST", "/api/auth/login", { username: "cousine", password });
    await reader.request("POST", "/api/auth/password", { currentPassword: password, newPassword: "trombone lampe sapin" });
    expect((await reader.request("GET", `/api/persons/${pierre}`)).json.documentCount).toBe(0);
    expect((await reader.request("GET", `/api/persons/${pierre}/documents`)).json).toEqual([]);
    expect((await reader.request("GET", `/api/persons/${zoe}/documents`)).status).toBe(404);
  });
});
