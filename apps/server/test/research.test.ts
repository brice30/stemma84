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

    expect((await b.request("POST", "/api/research/bulk", { ids: [ids[0], ids[1], "inconnu"], delete: true })).json).toEqual({ count: 2, revisionId: expect.any(String) });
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

describe("se débarrasser des recherches trouvées", () => {
  it("supprime les trouvées sans toucher à l'acte ni à sa source, garde les introuvables, ne les recrée pas, et s'annule", async () => {
    const jean = await person("Jean", "Fictif");
    const birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "1825" })).json.id as string;
    await b.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "1890" });
    await b.request("POST", "/api/research/generate", {});
    const { sourceId } = (await b.request("POST", "/api/citations", { eventId: birth, newSource: { title: "Acte", kind: "civil", callNumber: "3E 1234" } })).json;
    const rows = async () => (await b.request("GET", "/api/research")).json as { id: string; eventType: string; status: string }[];
    const death = (await rows()).find((r) => r.eventType === "DEAT")!;
    await b.request("PATCH", `/api/research/${death.id}`, { status: "not_found", notes: "Cherché dans les tables 1883-1892" });

    const done = (await b.request("POST", "/api/research/purge", { statuses: ["found"] })).json;
    expect(done).toEqual({ count: 1, revisionId: expect.any(String) });
    expect(await rows()).toEqual([expect.objectContaining({ id: death.id, status: "not_found" })]);
    // L'événement, la source et la citation restent.
    const source = (await b.request("GET", `/api/sources/${sourceId}`)).json;
    expect(source.citations).toHaveLength(1);
    expect((await b.request("GET", `/api/persons/${jean}`)).json.events.map((e: { id: string }) => e.id)).toContain(birth);

    // L'acte a une source : ni « Actualiser », ni « Rattraper » ne refont la recherche.
    expect((await b.request("POST", "/api/research/generate", {})).json).toEqual({ count: 0 });
    await b.request("POST", "/api/research/reconcile", { dryRun: false });
    expect(await rows()).toHaveLength(1);

    // Dans l'historique, et annulable.
    const history = (await b.request("GET", "/api/revisions")).json.revisions as { id: string; subjects: { table: string; eventType?: string }[] }[];
    expect(history.find((r) => r.id === done.revisionId)!.subjects).toEqual([{ table: "research_tasks", name: "Jean FICTIF", eventType: "BIRT" }]);
    expect((await b.request("POST", `/api/revisions/${done.revisionId}/undo`, {})).status).toBe(200);
    expect((await rows()).map((r) => r.status).sort()).toEqual(["found", "not_found"]);
  });

  it("supprime une liste de recherches en une seule révision", async () => {
    const jean = await person("Jean", "Fictif");
    const ids: string[] = [];
    for (const eventType of ["BIRT", "MARR", "DEAT"]) ids.push((await b.request("POST", "/api/research", { personId: jean, eventType })).json.id);
    const done = (await b.request("POST", "/api/research/delete", { ids: ids.slice(0, 2) })).json;
    expect(done.count).toBe(2);
    expect(((await b.request("GET", "/api/research")).json as { id: string }[]).map((r) => r.id)).toEqual([ids[2]]);
    expect((await b.request("POST", "/api/research/delete", { ids: ids.slice(0, 2) })).status).toBe(404);
    expect((await b.request("POST", "/api/research/delete", {})).status).toBe(400);
    await b.request("POST", `/api/revisions/${done.revisionId}/undo`, {});
    expect((await b.request("GET", "/api/research")).json).toHaveLength(3);
  });
});

