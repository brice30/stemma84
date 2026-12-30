// L'ordre des propositions de l'IA, et celles qui en attendent une autre. Arbre fictif.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let bearer: string;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
  bearer = (await owner.request("POST", "/api/tokens", { name: "Essai", scope: "propose" })).json.token as string;
});
afterEach(async () => t.close());

/** Envoie une proposition comme l'assistant. */
async function propose(operation: string, method: string, path: string, body: Record<string, unknown>, summary = operation) {
  const r = await t.app.inject({ method: "POST", url: "/api/proposals", headers: { authorization: `Bearer ${bearer}` }, payload: { operation, method, path, body, summary, reason: "Essai" } });
  return { status: r.statusCode, ...(r.json() as { id: string; error?: string }) };
}
/** Une proposition déjà rangée, sans les contrôles de l'envoi. */
let n = 0;
function store(operation: string, path: string, body: Record<string, unknown>) {
  const id = `p${++n}`;
  t.store.realDb
    .prepare("INSERT INTO proposals (id, operation, method, path, body, summary, reason, status, created_at) VALUES (?, ?, 'POST', ?, ?, ?, 'Essai', 'pending', ?)")
    .run(id, operation, path, JSON.stringify(body), id, `2026-01-01T00:00:${String(n % 60).padStart(2, "0")}Z`);
  return id;
}
const list = async () => (await owner.request("GET", "/api/proposals")).json as { id: string; status: string; waitsFor: { id: string; rejected: boolean }[] }[];
const accept = (id: string) => owner.request("POST", `/api/proposals/${id}/accept`, {});

describe("ordre des propositions", () => {
  it("montre la plus ancienne d'abord, les décidées ensuite", async () => {
    const [a, b, c] = [await propose("create_person", "POST", "/api/persons", { given: "Un" }), await propose("create_person", "POST", "/api/persons", { given: "Deux" }), await propose("create_person", "POST", "/api/persons", { given: "Trois" })];
    expect((await accept(a.id)).status).toBe(200);
    expect((await list()).map((p) => p.id)).toEqual([b.id, c.id, a.id]);
  });

  it("une proposition porte sur la personne qu'une autre crée : elle attend, puis s'applique à la vraie fiche", async () => {
    const person = await propose("create_person", "POST", "/api/persons", { given: "Rose", surname: "Fictif", sex: "F" });
    const death = await propose("create_event", "POST", "/api/events", { personId: person.id, type: "DEAT", date: "3 avril 1890" });
    const father = await propose("add_relative", "POST", `/api/persons/${person.id}/relatives`, { relation: "father", newPerson: { given: "Jean", surname: "Fictif" } });
    expect((await list()).find((p) => p.id === death.id)!.waitsFor).toEqual([expect.objectContaining({ id: person.id, rejected: false })]);
    expect((await accept(death.id)).json.error).toBe("proposal_waiting");
    expect((await list()).find((p) => p.id === death.id)!.status).toBe("pending");

    const rose = (await accept(person.id)).json.result.id as string;
    expect((await list()).filter((p) => p.waitsFor.length)).toEqual([]);
    expect((await accept(death.id)).status).toBe(200);
    expect((await accept(father.id)).status).toBe(200);
    expect(t.store.realDb.prepare("SELECT COUNT(*) AS n FROM events WHERE person_id = ? AND type = 'DEAT'").get(rose)).toEqual({ n: 1 });
    expect(t.store.realDb.prepare("SELECT COUNT(*) AS n FROM family_children WHERE child_id = ?").get(rose)).toEqual({ n: 1 });

    // Déjà acceptée : la suivante reçoit tout de suite le vrai identifiant.
    const note = await propose("create_note", "POST", "/api/notes", { personId: person.id, title: "Note", text: "Essai" });
    expect((await list()).find((p) => p.id === note.id)).toMatchObject({ body: { personId: rose }, waitsFor: [] });
  });

  it("le dit quand celle dont elle dépend est refusée, et n'accepte pas une référence impossible", async () => {
    const person = await propose("create_person", "POST", "/api/persons", { given: "Rose" });
    const death = await propose("create_event", "POST", "/api/events", { personId: person.id, type: "DEAT", date: "1890" });
    expect(await propose("create_event", "POST", "/api/events", { personId: death.id, type: "BURI", date: "1890" })).toMatchObject({ status: 400, error: "proposal_reference" });
    await owner.request("POST", `/api/proposals/${person.id}/reject`, {});
    expect((await list()).find((p) => p.id === death.id)!.waitsFor).toEqual([expect.objectContaining({ id: person.id, rejected: true })]);
    expect((await accept(death.id)).json.error).toBe("proposal_waiting");
  });

  it("passe devant ce qui ferait échouer une autre", async () => {
    const second = store("enter_census", "/api/census", { sourceId: "s1", otherHousehold: true });
    const first = store("enter_census", "/api/census", { sourceId: "s1" });
    const image = store("attach_media", "/api/media/import/attach", { sourceId: "s2", file: "a.jpg" });
    const reorder = store("reorder_images", "/api/sources/s2/images/order", { mediaIds: ["m1", "m2"] });
    const act = store("fetch_media", "/api/media/import/fetch", { eventId: "e1", url: "https://exemple.fr/a.jpg" });
    const date = store("update_event", "/api/events/e1", { date: "1800" });
    const shown = await list();
    expect(shown.map((p) => p.id)).toEqual([first, second, reorder, image, date, act]);
    const waits = Object.fromEntries(shown.map((p) => [p.id, p.waitsFor.map((w) => w.id)]));
    // La date avant l'image n'est qu'une préférence : l'image peut être acceptée seule.
    expect(waits).toEqual({ [first]: [], [second]: [first], [reorder]: [], [image]: [reorder], [date]: [], [act]: [] });
  });
});
