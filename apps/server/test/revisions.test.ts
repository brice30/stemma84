// Historique des modifications : révisions, avant / après, annulation. Arbre fictif.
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

const list = async (query = "") => (await owner.request("GET", `/api/revisions${query}`)).json.revisions as { id: string; kind: string; username: string; count: number; subjects: { name: string }[]; undoneBy: string | null }[];

const occupation = (id: string) => (t.store.realDb.prepare("SELECT occupation FROM persons WHERE id = ?").get(id) as { occupation: string | null }).occupation;

describe("historique des modifications", () => {
  it("garde qui a changé quoi, avec l'avant et l'après", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    await owner.request("PATCH", `/api/persons/${jean}`, { given: "Jean-Pierre", occupation: "Laboureur" });
    const [last, first] = await list();
    expect(first).toMatchObject({ kind: "edit", username: "proprietaire" });
    expect(last!.subjects[0]!.name).toContain("Jean-Pierre");
    const detail = (await owner.request("GET", `/api/revisions/${last!.id}`)).json;
    const name = detail.changes.find((c: { table: string }) => c.table === "person_names");
    expect(name).toMatchObject({ kind: "update", fields: [{ column: "given", before: "Jean", after: "Jean-Pierre" }] });
    const created = (await owner.request("GET", `/api/revisions/${first!.id}`)).json.changes;
    expect(created.find((c: { table: string }) => c.table === "persons").kind).toBe("create");
    expect(detail.undo).toEqual({ possible: true, conflicts: 0 });
    // Filtre par personne.
    const other = (await owner.request("POST", "/api/persons", { given: "Marie", surname: "Exemple", sex: "F" })).json.id as string;
    expect(await list(`?person=${jean}`)).toHaveLength(2);
    expect(await list(`?person=${other}`)).toHaveLength(1);
  });

  it("annule une modification, puis l'annulation, et prévient d'un conflit", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    await owner.request("PATCH", `/api/persons/${jean}`, { occupation: "Laboureur" });
    expect(occupation(jean)).toBe("Laboureur");
    const [change] = await list();
    expect((await owner.request("POST", `/api/revisions/${change!.id}/undo`, {})).status).toBe(200);
    expect(occupation(jean)).toBeNull();
    const [undo] = await list();
    expect(undo).toMatchObject({ kind: "undo" });
    expect((await owner.request("POST", `/api/revisions/${change!.id}/undo`, {})).json.error).toBe("already_undone");
    // Annuler l'annulation rétablit la profession.
    expect((await owner.request("POST", `/api/revisions/${undo!.id}/undo`, {})).status).toBe(200);
    expect(occupation(jean)).toBe("Laboureur");

    // Conflit : la création de la personne, alors qu'elle a été modifiée depuis.
    const creation = (await list()).at(-1)!;
    expect((await owner.request("GET", `/api/revisions/${creation.id}`)).json.undo.conflicts).toBeGreaterThan(0);
    expect((await owner.request("POST", `/api/revisions/${creation.id}/undo`, {})).json.error).toBe("undo_conflict");
    expect((await owner.request("POST", `/api/revisions/${creation.id}/undo`, { force: true })).status).toBe(200);
    expect((await owner.request("GET", `/api/persons/${jean}`)).status).toBe(404);
  });

  it("dit qu'une modification vient d'une proposition de l'IA acceptée", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    t.store.realDb
      .prepare("INSERT INTO proposals (id, operation, method, path, body, summary, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)")
      .run("p1", "update_person", "PATCH", `/api/persons/${jean}`, JSON.stringify({ occupation: "Tisserand" }), "Ajouter la profession", "Essai", new Date().toISOString());
    expect((await owner.request("POST", "/api/proposals/p1/accept", {})).status).toBe(200);
    const [last] = (await owner.request("GET", "/api/revisions")).json.revisions;
    expect(last).toMatchObject({ kind: "proposal", summary: "Ajouter la profession", username: "proprietaire" });
  });

  it("remet ce qu'une révision a supprimé", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    const birth = (await owner.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" })).json.id as string;
    await owner.request("DELETE", `/api/events/${birth}`);
    const [removal] = await list();
    const detail = (await owner.request("GET", `/api/revisions/${removal!.id}`)).json;
    expect(detail.changes).toEqual([expect.objectContaining({ table: "events", kind: "delete" })]);
    await owner.request("POST", `/api/revisions/${removal!.id}/undo`, {});
    expect((await owner.request("GET", `/api/persons/${jean}`)).json.events.map((e: { id: string }) => e.id)).toContain(birth);
    const [restore] = await list();
    expect((await owner.request("GET", `/api/revisions/${restore!.id}`)).json.changes[0]).toMatchObject({ kind: "restore" });
  });

  it("nomme une personne supprimée, et la remet", async () => {
    const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    await owner.request("DELETE", `/api/persons/${jean}`);
    const [removal] = await list();
    expect(removal!.subjects[0]!.name).toBe("Jean FICTIF");
    expect((await owner.request("POST", `/api/revisions/${removal!.id}/undo`, {})).status).toBe(200);
    expect((await owner.request("GET", `/api/persons/${jean}`)).json.names[0]).toMatchObject({ given: "Jean", surname: "FICTIF" });
  });
});
