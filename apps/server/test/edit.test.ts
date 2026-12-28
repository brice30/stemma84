// Editing the tree: persons, events, notes. Fictional data only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => {
  t = await testServer();
});
afterEach(async () => {
  await t.close();
});

async function signedIn() {
  const b = browser(t.app);
  await b.request("POST", "/api/auth/setup", OWNER);
  return b;
}

describe("editing persons", () => {
  it("creates a person with names written as the preferences say, and changes it", async () => {
    const b = await signedIn();
    const created = await b.request("POST", "/api/persons", { given: "jean pierre", surname: "dupont", sex: "M" });
    expect(created.status).toBe(200);
    const id = created.json.id as string;

    let record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(record.names[0]).toMatchObject({ given: "Jean Pierre", surname: "DUPONT" });

    expect((await b.request("PATCH", `/api/persons/${id}`, { labels: { noDescendants: true }, isPrivate: true })).status).toBe(200);
    record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(record).toMatchObject({ isPrivate: true, labels: { noDescendants: true } });

    expect((await b.request("PATCH", `/api/persons/${id}`, { given: "", surname: "" })).json).toEqual({ error: "name_required" });
    expect((await b.request("POST", "/api/persons", { given: "", surname: "" })).json).toEqual({ error: "name_required" });

    // Every change is journaled for the synchronisation.
    const journal = t.store.db.prepare("SELECT table_name FROM change_log ORDER BY seq").all().map((r) => r.table_name);
    expect(journal).toEqual(["persons", "person_names", "events", "persons"]);
  });

  it("adds, changes and deletes events with dates typed in French", async () => {
    const b = await signedIn();
    const id = (await b.request("POST", "/api/persons", { given: "Louis", surname: "Dupont", sex: "M" })).json.id;

    const birth = await b.request("POST", "/api/events", { personId: id, type: "BIRT", date: "13 frimaire an II", placeName: "villeneuve-exemple" });
    expect(birth.status).toBe(200);
    await b.request("POST", "/api/events", { personId: id, type: "DEAT", date: "vers 1861", placeName: "Villeneuve-Exemple" });
    let record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(record.events.map((e: { dateText: string }) => e.dateText)).toEqual(["13 frimaire an II (3 décembre 1793)", "vers 1861"]);
    expect(record.events[0].place.short).toBe("Villeneuve-Exemple");
    // The second event found the place created by the first.
    expect((await b.request("GET", "/api/places")).json).toHaveLength(1);
    expect(record.years).toBe("1793 – v. 1861");

    expect((await b.request("PATCH", `/api/events/${birth.json.id}`, { date: "31 février 1793" })).json).toEqual({ error: "date_unreadable" });
    expect((await b.request("PATCH", `/api/events/${birth.json.id}`, { date: "3 décembre 1793", researchState: "done" })).status).toBe(200);
    record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(record.events[0]).toMatchObject({ date: "3 DEC 1793", dateText: "3 décembre 1793 (13 frimaire an II)", researchState: "done" });

    expect((await b.request("DELETE", `/api/events/${birth.json.id}`)).status).toBe(200);
    expect((await b.request("GET", `/api/persons/${id}`)).json.events).toHaveLength(1);
    expect((await b.request("DELETE", `/api/events/${birth.json.id}`)).status).toBe(404);
    expect((await b.request("POST", "/api/events", { personId: "inconnu", type: "BIRT" })).status).toBe(404);
    expect((await b.request("POST", "/api/events", { personId: id, type: "pas un type" })).status).toBe(400);
  });

  it("keeps free labels and the GPS position of the place detail", async () => {
    const b = await signedIn();
    const id = (await b.request("POST", "/api/persons", { given: "Jean", surname: "Fictif" })).json.id as string;
    expect((await b.request("PATCH", `/api/persons/${id}`, { tags: "Mort, À vérifier, Mort" })).status).toBe(200);
    const death = await b.request("POST", "/api/events", {
      personId: id, type: "DEAT", placeName: "Villeneuve-Exemple", placeDetail: "Le Moulin", placeDetailGps: "43,6754 ; 4,6222", tags: ["Mort"],
    });
    expect(death.status).toBe(200);
    let record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(record.tags).toEqual(["Mort", "À vérifier"]);
    const deat = () => record.events.find((e: { type: string }) => e.type === "DEAT");
    expect(deat()).toMatchObject({ tags: ["Mort"], placeDetailGps: "43.6754, 4.6222", map: { latitude: 43.6754, longitude: 4.6222, exact: true } });

    expect((await b.request("PATCH", `/api/events/${death.json.id}`, { placeDetailGps: "nord" })).json).toEqual({ error: "bad_gps" });
    await b.request("PATCH", `/api/events/${death.json.id}`, { placeDetailGps: "", tags: "" });
    record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(deat()).toMatchObject({ tags: [], placeDetailGps: null });
  });

  it("adds notes and deletes a person with what belongs to them", async () => {
    const b = await signedIn();
    const id = (await b.request("POST", "/api/persons", { given: "Anne", surname: "Lefèvre", sex: "F" })).json.id;
    const note = (await b.request("POST", "/api/notes", { personId: id, text: "Une note fictive." })).json.id;
    await b.request("PATCH", `/api/notes/${note}`, { text: "Note corrigée." });
    await b.request("POST", "/api/events", { personId: id, type: "BIRT", date: "1800" });
    expect((await b.request("GET", `/api/persons/${id}`)).json.notes[0].text).toBe("Note corrigée.");

    expect((await b.request("DELETE", `/api/persons/${id}`)).status).toBe(200);
    expect((await b.request("GET", `/api/persons/${id}`)).status).toBe(404);
    expect((await b.request("GET", "/api/persons")).json).toEqual([]);
    const living = t.store.db.prepare("SELECT COUNT(*) AS n FROM events WHERE deleted_at IS NULL").get();
    expect(living?.n).toBe(0);
  });

  it("gives a person several occupations, with or without a date", async () => {
    const b = await signedIn();
    const id = (await b.request("POST", "/api/persons", { given: "Louis", surname: "Martin", sex: "M" })).json.id;
    await b.request("POST", "/api/events", { personId: id, type: "OCCU", label: "Laboureur" });
    await b.request("POST", "/api/events", { personId: id, type: "OCCU", label: "Cultivateur", date: "1860" });
    const record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(record.occupations.sort()).toEqual(["Cultivateur", "Laboureur"]);
    // Une profession n'est pas une recherche en cours.
    expect(record.events.every((e: { type: string; researchState: string }) => e.type !== "OCCU" || e.researchState === "none")).toBe(true);
  });
});
