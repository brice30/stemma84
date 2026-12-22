// Recherches à faire et corrections : saisie, liste, création automatique. Données fictives.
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

const person = async (given: string, surname: string) => (await b.request("POST", "/api/persons", { given, surname, sex: "M" })).json.id as string;

describe("recherches à faire", () => {
  it("ajoute, liste, modifie et supprime une recherche", async () => {
    const jean = await person("Jean", "Dupont");
    const created = await b.request("POST", "/api/research", {
      personId: jean,
      eventType: "BIRT",
      expectedDate: "vers 1825",
      departmentCode: "30",
      whereToSearch: "Villeneuve-Exemple",
      register: "NMD 1820-1830",
      priority: 2,
      url: "https://archives.example.org/registre",
    });
    expect(created.status).toBe(200);

    let list = (await b.request("GET", "/api/research")).json;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ people: [{ id: jean, name: "DUPONT Jean" }], eventType: "BIRT", priority: 2, status: "todo", origin: "Saisie", departmentCode: "30" });

    await b.request("PATCH", `/api/research/${created.json.id}`, { status: "found", foundCallNumber: "5 E 1234" });
    list = (await b.request("GET", "/api/research")).json;
    expect(list[0]).toMatchObject({ status: "found", foundCallNumber: "5 E 1234" });

    expect((await b.request("PATCH", `/api/research/${created.json.id}`, { status: "fini" })).status).toBe(400);
    expect((await b.request("PATCH", `/api/research/${created.json.id}`, { url: "javascript:alert(1)" })).json.error).toBe("bad_url");
    expect((await b.request("POST", "/api/research", { eventType: "BIRT" })).status).toBe(400);

    await b.request("DELETE", `/api/research/${created.json.id}`, {});
    expect((await b.request("GET", "/api/research")).json).toHaveLength(0);
  });

  it("crée une recherche pour chaque acte sans source, une seule fois", async () => {
    const jean = await person("Jean", "Dupont");
    const birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825", placeName: "Villeneuve-Exemple" })).json.id;
    await b.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "1890" });
    // Une résidence n'est pas un acte : pas de recherche.
    await b.request("POST", "/api/events", { personId: jean, type: "RESI", date: "1851" });
    // Un acte déjà sourcé : pas de recherche.
    const anne = await person("Anne", "Lefèvre");
    const sourced = (await b.request("POST", "/api/events", { personId: anne, type: "BIRT" })).json.id;
    await b.request("POST", "/api/citations", { eventId: sourced, newSource: { title: "Acte" } });
    // Un acte aux recherches terminées : pas de recherche.
    await b.request("POST", "/api/events", { personId: anne, type: "DEAT", researchState: "done" });

    expect((await b.request("POST", "/api/research/generate", { dryRun: true })).json).toEqual({ count: 2 });
    expect((await b.request("GET", "/api/research")).json).toHaveLength(0);

    expect((await b.request("POST", "/api/research/generate", {})).json).toEqual({ count: 2 });
    const list = (await b.request("GET", "/api/research")).json;
    expect(list.map((r: { eventType: string }) => r.eventType).sort()).toEqual(["BIRT", "DEAT"]);
    expect(list.find((r: { eventType: string }) => r.eventType === "BIRT")).toMatchObject({ origin: "Acte sans source", expectedDate: "12 MAR 1825", whereToSearch: "Villeneuve-Exemple", status: "todo" });

    // Une seconde fois : rien de nouveau.
    expect((await b.request("POST", "/api/research/generate", {})).json).toEqual({ count: 0 });
    expect(birth).toBeTruthy();
  });
});

describe("corrections", () => {
  it("ajoute une correction sur une personne ou un événement et la suit", async () => {
    const jean = await person("Jean", "Dupont");
    const death = (await b.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "1890" })).json.id;

    expect((await b.request("POST", "/api/corrections", { personId: jean })).json.error).toBe("problem_required");
    const onPerson = await b.request("POST", "/api/corrections", { personId: jean, problem: "Deux dates de naissance différentes", proposedFix: "Garder 1825" });
    const onEvent = await b.request("POST", "/api/corrections", { eventId: death, problem: "Lieu de décès à vérifier", reference: "Table décennale" });
    expect(onPerson.status).toBe(200);
    expect(onEvent.status).toBe(200);

    const list = (await b.request("GET", "/api/corrections")).json;
    expect(list).toHaveLength(2);
    expect(list[1]).toMatchObject({ eventType: "DEAT", people: [{ id: jean, name: "DUPONT Jean" }], status: "todo" });

    await b.request("PATCH", `/api/corrections/${onPerson.json.id}`, { status: "in_progress", checkedOn: "Sur l'acte" });
    expect((await b.request("GET", "/api/corrections")).json[0]).toMatchObject({ status: "in_progress", checkedOn: "Sur l'acte" });

    // La pastille de la fiche compte les corrections ouvertes.
    expect((await b.request("GET", `/api/persons/${jean}`)).json.pending).toEqual({ research: 0, corrections: 2 });
  });
});

