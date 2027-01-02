// Unions vides : suppression, refus dès qu'elles contiennent quelque chose, annulation. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
let b: ReturnType<typeof browser>;
let pierre: string;
beforeEach(async () => {
  t = await testServer();
  b = browser(t.app);
  await b.request("POST", "/api/auth/setup", OWNER);
  pierre = (await b.request("POST", "/api/persons", { given: "Pierre", surname: "Dupont", sex: "M" })).json.id;
});
afterEach(async () => {
  await t.close();
});

const ok = async (method: "POST" | "DELETE", url: string, body?: unknown) => {
  const r = await b.request(method, url, body);
  expect(r.status).toBe(200);
  return r.json;
};
const unions = async () => (await b.request("GET", `/api/persons/${pierre}`)).json.unions as { familyId: string; partner: unknown; empty: boolean; children: unknown[]; events: unknown[] }[];
const marry = async (given = "Marie") => (await ok("POST", `/api/persons/${pierre}/relatives`, { relation: "partner", newPerson: { given, surname: "Martin", sex: "F" } })) as { personId: string; familyId: string };
const child = (familyId: string) => ok("POST", `/api/persons/${pierre}/relatives`, { relation: "child", familyId, newPerson: { given: "Jean", surname: "Dupont", sex: "M" } });
const source = async () => (await ok("POST", "/api/sources", { title: "Registre de Saint-Fictif" })).id as string;
const undoLast = async () => {
  const last = (await b.request("GET", "/api/revisions")).json.revisions[0];
  await ok("POST", `/api/revisions/${last.id}/undo`, {});
};
/** L'union vide laissée par les versions précédentes : le conjoint est parti, l'union est restée. */
const leftover = async () => {
  const { familyId } = await marry();
  t.store.db.prepare("UPDATE families SET partner1_id = ?, partner2_id = NULL WHERE id = ?").run(pierre, familyId);
  return familyId;
};
/** Ce qui suffit à garder une union. */
const CONTENTS: [string, (familyId: string) => Promise<unknown>][] = [
  ["un enfant", child],
  ["un événement", (familyId) => ok("POST", "/api/events", { familyId, type: "MARR", date: "1850" })],
  ["une note", (familyId) => ok("POST", "/api/notes", { familyId, text: "Contrat introuvable" })],
  ["une citation", async (familyId) => ok("POST", "/api/citations", { familyId, sourceId: await source() })],
  ["une recherche", (familyId) => ok("POST", "/api/research", { familyId, eventType: "MARR" })],
  ["une correction", (familyId) => ok("POST", "/api/corrections", { familyId, problem: "Conjoint à retrouver" })],
];

describe("unions vides", () => {
  it("supprime une union vide, et la rétablit quand on annule", async () => {
    const familyId = await leftover();
    expect(await unions()).toMatchObject([{ familyId, partner: null, empty: true }]);
    await ok("DELETE", `/api/families/${familyId}`);
    expect(await unions()).toEqual([]);
    expect(t.store.db.prepare("SELECT deleted_at FROM families WHERE id = ?").get(familyId)?.deleted_at).not.toBeNull();
    expect((await b.request("DELETE", `/api/families/${familyId}`)).status).toBe(404);
    await undoLast();
    expect(await unions()).toMatchObject([{ familyId, empty: true }]);
  });

  it("refuse de supprimer un couple, même sans rien d'autre", async () => {
    const { familyId } = await marry();
    expect((await unions())[0]!.empty).toBe(false);
    expect((await b.request("DELETE", `/api/families/${familyId}`)).json.error).toBe("union_not_empty");
  });

  it.each(CONTENTS)("refuse de supprimer une union qui contient %s", async (_name, fill) => {
    const familyId = await leftover();
    await fill(familyId);
    expect((await unions())[0]!.empty).toBe(false);
    const refused = await b.request("DELETE", `/api/families/${familyId}`);
    expect([refused.status, refused.json.error]).toEqual([422, "union_not_empty"]);
    expect(await unions()).toHaveLength(1);
  });

  it("supprime avec une personne l'union qu'elle laisse vide, et rend les deux quand on annule", async () => {
    const kept = await marry("Anne");
    const double = await marry("Anne");
    await ok("DELETE", `/api/persons/${double.personId}`);
    expect((await unions()).map((u) => u.familyId)).toEqual([kept.familyId]);
    await undoLast();
    const back = (await unions()).find((u) => u.familyId === double.familyId);
    expect(back).toMatchObject({ partner: { id: double.personId }, empty: false });
  });

  it.each(CONTENTS)("garde, à la suppression du conjoint, une union qui contient %s", async (_name, fill) => {
    const { personId, familyId } = await marry();
    await fill(familyId);
    await ok("DELETE", `/api/persons/${personId}`);
    expect(await unions()).toMatchObject([{ familyId, partner: null, empty: false }]);
  });

  it.each(CONTENTS)("garde, au retrait du conjoint, une union qui contient %s", async (_name, fill) => {
    const { personId, familyId } = await marry();
    await fill(familyId);
    await ok("POST", `/api/families/${familyId}/unlink`, { personId });
    expect(await unions()).toMatchObject([{ familyId, partner: null }]);
  });

  it("signale les unions vides dans le contrôle des données, sans les supprimer", async () => {
    const familyId = await leftover();
    const found = async () => ((await b.request("GET", "/api/checks")).json.findings as { code: string }[]).filter((f) => f.code === "empty_union");
    expect(await found()).toMatchObject([{ category: "links", personIds: [pierre], familyId }]);
    expect(await unions()).toHaveLength(1);
    await child(familyId);
    expect(await found()).toEqual([]);
  });

  it("réserve la suppression à ceux qui peuvent modifier l'arbre", async () => {
    const familyId = await leftover();
    const stranger = browser(t.app);
    expect((await stranger.request("DELETE", `/api/families/${familyId}`)).status).toBe(401);
    expect(await unions()).toHaveLength(1);
  });
});
