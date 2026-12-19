// Arbre autour d'une personne : ancêtres, frères et sœurs, unions et enfants. Famille fictive.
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
const relative = async (id: string, relation: string, newPerson: object, familyId?: string) =>
  (await b.request("POST", `/api/persons/${id}/relatives`, { relation, newPerson, familyId })).json as { personId: string; familyId: string };

describe("arbre", () => {
  it("renvoie un arbre vide quand il n'y a personne", async () => {
    expect((await b.request("GET", "/api/tree")).json).toEqual({ rootId: null, mainId: null, people: {}, parents: {}, siblings: [], unions: [], otherUnions: {}, descendants: {} });
  });

  it("monte les ancêtres, place frères, sœurs, conjoint et enfants", async () => {
    const jean = await person("Jean", "Dupont", "M");
    await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" });
    const father = await relative(jean, "father", { given: "Pierre", surname: "Dupont" });
    const mother = await relative(jean, "mother", { given: "Anne", surname: "Lefèvre" });
    expect(mother.familyId).toBe(father.familyId);
    await b.request("POST", "/api/events", { familyId: father.familyId, type: "MARR", date: "1820", placeName: "Villeneuve-Exemple" });
    const grandfather = await relative(father.personId, "father", { given: "Louis", surname: "Dupont" });
    await relative(grandfather.personId, "father", { given: "Henri", surname: "Dupont" });
    const sister = await relative(jean, "sibling", { given: "Marie", surname: "Dupont", sex: "F" });
    const wife = await relative(jean, "partner", { given: "Rose", surname: "Martin", sex: "F" });
    const child = await relative(jean, "child", { given: "Louis", surname: "Dupont", sex: "M" }, wife.familyId);

    const tree = (await b.request("GET", `/api/tree?id=${jean}&up=2`)).json;
    expect(tree.rootId).toBe(jean);
    expect(tree.people[jean]).toMatchObject({ surname: "DUPONT", given: "Jean", birth: "12 mars 1825", birthYear: "1825", hasParents: true });
    expect(tree.parents[jean]).toMatchObject({ fatherId: father.personId, motherId: mother.personId, marriage: "1820 · Villeneuve-Exemple" });
    expect(tree.parents[father.personId].fatherId).toBe(grandfather.personId);
    // Deux générations : l'arrière-grand-père n'est pas envoyé, mais on sait que le grand-père a des parents.
    expect(tree.parents[grandfather.personId]).toBeUndefined();
    expect(tree.people[grandfather.personId].hasParents).toBe(true);
    expect(tree.siblings).toEqual([sister.personId]);
    expect(tree.unions).toEqual([{ familyId: wife.familyId, partnerId: wife.personId, marriage: null, children: [child.personId] }]);

    // Sans personne demandée : la première de la liste.
    expect((await b.request("GET", "/api/tree")).json.rootId).toBeTruthy();
    expect((await b.request("GET", "/api/tree?id=inconnu")).status).toBe(404);
  });
});