describe("recherches fermées par la source de l'acte", () => {
  const event = async (body: Record<string, unknown>) => (await b.request("POST", "/api/events", body)).json.id as string;
  const cite = async (eventId: string, source: Record<string, unknown> = {}) =>
    (await b.request("POST", "/api/citations", { eventId, newSource: { title: "Acte", kind: "civil", callNumber: "5 E 12", view: "71", recordNumber: "34", ...source } })).json as { id: string; sourceId: string };
  const task = async (id: string) => ((await b.request("GET", "/api/research")).json as Record<string, unknown>[]).find((r) => r.id === id)!;
  const researchState = async (personId: string, eventId: string) =>
    ((await b.request("GET", `/api/persons/${personId}`)).json.events as { id: string; researchState: string }[]).find((e) => e.id === eventId)!.researchState;

  it("ferme la recherche d'un acte sans date quand il est cité, puis la rouvre quand la citation est retirée", async () => {
    const jean = await person("Jean", "Fictif");
    const birth = await event({ personId: jean, type: "BIRT" });
    // Une recherche saisie à la main, sans eventId ni date : l'acte est retrouvé par la personne et le type.
    const id = (await b.request("POST", "/api/research", { personId: jean, eventType: "BIRT" })).json.id as string;
    expect((await b.request("GET", `/api/persons/${jean}`)).json.pending.research).toBe(1);

    const cited = await cite(birth);
    expect(await task(id)).toMatchObject({ status: "found", eventId: birth, resultSourceId: cited.sourceId, foundCallNumber: "cote 5 E 12, vue 71, acte n° 34" });
    expect(await researchState(jean, birth)).toBe("done");
    expect((await b.request("GET", `/api/persons/${jean}`)).json.pending.research).toBe(0);

    await b.request("DELETE", `/api/citations/${cited.id}`, {});
    expect(await task(id)).toMatchObject({ status: "todo", resultSourceId: null, foundCallNumber: null });
    expect(await researchState(jean, birth)).toBe("to_do");
    expect((await b.request("GET", `/api/persons/${jean}`)).json.pending.research).toBe(1);
  });

  it("deux mariages : la date départage ; sans elle, rien n'est fermé", async () => {
    const jean = await person("Jean", "Fictif");
    const first = (await b.request("POST", `/api/persons/${jean}/relatives`, { relation: "partner", newPerson: { given: "Anne", surname: "Exemple", sex: "F" }, kind: "married" })).json.familyId as string;
    const second = (await b.request("POST", `/api/persons/${jean}/relatives`, { relation: "partner", newPerson: { given: "Rose", surname: "Exemple", sex: "F" }, kind: "married" })).json.familyId as string;
    const m1 = await event({ familyId: first, type: "MARR", date: "1850" });
    const m2 = await event({ familyId: second, type: "MARR", date: "1862" });
    // Recherches notées sur la personne : l'une datée de 1862, l'autre sans date.
    const dated = (await b.request("POST", "/api/research", { personId: jean, eventType: "MARR", expectedDate: "1862" })).json.id as string;
    const undated = (await b.request("POST", "/api/research", { personId: jean, eventType: "MARR" })).json.id as string;
    // Une recherche du couple : son mariage seul.
    const couple = (await b.request("POST", "/api/research", { familyId: first, eventType: "MARR" })).json.id as string;

    await cite(m2);
    expect(await task(dated)).toMatchObject({ status: "found", eventId: m2 });
    expect(await task(undated)).toMatchObject({ status: "todo" });
    expect(await task(couple)).toMatchObject({ status: "todo" });
    await cite(m1);
    expect(await task(couple)).toMatchObject({ status: "found", eventId: m1 });
    expect(await task(undated)).toMatchObject({ status: "todo" });
  });

  it("ne confond pas deux homonymes, ni une date qui contredit l'acte", async () => {
    const a = await person("Jean", "Fictif");
    const b2 = await person("Jean", "Fictif");
    const birthA = await event({ personId: a, type: "BIRT", date: "1825" });
    const taskB = (await b.request("POST", "/api/research", { personId: b2, eventType: "BIRT" })).json.id as string;
    const wrongYear = (await b.request("POST", "/api/research", { personId: a, eventType: "BIRT", expectedDate: "1840" })).json.id as string;
    await cite(birthA);
    expect(await task(taskB)).toMatchObject({ status: "todo" });
    expect(await task(wrongYear)).toMatchObject({ status: "todo" });
  });

  it("rattrapage : liste d'abord sans rien changer, puis ferme avec une sauvegarde ; aucune recherche supprimée", async () => {
    const jean = await person("Jean", "Fictif");
    const birth = await event({ personId: jean, type: "BIRT", date: "1825" });
    const death = await event({ personId: jean, type: "DEAT", date: "1890" });
    expect((await b.request("POST", "/api/research/generate", {})).json).toEqual({ count: 2 });
    // Sources ajoutées sans passer par les règles (comme avant cette version) : on les simule
    // en remettant les recherches à faire après la citation.
    await cite(birth);
    const ids = ((await b.request("GET", "/api/research")).json as { id: string }[]).map((r) => r.id);
    await b.request("POST", "/api/research/bulk", { ids, status: "todo" });

    const preview = (await b.request("POST", "/api/research/reconcile", { dryRun: true })).json;
    expect(preview.items).toEqual([expect.objectContaining({ eventId: birth, eventType: "BIRT", people: [{ id: jean, name: "FICTIF Jean" }], reference: "cote 5 E 12, vue 71, acte n° 34" })]);
    expect(((await b.request("GET", "/api/research")).json as { status: string }[]).every((r) => r.status === "todo")).toBe(true);

    const before = (await b.request("GET", "/api/backups")).json.backups.length as number;
    const applied = (await b.request("POST", "/api/research/reconcile", { dryRun: false })).json;
    expect(applied.items).toHaveLength(1);
    expect((await b.request("GET", "/api/backups")).json.backups.length).toBe(before + 1);
    const after = (await b.request("GET", "/api/research")).json as { eventType: string; status: string; eventId: string }[];
    expect(after).toHaveLength(2);
    expect(after.find((r) => r.eventType === "BIRT")).toMatchObject({ status: "found" });
    expect(after.find((r) => r.eventType === "DEAT")).toMatchObject({ status: "todo", eventId: death });
  });

  it("rattrapage : ne ferme que les recherches choisies", async () => {
    const jean = await person("Jean", "Fictif");
    const birth = await event({ personId: jean, type: "BIRT", date: "1825" });
    const death = await event({ personId: jean, type: "DEAT", date: "1890" });
    await b.request("POST", "/api/research/generate", {});
    await cite(birth);
    await cite(death);
    const tasks = (await b.request("GET", "/api/research")).json as { id: string; eventType: string }[];
    await b.request("POST", "/api/research/bulk", { ids: tasks.map((r) => r.id), status: "todo" });
    for (const ids of [[], "tout", [3]]) expect((await b.request("POST", "/api/research/reconcile", { dryRun: false, ids })).status).toBe(400);
    const chosen = tasks.find((r) => r.eventType === "DEAT")!.id;
    expect((await b.request("POST", "/api/research/reconcile", { dryRun: false, ids: [chosen] })).json.items.map((i: { id: string }) => i.id)).toEqual([chosen]);
    const after = (await b.request("GET", "/api/research")).json as { eventType: string; status: string }[];
    expect(Object.fromEntries(after.map((r) => [r.eventType, r.status]))).toEqual({ BIRT: "todo", DEAT: "found" });
    // Celle qu'on a gardée ouverte est proposée de nouveau.
    expect((await b.request("POST", "/api/research/reconcile", { dryRun: true })).json.items).toHaveLength(1);
  });
});
