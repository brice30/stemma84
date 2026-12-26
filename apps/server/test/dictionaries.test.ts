// Dictionnaires de l'arbre : prénoms, professions, dépôts d'archives. Arbre fictif.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { splitStoredOccupations } from "../src/persons/occupations.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => t.close());

const person = async (given: string, sex: string) => (await owner.request("POST", "/api/persons", { given, surname: "Fictif", sex })).json.id as string;

describe("dictionnaires", () => {
  it("liste les prénoms et corrige une orthographe partout, guillemets du prénom usuel gardés", async () => {
    const a = await person("Jean Batiste", "M");
    const b = await person('Pierre "Batiste"', "M");
    await person("Marie", "M");
    const list = (await owner.request("GET", "/api/dictionaries/given-names")).json as { name: string; persons: number; male: number; female: number }[];
    expect(list.map((g) => g.name)).toEqual(["Batiste", "Jean", "Marie", "Pierre"]);
    expect(list.find((g) => g.name === "Marie")).toMatchObject({ persons: 1, male: 1, female: 0 });

    const done = await owner.request("POST", "/api/dictionaries/given-names/rename", { from: "batiste", to: "baptiste" });
    expect(done.json).toEqual({ changed: 2 });
    expect((await owner.request("GET", `/api/persons/${a}`)).json.names[0].given).toBe("Jean Baptiste");
    expect((await owner.request("GET", `/api/persons/${b}`)).json.names[0].given).toBe('Pierre "Baptiste"');
    expect((await owner.request("POST", "/api/dictionaries/given-names/rename", { from: "Jean", to: "Jean Paul" })).status).toBe(400);
  });

  it("liste les professions et en corrige une dans les événements et les fiches", async () => {
    const a = await person("Jean", "M");
    await owner.request("POST", "/api/events", { personId: a, type: "OCCU", label: "cultivateur", date: "1850" });
    await owner.request("POST", "/api/events", { personId: a, type: "OCCU", label: "Cultivateur", date: "1860" });
    await owner.request("PATCH", `/api/persons/${a}`, { occupation: "cultivateur" });
    const list = (await owner.request("GET", "/api/dictionaries/occupations")).json;
    expect(list).toEqual([expect.objectContaining({ events: 2, persons: 1 })]);
    expect((await owner.request("POST", "/api/dictionaries/occupations/rename", { from: "CULTIVATEUR", to: "Laboureur" })).json).toEqual({ changed: 3 });
    expect((await owner.request("GET", "/api/dictionaries/occupations")).json).toEqual([expect.objectContaining({ name: "Laboureur", events: 2, persons: 1 })]);
  });

  it("donne un événement par métier : saisie, modification, remplacement et professions déjà enregistrées", async () => {
    const a = await person("Jean", "M");
    const jobs = async () => (await owner.request("GET", `/api/persons/${a}`)).json.occupations as string[];
    const names = async () => ((await owner.request("GET", "/api/dictionaries/occupations")).json as { name: string }[]).map((o) => o.name);
    const id = (await owner.request("POST", "/api/events", { personId: a, type: "OCCU", label: "Menuisier, Cultivateur", date: "1850" })).json.id as string;
    expect((await jobs()).sort()).toEqual(["Cultivateur", "Menuisier"]);
    await owner.request("PATCH", `/api/events/${id}`, { label: "Menuisier - Meunier" });
    expect(await names()).toEqual(["Cultivateur", "Menuisier", "Meunier"]);
    await owner.request("POST", "/api/dictionaries/occupations/rename", { from: "Meunier", to: "Berger, Boucher" });
    expect(await names()).toEqual(["Berger", "Boucher", "Cultivateur", "Menuisier"]);

    // Enregistrée avant la séparation, avec une source, un détail, et un métier déjà présent à cette date.
    await owner.request("POST", "/api/citations", { eventId: id, newSource: { title: "Recensement fictif", kind: "census" } });
    const db = t.store.realDb;
    db.prepare("UPDATE events SET label = 'Sabotier, Tisserand, Cultivateur', details = 'Lu dans un acte' WHERE id = ?").run(id);
    expect(splitStoredOccupations(db)).toBe(1);
    expect(splitStoredOccupations(db)).toBe(0);
    const rows = db
      .prepare(
        `SELECT e.label, e.date_gedcom AS date, e.details, (SELECT COUNT(*) FROM citations c WHERE c.event_id = e.id AND c.deleted_at IS NULL) AS cited
         FROM events e WHERE e.type = 'OCCU' AND e.deleted_at IS NULL ORDER BY e.label`,
      )
      .all()
      .map((r) => ({ ...r }));
    expect(rows).toEqual([
      { label: "Berger", date: "1850", details: null, cited: 0 },
      { label: "Boucher", date: "1850", details: null, cited: 0 },
      { label: "Cultivateur", date: "1850", details: null, cited: 0 },
      { label: "Sabotier", date: "1850", details: "Lu dans un acte", cited: 1 },
      { label: "Tisserand", date: "1850", details: null, cited: 1 },
    ]);
  });

  it("modifie, fusionne et supprime les dépôts ; crée le dépôt d'une source sans doublon", async () => {
    const ad = (await owner.request("POST", "/api/repositories", { name: "Archives départementales de l'Exemple", kind: "AD", departmentCode: "99" })).json.id as string;
    // Le même nom : le dépôt existant, pas un second.
    expect((await owner.request("POST", "/api/repositories", { name: "archives départementales de l'exemple", kind: "AD" })).json.id).toBe(ad);
    const created = (await owner.request("POST", "/api/sources", { title: "Acte", kind: "civil", newRepository: { name: "Archives municipales de Villefictive", kind: "AM" } })).json.id as string;
    const am = (await owner.request("GET", `/api/sources/${created}`)).json.repositoryId as string;
    expect(am).toBeTruthy();
    expect((await owner.request("POST", "/api/sources", { title: "Acte 2", kind: "civil", newRepository: { name: "Archives municipales de Villefictive" } })).status).toBe(200);
    let repos = (await owner.request("GET", "/api/repositories")).json as { id: string; name: string; sources: number }[];
    expect(repos.map((r) => [r.name, r.sources])).toEqual([["Archives départementales de l'Exemple", 0], ["Archives municipales de Villefictive", 2]]);

    expect((await owner.request("PATCH", `/api/repositories/${ad}`, { email: "pas une adresse" })).status).toBe(422);
    expect((await owner.request("PATCH", `/api/repositories/${ad}`, { website: "https://archives.example.org", email: "contact@example.org" })).status).toBe(200);
    expect((await owner.request("DELETE", `/api/repositories/${am}`)).status).toBe(422);
    expect((await owner.request("POST", `/api/repositories/${am}/merge`, { into: ad })).json).toEqual({ ok: true, moved: 2 });
    repos = (await owner.request("GET", "/api/repositories")).json;
    expect(repos).toEqual([expect.objectContaining({ id: ad, sources: 2, website: "https://archives.example.org", email: "contact@example.org" })]);
    const empty = (await owner.request("POST", "/api/repositories", { name: "Dépôt vide" })).json.id as string;
    expect((await owner.request("DELETE", `/api/repositories/${empty}`)).status).toBe(200);
  });
});