describe("actions groupées", () => {
  it("change le statut ou la priorité de plusieurs recherches, puis les supprime", async () => {
    const jean = await person("Jean", "Dupont");
    const ids: string[] = [];
    for (const eventType of ["BIRT", "MARR", "DEAT"]) ids.push((await b.request("POST", "/api/research", { personId: jean, eventType })).json.id);

    const done = await b.request("POST", "/api/research/bulk", { ids: ids.slice(0, 2), status: "in_progress", priority: 1 });
    expect(done.json).toEqual({ count: 2 });
    let list = (await b.request("GET", "/api/research")).json as { id: string; status: string; priority: number }[];
    expect(list.filter((r) => r.status === "in_progress" && r.priority === 1)).toHaveLength(2);
    expect(list.find((r) => r.id === ids[2])).toMatchObject({ status: "todo", priority: 3 });

    // Seuls le statut et la priorité changent d'un coup : le reste est ignoré.
    expect((await b.request("POST", "/api/research/bulk", { ids, notes: "écrasé" })).status).toBe(400);
    expect((await b.request("POST", "/api/research/bulk", { ids, status: "fini" })).status).toBe(400);
    expect((await b.request("POST", "/api/research/bulk", { ids: [], status: "found" })).status).toBe(400);
    expect((await b.request("POST", "/api/research/bulk", { ids: "tout", status: "found" })).status).toBe(400);

    expect((await b.request("POST", "/api/research/bulk", { ids: [ids[0], ids[1], "inconnu"], delete: true })).json).toEqual({ count: 2 });
    list = (await b.request("GET", "/api/research")).json;
    expect(list.map((r) => r.id)).toEqual([ids[2]]);
  });

  it("change le statut de plusieurs corrections", async () => {
    const jean = await person("Jean", "Dupont");
    const a = (await b.request("POST", "/api/corrections", { personId: jean, problem: "Date douteuse" })).json.id;
    const c = (await b.request("POST", "/api/corrections", { personId: jean, problem: "Lieu à vérifier" })).json.id;
    expect((await b.request("POST", "/api/corrections/bulk", { ids: [a, c], status: "found" })).json).toEqual({ count: 2 });
    const list = (await b.request("GET", "/api/corrections")).json as { status: string }[];
    expect(list.every((r) => r.status === "found")).toBe(true);
  });

  it("purge les recherches et corrections terminées, jamais celles à faire ou en cours", async () => {
    const jean = await person("Jean", "Dupont");
    for (const endpoint of ["/api/research", "/api/corrections"]) {
      const make = async (status: string) => {
        const id = (await b.request("POST", endpoint, { personId: jean, problem: "Essai", eventType: "BIRT" })).json.id as string;
        await b.request("PATCH", `${endpoint}/${id}`, { status });
        return id;
      };
      const todo = await make("todo");
      const going = await make("in_progress");
      const found = await make("found");
      const lost = await make("not_found");

      expect((await b.request("POST", `${endpoint}/purge`, { statuses: ["todo"] })).status).toBe(400);
      // Compter d'abord : les identifiants servent à cocher les lignes dans le tableau.
      const dry = (await b.request("POST", `${endpoint}/purge`, { dryRun: true })).json;
      expect(dry.count).toBe(2);
      expect(new Set(dry.ids)).toEqual(new Set([found, lost]));
      // Rien n'a plus de 30 jours.
      expect((await b.request("POST", `${endpoint}/purge`, { olderThanDays: 30 })).json.count).toBe(0);
      expect((await b.request("POST", `${endpoint}/purge`, { statuses: ["not_found"] })).json.count).toBe(1);
      const left = ((await b.request("GET", endpoint)).json as { id: string }[]).map((r) => r.id);
      expect(new Set(left)).toEqual(new Set([todo, going, found]));
    }
  });
});
