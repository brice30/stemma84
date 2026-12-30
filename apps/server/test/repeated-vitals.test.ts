// Ménage : naissance ou décès sans source, en double avec le même événement sourcé. Données fictives.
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

const post = async (url: string, body: unknown) => {
  const r = await b.request("POST", url, body);
  expect(r.status, JSON.stringify(r.json)).toBeLessThan(300);
  return r.json;
};
const person = async (given = "Jean") => (await post("/api/persons", { given, surname: "Exemple", sex: "M" })).id as string;
const event = async (personId: string, type: string, more: Record<string, unknown> = {}) => (await post("/api/events", { personId, type, ...more })).id as string;
const cite = async (eventId: string, title = "Acte (fictif)") => (await post("/api/citations", { eventId, newSource: { title, kind: "civil" } })).sourceId as string;
const list = async () => (await b.request("GET", "/api/cleanup")).json.events as { personId: string; type: string; kept: { id: string; sources: { id: string }[] }; dropped: { id: string }; comparison: string }[];
const fuse = (pairs: { keptId: string; droppedId: string }[]) => post("/api/cleanup/events", { pairs });
const row = (id: string) => t.store.realDb.prepare("SELECT * FROM events WHERE id = ?").get(id) as Record<string, unknown>;

describe("naissances et décès en double", () => {
  it("propose le décès sans source, le réunit dans le décès sourcé, et s'annule", async () => {
    const jean = await person();
    const bare = await event(jean, "DEAT", { date: "3 mai 1890", placeName: "Villeneuve-Exemple", notes: "Selon la famille" });
    const sourced = await event(jean, "DEAT", { date: "3 mai 1890" });
    const source = await cite(sourced);
    const found = await list();
    expect(found).toMatchObject([{ personId: jean, type: "DEAT", kept: { id: sourced, sources: [{ id: source }] }, dropped: { id: bare }, comparison: "completes" }]);

    expect(await fuse([{ keptId: sourced, droppedId: bare }])).toEqual({ merged: 1 });
    expect(row(bare).deleted_at).not.toBeNull();
    expect(row(sourced)).toMatchObject({ deleted_at: null, notes: "Selon la famille", place_id: row(bare).place_id });
    expect(await list()).toEqual([]);
    // Demandé une seconde fois : plus rien à réunir.
    expect(await fuse([{ keptId: sourced, droppedId: bare }])).toEqual({ merged: 0 });

    const revision = t.store.realDb.prepare("SELECT revision_id AS id FROM change_log WHERE row_id = ? ORDER BY seq DESC LIMIT 1").get(bare) as { id: string };
    await post(`/api/revisions/${revision.id}/undo`, {});
    expect(await list()).toHaveLength(1);
  });

  it("signale une date ou un lieu différent, et garde ceux de l'événement sourcé", async () => {
    const jean = await person();
    const sourced = await event(jean, "BIRT", { date: "12 mars 1825", placeName: "Villeneuve-Exemple" });
    await cite(sourced);
    const bare = await event(jean, "BIRT", { date: "1826", placeName: "Saint-Fictif", placeDetail: "Le Moulin", time: "10:00" });
    expect((await list())[0]).toMatchObject({ type: "BIRT", comparison: "differs" });
    const before = row(sourced);
    await fuse([{ keptId: sourced, droppedId: bare }]);
    for (const c of ["date_gedcom", "place_id", "place_detail", "time"]) expect(row(sourced)[c], c).toEqual(before[c]);
  });

  it("ne propose rien quand aucun, ou chacun, a sa source, ni pour deux événements de types différents", async () => {
    const none = await person("Pierre");
    await event(none, "DEAT", { date: "1850" });
    await event(none, "DEAT", { date: "1851" });
    const both = await person("Paul");
    await cite(await event(both, "DEAT", { date: "1850" }));
    await cite(await event(both, "DEAT", { date: "1851" }), "Autre acte (fictif)");
    const buried = await person("Louis");
    await cite(await event(buried, "BURI", { date: "1850" }));
    await event(buried, "DEAT", { date: "1850" });
    expect(await list()).toEqual([]);
  });

  it("choisit, parmi plusieurs décès sourcés, celui dont la date s'accorde", async () => {
    const jean = await person();
    await cite(await event(jean, "DEAT", { date: "1850" }));
    const right = await event(jean, "DEAT", { date: "4 juin 1860" });
    await cite(right, "Autre acte (fictif)");
    await event(jean, "DEAT", { date: "1860" });
    expect((await list()).map((r) => r.kept.id)).toEqual([right]);
  });

  it("ferme la recherche notée sur l'événement écarté", async () => {
    const jean = await person();
    const bare = await event(jean, "DEAT", { date: "1890" });
    const task = (await post("/api/research", { personId: jean, eventType: "DEAT", eventId: bare })).id as string;
    const sourced = await event(jean, "DEAT", { date: "1890" });
    await cite(sourced);
    await fuse([{ keptId: sourced, droppedId: bare }]);
    expect(t.store.realDb.prepare("SELECT event_id, status FROM research_tasks WHERE id = ?").get(task)).toMatchObject({ event_id: sourced, status: "found" });
  });

  it("refuse une demande mal formée", async () => {
    expect((await b.request("POST", "/api/cleanup/events", { pairs: ["x"] })).status).toBe(400);
  });
});
