// Âge à l'acte : saisie, âge calculé dans la fiche, mariage, anciennes données. Données fictives.
import { readFileSync } from "node:fs";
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

const person = async (given: string, sex: string) => (await b.request("POST", "/api/persons", { given, surname: "Essai", sex })).json.id as string;
const event = async (body: Record<string, unknown>) => (await b.request("POST", "/api/events", body)).json.id as string;
const record = async (id: string) => (await b.request("GET", `/api/persons/${id}`)).json;

describe("age in a record", () => {
  it("keeps the age written in the record and computes it from the birth", async () => {
    const paul = await person("Paul", "M");
    await event({ personId: paul, type: "BIRT", date: "3 mai 1850" });
    const death = await event({ personId: paul, type: "DEAT", date: "1890", age: "âgé de 50 ans" });
    const burial = await event({ personId: paul, type: "BURI", date: "5 mai 1890" });

    let r = await record(paul);
    const byId = (id: string) => r.events.find((e: { id: string }) => e.id === id);
    expect(byId(death).age).toBe("50y");
    expect(byId(death).ages).toEqual([
      { role: "person", personId: paul, stated: "50y", computed: { value: null, minYears: 39, maxYears: 40 }, disagrees: true },
    ]);
    expect(byId(burial).ages).toEqual([{ role: "person", personId: paul, stated: null, computed: { value: "40y", minYears: 40, maxYears: 40 }, disagrees: false }]);
    // Pas d'âge calculé pour la naissance elle-même.
    expect(r.events.find((e: { type: string }) => e.type === "BIRT").ages).toEqual([]);

    // Corrigé, puis effacé.
    expect((await b.request("PATCH", `/api/events/${death}`, { age: "40 ans et 2 mois" })).status).toBe(200);
    r = await record(paul);
    expect(byId(death)).toMatchObject({ age: "40y 2m", ages: [{ stated: "40y 2m", disagrees: false }] });
    await b.request("PATCH", `/api/events/${death}`, { age: "" });
    r = await record(paul);
    expect(byId(death).age).toBeNull();

    // Ce qui n'est pas compris reste tel quel ; la modification part au journal de synchronisation.
    await b.request("PATCH", `/api/events/${death}`, { age: "majeur" });
    expect((await record(paul)).events.find((e: { id: string }) => e.id === death).age).toBe("majeur");
    const logged = t.store.db.prepare("SELECT payload FROM change_log WHERE row_id = ? ORDER BY seq DESC LIMIT 1").get(death) as { payload: string };
    expect(JSON.parse(logged.payload)).toMatchObject({ age: "majeur" });
  });

  it("gives the ages of both spouses at the marriage", async () => {
    const paul = await person("Paul", "M");
    await event({ personId: paul, type: "BIRT", date: "1850" });
    const wife = await b.request("POST", `/api/persons/${paul}/relatives`, { relation: "partner", newPerson: { given: "Anne", surname: "Exemple", sex: "F" }, kind: "married" });
    const anne = wife.json.personId as string;
    await event({ personId: anne, type: "BAPM", date: "12 mars 1853" });
    await event({ familyId: wife.json.familyId, type: "MARR", date: "20 juin 1875", husbandAge: "25 ans", wifeAge: "22 ans" });

    const marriage = (await record(paul)).unions[0].events[0];
    expect(marriage).toMatchObject({ husbandAge: "25y", wifeAge: "22y" });
    expect(marriage.ages).toEqual([
      { role: "husband", personId: paul, stated: "25y", computed: { value: null, minYears: 24, maxYears: 25 }, disagrees: false },
      { role: "wife", personId: anne, stated: "22y", computed: { value: "22y", minYears: 22, maxYears: 22 }, disagrees: false },
    ]);
  });

  it("moves the ages an older import put in the details into their own fields", async () => {
    const paul = await person("Paul", "M");
    const death = await event({ personId: paul, type: "DEAT", date: "1890" });
    const db = t.store.db;
    db.prepare("UPDATE events SET details = ? WHERE id = ?").run("Cause : fièvre\nÂge : 40y", death);
    // La migration 016, sans ses ALTER TABLE (les colonnes existent déjà ici).
    const sql = readFileSync(new URL("../src/db/migrations/016_event_ages.sql", import.meta.url), "utf8").replace(/^ALTER TABLE.*$/gm, "");
    db.exec(sql);
    expect(db.prepare("SELECT details, age FROM events WHERE id = ?").get(death)).toEqual({ details: "Cause : fièvre", age: "40y" });
  });
});

describe("« Cause : Y » left by an older import", () => {
  it("is removed, and only that line", async () => {
    const paul = await person("Paul", "M");
    const db = t.store.db;
    const cases = ["Cause : Y", "Cause : Y\nAdresse : 3 rue Fictive", "Jumeau\nCause : Y", "Cause : Yersiniose", "Cause : fièvre"];
    const ids: string[] = [];
    for (const details of cases) {
      const id = await event({ personId: paul, type: "EVEN", date: "1890" });
      db.prepare("UPDATE events SET details = ? WHERE id = ?").run(details, id);
      ids.push(id);
    }
    db.exec(readFileSync(new URL("../src/db/migrations/030_cause_y.sql", import.meta.url), "utf8"));
    const left = ids.map((id) => db.prepare("SELECT details FROM events WHERE id = ?").get(id)!.details);
    expect(left).toEqual([null, "Adresse : 3 rue Fictive", "Jumeau", "Cause : Yersiniose", "Cause : fièvre"]);
  });
});

describe("birth estimated from an age", () => {
  it("is given when no birth or baptism is dated, from the most precise record", async () => {
    const paul = await person("Paul", "M");
    await event({ personId: paul, type: "DEAT", date: "1890", age: "60 ans" });
    const wife = await b.request("POST", `/api/persons/${paul}/relatives`, { relation: "partner", newPerson: { given: "Anne", surname: "Exemple", sex: "F" }, kind: "married" });
    const marriage = await event({ familyId: wife.json.familyId, type: "MARR", date: "20 juin 1855", husbandAge: "25 ans" });

    expect((await record(paul)).estimatedBirth).toEqual({ date: "CAL 1829", eventId: marriage, eventType: "MARR", eventDate: "20 JUN 1855", age: "25y" });
    // La date de baptême connue, plus d'estimation.
    await event({ personId: paul, type: "BAPM", date: "1830" });
    expect((await record(paul)).estimatedBirth).toBeNull();
  });
});
