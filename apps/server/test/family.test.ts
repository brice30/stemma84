// Family links: parents, partners, children, siblings. Fictional data only.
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

const person = async (given: string, surname: string, sex: string) => (await b.request("POST", "/api/persons", { given, surname, sex })).json.id as string;
const record = async (id: string) => (await b.request("GET", `/api/persons/${id}`)).json;
const relative = (id: string, body: unknown) => b.request("POST", `/api/persons/${id}/relatives`, body);

describe("family links", () => {
  it("adds parents into one family, then a sibling and a partner with a child", async () => {
    const louis = await person("Louis", "Dupont", "M");
    const father = await relative(louis, { relation: "father", newPerson: { given: "Jean", surname: "Dupont" } });
    expect(father.status).toBe(200);
    const anne = await person("Anne", "Martin", "F");
    const mother = await relative(louis, { relation: "mother", personId: anne });
    expect(mother.json.familyId).toBe(father.json.familyId); // the same couple

    let r = await record(louis);
    expect(r.parents).toHaveLength(1);
    expect(r.parents[0].father).toMatchObject({ given: "Jean", surname: "DUPONT", sex: "M" });
    expect(r.parents[0].mother).toMatchObject({ given: "Anne" });

    await relative(louis, { relation: "sibling", newPerson: { given: "Claire", surname: "Dupont", sex: "F" } });
    r = await record(louis);
    expect(r.parents[0].siblings.map((s: { given: string }) => s.given)).toEqual(["Claire"]);

    const wife = await relative(louis, { relation: "partner", newPerson: { given: "Rose", surname: "Lefèvre", sex: "F" }, kind: "married" });
    await relative(louis, { relation: "child", familyId: wife.json.familyId, newPerson: { given: "Paul", surname: "Dupont", sex: "M" } });
    r = await record(louis);
    expect(r.unions[0]).toMatchObject({ kind: "married", partner: { given: "Rose" } });
    expect(r.unions[0].children.map((c: { given: string }) => c.given)).toEqual(["Paul"]);

    // The father's record shows the union with Anne and both children.
    const jean = await record(father.json.personId);
    expect(jean.unions[0].children.map((c: { given: string }) => c.given)).toEqual(["Louis", "Claire"]);
  });

  it("refuses loops, links made twice and a second father", async () => {
    const a = await person("Pierre", "Dupont", "M");
    const child = (await relative(a, { relation: "child", newPerson: { given: "Jean", surname: "Dupont", sex: "M" } })).json.personId;
    const grandchild = (await relative(child, { relation: "child", newPerson: { given: "Louis", surname: "Dupont", sex: "M" } })).json.personId;

    expect((await relative(a, { relation: "father", personId: grandchild })).json).toEqual({ error: "would_loop" });
    expect((await relative(grandchild, { relation: "child", personId: a })).json).toEqual({ error: "would_loop" });
    expect((await relative(a, { relation: "partner", personId: a })).json).toEqual({ error: "self_link" });
    expect((await relative(child, { relation: "father", newPerson: { given: "Autre", surname: "Père" } })).json).toEqual({ error: "already_linked" });
    const other = await person("Marie", "Martin", "F");
    await relative(a, { relation: "partner", personId: other });
    expect((await relative(other, { relation: "partner", personId: a })).json).toEqual({ error: "already_linked" });
  });

  it("unlinks a child and a partner, and removes an empty couple", async () => {
    const a = await person("Pierre", "Dupont", "M");
    const couple = await relative(a, { relation: "partner", newPerson: { given: "Marie", surname: "Martin", sex: "F" } });
    const kid = await relative(a, { relation: "child", familyId: couple.json.familyId, newPerson: { given: "Jean", surname: "Dupont" } });

    expect((await b.request("POST", `/api/families/${couple.json.familyId}/unlink`, { personId: kid.json.personId })).status).toBe(200);
    expect((await record(kid.json.personId)).parents).toEqual([]);
    expect((await b.request("PATCH", `/api/families/${couple.json.familyId}`, { kind: "unmarried" })).status).toBe(200);
    expect((await record(a)).unions[0].kind).toBe("unmarried");

    // Unlinking the spouse leaves Pierre alone in a couple without events: it goes.
    await b.request("POST", `/api/families/${couple.json.familyId}/unlink`, { personId: couple.json.personId });
    expect((await record(a)).unions).toEqual([]);
    expect(t.store.db.prepare("SELECT COUNT(*) AS n FROM families WHERE deleted_at IS NULL").get()?.n).toBe(0);
    expect((await b.request("POST", `/api/families/${couple.json.familyId}/unlink`, { personId: a })).status).toBe(404);
  });
});
