// Aperçu d'une proposition de l'IA : joué à blanc, sans rien changer dans l'arbre. Arbre fictif.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

let n = 0;
/** Enregistre une proposition comme le ferait l'assistant. */
function propose(operation: string, method: string, path: string, body: Record<string, unknown>): string {
  const id = `p${++n}`;
  t.store.realDb
    .prepare("INSERT INTO proposals (id, operation, method, path, body, summary, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)")
    .run(id, operation, method, path, JSON.stringify(body), "Essai", "Essai", new Date().toISOString());
  return id;
}
const changeCount = () => Number((t.store.realDb.prepare("SELECT COUNT(*) AS n FROM change_log").get() as { n: number }).n);

describe("aperçu des propositions", () => {
  it("montre l'avant et l'après d'une modification, sans rien enregistrer", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    const before = changeCount();
    const id = propose("update_person", "PATCH", `/api/persons/${jean}`, { given: "Jean-Pierre", occupation: "Laboureur" });
    const preview = (await owner.request("POST", `/api/proposals/${id}/preview`, {})).json;
    expect(preview).toMatchObject({ simulated: true, ok: true });
    const name = preview.changes.find((c: { table: string }) => c.table === "person_names");
    expect(name).toMatchObject({ kind: "update", fields: [{ column: "given", before: "Jean", after: "Jean-Pierre" }] });
    const person = preview.changes.find((c: { table: string }) => c.table === "persons");
    expect(person.fields).toEqual([expect.objectContaining({ column: "occupation", before: null, after: "Laboureur" })]);
    // Rien n'a changé pour de vrai, et la proposition attend toujours.
    expect(changeCount()).toBe(before);
    expect((await owner.request("GET", `/api/persons/${jean}`)).json.names?.[0]?.given ?? "Jean").toBe("Jean");
    expect((await owner.request("GET", "/api/proposals?status=pending")).json).toHaveLength(1);
  });

  it("montre une création avec ses liens (personne, lieu créé), et une suppression", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    const id = propose("create_event", "POST", "/api/events", { personId: jean, type: "DEAT", date: "3 avril 1890", placeName: "Villefictive" });
    const { changes } = (await owner.request("POST", `/api/proposals/${id}/preview`, {})).json;
    const event = changes.find((c: { table: string }) => c.table === "events");
    expect(event).toMatchObject({ kind: "create", subject: { name: "Jean FICTIF", eventType: "DEAT" } });
    expect(event.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ column: "date_gedcom" }),
        expect.objectContaining({ column: "person_id", afterRef: { name: "Jean FICTIF" } }),
        expect.objectContaining({ column: "place_id", afterRef: expect.objectContaining({ name: expect.stringContaining("Villefictive") }) }),
      ]),
    );
    expect(changes.some((c: { table: string; kind: string }) => c.table === "places" && c.kind === "create")).toBe(true);
    expect(t.store.realDb.prepare("SELECT COUNT(*) AS n FROM places").get()).toEqual({ n: 0 });

    const birth = (await owner.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" })).json.id as string;
    const cited = (await owner.request("POST", "/api/citations", { eventId: birth, newSource: { title: "Acte de naissance (fictif)", kind: "civil" } })).json;
    const removal = propose("delete_citation", "DELETE", `/api/citations/${cited.id}`, {});
    const gone = (await owner.request("POST", `/api/proposals/${removal}/preview`, {})).json.changes;
    expect(gone[0]).toMatchObject({ table: "citations", kind: "delete" });
  });

  it("dit d'avance qu'une proposition échouerait, et n'essaie pas les images", async () => {
    const broken = propose("update_event", "PATCH", "/api/events/inconnu", { date: "1900" });
    expect((await owner.request("POST", `/api/proposals/${broken}/preview`, {})).json).toMatchObject({ simulated: true, ok: false, error: "not_found" });
    const image = propose("attach_media", "POST", "/api/media/import/attach", { file: "a.jpg", sourceId: "absente" });
    expect((await owner.request("POST", `/api/proposals/${image}/preview`, {})).json).toMatchObject({ simulated: false, source: null, changes: [] });
  });
});
