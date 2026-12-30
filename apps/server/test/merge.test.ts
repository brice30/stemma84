// Fusion de deux personnes : comparaison détail par détail, choix, réunion des
// événements, unions et filiations, annulation. Données fictives uniquement.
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
const event = async (personId: string, type: string, date: string, placeName?: string) =>
  (await b.request("POST", "/api/events", { personId, type, date, placeName })).json.id as string;

describe("fusion de deux personnes", () => {
  it("compare, exige chaque choix et la confirmation, puis réunit tout dans la personne 1", async () => {
    const a = await person("Jean", "Dupont", "M");
    const bis = await person("Jean", "Dupond", "U");
    const birthA = await event(a, "BIRT", "12 mars 1825", "Villeneuve-Exemple");
    await b.request("POST", "/api/citations", { eventId: birthA, newSource: { title: "Acte fictif de naissance", kind: "civil" }, evidence: "direct" });
    await event(bis, "BIRT", "12 mars 1825", "Bourg-Exemple");
    await event(bis, "DEAT", "1880");
    await event(a, "OCCU", "", undefined);
    // Le même mariage, saisi deux fois, avec un enfant de chaque côté.
    const rose = await person("Rose", "Fictive", "F");
    const u1 = (await relative(a, { relation: "partner", personId: rose, kind: "married" })).json.familyId;
    const u2 = (await relative(bis, { relation: "partner", personId: rose, kind: "married" })).json.familyId;
    await relative(a, { relation: "child", familyId: u1, newPerson: { given: "Paul", surname: "Dupont", sex: "M" } });
    await relative(bis, { relation: "child", familyId: u2, newPerson: { given: "Louis", surname: "Dupont", sex: "M" } });
    // Les parents ne sont connus que du doublon.
    await relative(bis, { relation: "father", newPerson: { given: "Pierre", surname: "Dupond" } });

    const cmp = (await b.request("GET", `/api/persons/${a}/merge/${bis}`)).json;
    expect(cmp.a).toEqual({ id: a, name: "Jean DUPONT" });
    const differing = cmp.details.filter((d: { same: boolean }) => !d.same).map((d: { key: string }) => d.key);
    expect(differing).toEqual(["name:surname", "event:BIRT"]);
    // Le sexe inconnu du doublon n'est pas une différence.
    expect(cmp.details.find((d: { key: string }) => d.key === "field:sex")).toMatchObject({ a: "M", b: "U", same: true });
    expect(cmp.details.find((d: { key: string }) => d.key === "event:BIRT")).toMatchObject({
      eventA: { date: "12 MAR 1825", sources: 1 },
      eventB: { place: "Bourg-Exemple", sources: 0 },
    });
    expect(cmp.moved).toMatchObject({ events: 2, families: 1, parents: 1 });

    expect((await b.request("POST", `/api/persons/${a}/merge/${bis}`, { choices: { "name:surname": "a", "event:BIRT": "b" } })).json).toEqual({ error: "merge_not_confirmed" });
    expect((await b.request("POST", `/api/persons/${a}/merge/${bis}`, { choices: { "name:surname": "a" }, confirm: true })).json).toEqual({ error: "merge_choice_missing" });
    const done = await b.request("POST", `/api/persons/${a}/merge/${bis}`, { choices: { "name:surname": "a", "event:BIRT": "b" }, confirm: true });
    expect(done.json).toEqual({ kept: a, removed: bis });

    const r = await record(a);
    // L'orthographe écartée reste comme autre nom.
    expect(r.names.map((n: { surname: string; kind: string }) => [n.surname, n.kind])).toEqual([
      ["DUPONT", "birth"],
      ["DUPOND", "other"],
    ]);
    const births = r.events.filter((e: { type: string }) => e.type === "BIRT");
    expect(births).toHaveLength(1);
    // La naissance du doublon est gardée, avec la source de l'autre.
    expect(JSON.stringify(births[0].place)).toMatch(/Bourg-Exemple/);
    expect(births[0].citations).toHaveLength(1);
    expect(r.events.map((e: { type: string }) => e.type).sort()).toEqual(["BIRT", "DEAT", "OCCU"]);
    // Une seule union avec Rose, avec les deux enfants ; le père du doublon.
    expect(r.unions).toHaveLength(1);
    expect(r.unions[0].children.map((c: { given: string }) => c.given).sort()).toEqual(["Louis", "Paul"]);
    expect(r.parents).toHaveLength(1);
    expect(r.parents[0].father).toMatchObject({ given: "Pierre" });
    expect((await b.request("GET", `/api/persons/${bis}`)).status).toBe(404);

    // La fusion s'annule depuis l'Historique.
    const revisions = (await b.request("GET", "/api/revisions")).json;
    const last = (revisions.revisions ?? revisions)[0];
    expect((await b.request("POST", `/api/revisions/${last.id}/undo`, {})).status).toBe(200);
    expect((await b.request("GET", `/api/persons/${bis}`)).status).toBe(200);
    expect((await record(a)).unions[0].children.map((c: { given: string }) => c.given)).toEqual(["Paul"]);
    expect((await record(bis)).unions[0].children.map((c: { given: string }) => c.given)).toEqual(["Louis"]);
    expect((await record(bis)).events).toHaveLength(2);
  });

  it("refuse la même personne, un conjoint ou un parent", async () => {
    const a = await person("Jean", "Fictif", "M");
    const rose = await person("Rose", "Fictive", "F");
    await relative(a, { relation: "partner", personId: rose });
    const father = (await relative(a, { relation: "father", newPerson: { given: "Pierre", surname: "Fictif" } })).json.personId;
    expect((await b.request("GET", `/api/persons/${a}/merge/${a}`)).json).toEqual({ error: "same_person" });
    expect((await b.request("GET", `/api/persons/${a}/merge/${rose}`)).json).toEqual({ error: "merge_relatives" });
    expect((await b.request("GET", `/api/persons/${father}/merge/${a}`)).json).toEqual({ error: "merge_relatives" });
    expect((await b.request("GET", `/api/persons/${a}/merge/inconnu`)).status).toBe(404);
  });

  it("garde les notes, le secret et les étiquettes de l'événement écarté", async () => {
    const [a, bis] = [await person("Jean", "Dupont", "M"), await person("Jean", "Dupont", "M")];
    await b.request("POST", "/api/events", { personId: a, type: "DEAT", date: "1880", notes: "Note de la fiche 1" });
    await b.request("POST", "/api/events", { personId: bis, type: "DEAT", date: "1880", notes: "Note secrète de la fiche 2", isPrivate: true });
    expect((await b.request("POST", `/api/persons/${a}/merge/${bis}`, { choices: {}, confirm: true })).status).toBe(200);
    const [death] = (await record(a)).events;
    expect(death.notes).toBe("Note de la fiche 1\n\nNote secrète de la fiche 2");
    expect(death.isPrivate).toBe(true);
  });

  it("l'annulation rend aussi l'individu principal et les accès limités à la branche", async () => {
    const [a, bis] = [await person("Jean", "Dupont", "M"), await person("Jean", "Dupont", "M")];
    const db = t.store.realDb;
    db.prepare("INSERT INTO preferences (id, value, updated_at) VALUES (1, ?, 'x') ON CONFLICT(id) DO UPDATE SET value = excluded.value").run(JSON.stringify({ general: { rootPersonId: bis } }));
    const account = await b.request("POST", "/api/accounts", { username: "cousin", displayName: "Cousin", role: "reader", branch: { personId: bis, kind: "ancestors" } });
    expect(account.status).toBe(200);
    const state = () => [
      JSON.parse(String(db.prepare("SELECT value FROM preferences WHERE id = 1").get()!.value)).general.rootPersonId,
      db.prepare("SELECT branch_person_id AS p FROM users WHERE username = 'cousin'").get()!.p,
    ];
    expect(state()).toEqual([bis, bis]);
    await b.request("POST", `/api/persons/${a}/merge/${bis}`, { choices: {}, confirm: true });
    expect(state()).toEqual([a, a]);
    const undoLast = async () => {
      const [last] = (await b.request("GET", "/api/revisions")).json.revisions;
      expect((await b.request("POST", `/api/revisions/${last.id}/undo`, {})).status).toBe(200);
    };
    await undoLast();
    expect(state()).toEqual([bis, bis]);
    await undoLast(); // annuler l'annulation refait la fusion
    expect(state()).toEqual([a, a]);
  });
});
