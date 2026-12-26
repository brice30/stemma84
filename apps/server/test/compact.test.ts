// Arbre compact : descendance d'un ancêtre, âges au décès, lieux abrégés, liens de parenté. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ageBetween } from "../src/routes/compact.ts";
import { compactRelations, layoutCompact, type CompactData } from "../../web/src/tree/compact.ts";
import { kinshipName } from "../../web/src/tree/kinshipName.ts";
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
const relative = async (id: string, body: unknown) => (await b.request("POST", `/api/persons/${id}/relatives`, body)).json;

describe("affichage complet", () => {
  it("donne tous les individus, même isolés, et les sources du couple sur la fiche", async () => {
    const paul = await person("Paul", "Exemple", "M");
    const seule = await person("Ada", "Isolée", "F");
    const lise = await relative(paul, { relation: "partner", newPerson: { given: "Lise", surname: "Modèle", sex: "F" } });
    const enfant = await relative(paul, { relation: "child", familyId: lise.familyId, newPerson: { given: "Tom", surname: "Exemple", sex: "M" } });
    const full = (await b.request("GET", "/api/tree/full")).json;
    expect(Object.keys(full.people).sort()).toEqual([paul, seule, lise.personId, enfant.personId].sort());
    expect(full.families).toEqual([{ id: lise.familyId, partners: expect.arrayContaining([paul, lise.personId]), children: [enfant.personId], marriageYear: null, marriagePlace: null }]);

    await b.request("POST", "/api/citations", { familyId: lise.familyId, newSource: { title: "Livret de famille", kind: "other" } });
    expect((await b.request("GET", `/api/persons/${paul}`)).json.unions[0].citations).toEqual([expect.objectContaining({ title: "Livret de famille" })]);
  });
});

describe("âge au décès", () => {
  it("compte les années révolues, et dit quand il est approché", () => {
    expect(ageBetween("1825-03-12", "1890-03-11")).toEqual({ age: 64, approx: false });
    expect(ageBetween("1825-03-12", "1890-03-12")).toEqual({ age: 65, approx: false });
    expect(ageBetween("1825-00-00", "1890-05-01")).toEqual({ age: 65, approx: true });
    expect(ageBetween(null, "1890-05-01")).toBeNull();
  });
});

describe("noms des liens", () => {
  it("écrit les générations lointaines avec un multiplicateur", () => {
    expect(kinshipName(0, 4, false, "M")).toBe("arrière-arrière-grand-père");
    expect(kinshipName(0, 6, false, "F")).toBe("4 × arrière-grand-mère");
    expect(kinshipName(5, 0, false, "M")).toBe("3 × arrière-petit-fils");
  });
});

describe("arbre compact", () => {
  it("part de l'ancêtre le plus lointain de la lignée paternelle et nomme les liens", async () => {
    // Pierre et Anne ont Jean et Marc ; Jean épouse Rose et a Louis (la référence) ; Marc a Paul.
    const pierre = await person("Pierre", "Dupont", "M");
    const anne = await person("Anne", "Lefèvre", "F");
    const couple = await relative(pierre, { relation: "partner", personId: anne, kind: "married" });
    await b.request("POST", "/api/events", { familyId: couple.familyId, type: "MARR", date: "1820", placeName: "Villeneuve-Exemple" });
    const jean = (await relative(pierre, { relation: "child", familyId: couple.familyId, newPerson: { given: "Jean", surname: "Dupont", sex: "M" } })).personId;
    const marc = (await relative(pierre, { relation: "child", familyId: couple.familyId, newPerson: { given: "Marc", surname: "Dupont", sex: "M" } })).personId;
    const rose = (await relative(jean, { relation: "partner", newPerson: { given: "Rose", surname: "Martin", sex: "F" }, kind: "married" }));
    const louis = (await relative(jean, { relation: "child", familyId: rose.familyId, newPerson: { given: "Louis", surname: "Dupont", sex: "M" } })).personId;
    const paul = (await relative(marc, { relation: "child", newPerson: { given: "Paul", surname: "Dupont", sex: "M" } })).personId;
    await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" });
    await b.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "11 mars 1890" });

    const r = await b.request("GET", `/api/tree/compact?ref=${louis}`);
    expect(r.status).toBe(200);
    const data = r.json as CompactData;
    expect(data.topId).toBe(pierre);
    expect(data.tops[0]).toMatchObject({ id: pierre, generation: 3, line: "father" });
    expect(data.people[jean]).toMatchObject({ birthYear: "1825", deathYear: "1890", ageAtDeath: 64, ageApprox: false });
    expect(data.root!.unions[0]).toMatchObject({ partnerId: anne, marriageYear: "1820" });
    expect(data.root!.unions[0]!.marriagePlace).toContain("Villeneuve-Exemple");

    const names = compactRelations(data);
    expect(names[pierre]).toBe("grand-père");
    expect(names[anne]).toBe("grand-mère");
    expect(names[jean]).toBe("père");
    expect(names[rose.personId]).toBe("mère");
    expect(names[marc]).toBe("oncle");
    expect(names[paul]).toBe("cousin germain");
    expect(names[louis]).toBeUndefined();
    // Une seconde épouse du père, sans enfant de la lignée : nommée d'après son mari.
    const claire = (await relative(jean, { relation: "partner", newPerson: { given: "Claire", surname: "Morel", sex: "F" }, kind: "married" })).personId;
    const again = (await b.request("GET", `/api/tree/compact?ref=${louis}`)).json as CompactData;
    expect(compactRelations(again)[claire]).toBe("épouse du père");

    const layout = layoutCompact(data, (u) => u.marriageYear ?? "")!;
    expect(layout.boxes).toHaveLength(7);
    // Les cases ne se chevauchent pas.
    for (const [i, p] of layout.boxes.entries())
      for (const q of layout.boxes.slice(i + 1)) expect(p.y !== q.y || Math.abs(p.x - q.x) >= 156).toBe(true);
    expect(layout.labels.find((l) => l.text === "1820")).toBeTruthy();
    // La personne de référence est le point de départ de l'écran.
    const ref = layout.boxes.find((x) => x.id === louis)!;
    expect(layout.focus.y).toBeGreaterThan(ref.y);

    // Un autre ancêtre de départ, choisi dans la liste.
    expect((await b.request("GET", `/api/tree/compact?ref=${louis}&top=${jean}`)).json.root.id).toBe(jean);
  });
});
