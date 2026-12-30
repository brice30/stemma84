// Actes notariés et successions : saisie, fiche, confidentialité, IA, export. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const PASSWORD = "cheval agrafe batterie";
let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let ids: Record<"jean" | "marie" | "paul" | "rose" | "act", string>;
const post = async (url: string, body: object) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};
const relative = async (id: string, relation: string, given: string, surname: string, more = {}) => (await post(`/api/persons/${id}/relatives`, { relation, newPerson: { given, surname }, ...more })).personId as string;
const deed = async (id = ids.act) => (await owner.request("GET", `/api/sources/${id}`)).json.deed;
const person = async (id: string) => (await owner.request("GET", `/api/persons/${id}`)).json;
const body = () => ({
  type: "inventory",
  notary: "Me Modèle",
  notaryPlace: "Fablac",
  registered: "Fablac, 3 mars 1851, 5 fr.",
  notes: "La veuve garde l'usufruit.",
  people: [
    { name: "Jean Exemple", personId: ids.jean, role: "deceased" },
    { name: "Marie Fictive", personId: ids.marie, role: "spouse", relation: "sa veuve" },
    { name: "Paul Exemple", personId: ids.paul, role: "heir", relation: "fils aîné", share: "un tiers" },
    { name: "Luc Exemple", role: "heir", relation: "fils" },
    { name: "", role: "witness" },
  ],
  assets: [
    { kind: "land", description: "Un pré", location: "Les Combes", amount: "1 200 francs" },
    { kind: "debt", description: "Dû au meunier", amount: "200 fr. 50" },
    { kind: "other", description: "", amount: "" },
  ],
});
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: PASSWORD });
  const jean = (await post("/api/persons", { given: "Jean", surname: "Exemple", sex: "M" })).id as string;
  const marie = await relative(jean, "partner", "Marie", "Fictive");
  const familyId = (await person(jean)).unions[0].familyId as string;
  const paul = await relative(jean, "child", "Paul", "Exemple", { familyId });
  const rose = await relative(jean, "child", "Rose", "Exemple", { familyId });
  for (const [id, year] of [[jean, "1790"], [marie, "1795"], [paul, "1820"], [rose, "1822"]] as const) await post("/api/events", { personId: id, type: "BIRT", date: year, placeName: "Fablac" });
  const event = await post("/api/events", { personId: jean, type: "PROB", date: "1851" });
  const act = (await post("/api/citations", { eventId: event.id, newSource: { title: "Inventaire Exemple", kind: "notarial", documentDate: "2 mars 1851" } })).sourceId as string;
  ids = { jean, marie, paul, rose, act };
});
afterEach(async () => t.close());

describe("actes notariés", () => {
  it("garde l'acte tel qu'écrit, compte les biens et signale l'enfant absent", async () => {
    await post(`/api/deeds/${ids.act}`, body());
    const d = await deed();
    expect(d).toMatchObject({ type: "inventory", notary: "Me Modèle", notaryPlace: "Fablac", notes: "La veuve garde l'usufruit." });
    expect(d.people.map((p: { name: string; person: object | null }) => [p.name, p.person !== null])).toEqual([["Jean Exemple", true], ["Marie Fictive", true], ["Paul Exemple", true], ["Luc Exemple", false]]);
    expect(d.assets).toHaveLength(2);
    expect(d.totals.sums).toEqual([{ unit: "francs", assets: "1\u00a0200 francs", debts: "200,50 francs", net: "999,50 francs" }]);
    expect(d.childrenNotNamed.map((p: { id: string }) => p.id)).toEqual([ids.rose]);
    // Morte avant l'acte : son absence est normale.
    await post("/api/events", { personId: ids.rose, type: "DEAT", date: "1840" });
    expect((await deed()).childrenNotNamed).toEqual([]);
    // L'acte est sur la fiche de l'héritier, sans lien de parenté nouveau.
    expect((await person(ids.paul)).deeds).toEqual([expect.objectContaining({ sourceId: ids.act, type: "inventory", role: "heir", relation: "fils aîné", share: "un tiers", date: "2 mars 1851" })]);
    expect((await person(ids.jean)).unions[0].children).toHaveLength(2);
  });

  it("modifie en gardant les lignes, refuse d'écraser sans le dire, et s'annule", async () => {
    await post(`/api/deeds/${ids.act}`, body());
    expect((await owner.request("POST", `/api/deeds/${ids.act}`, body())).json.error).toBe("deed_exists");
    const before = await deed();
    const [jean, , paul] = before.people;
    await post(`/api/deeds/${ids.act}`, {
      type: "division",
      replace: true,
      people: [
        { id: paul.id, name: "Paul Exemple", personId: ids.paul, role: "heir", share: "la moitié" },
        { id: jean.id, name: "Jean Exemple", personId: ids.jean, role: "deceased" },
      ],
      assets: [],
    });
    const after = await deed();
    expect(after.people.map((p: { id: string; share: string }) => [p.id, p.share])).toEqual([[paul.id, "la moitié"], [jean.id, null]]);
    expect(after).toMatchObject({ type: "division", notary: null, assets: [] });
    const last = (await owner.request("GET", "/api/revisions")).json.revisions[0];
    await post(`/api/revisions/${last.id}/undo`, {});
    expect(await deed()).toEqual(before);
  });

  it("refuse un rôle, un genre, une fiche ou un champ inconnus", async () => {
    for (const wrong of [{ type: "roman" }, { people: [{ name: "X", role: "roi" }] }, { people: [{ name: "X", role: "heir", personId: "inconnu" }] }, { people: [{ name: "X", role: "heir", age: "3" }] }, { assets: [{ kind: "lune", description: "x" }] }, { people: "x" }])
      expect((await owner.request("POST", `/api/deeds/${ids.act}`, { ...body(), ...wrong })).status, JSON.stringify(wrong)).toBeGreaterThanOrEqual(400);
    expect(await deed()).toBeNull();
    expect((await owner.request("POST", "/api/deeds/inconnu", body())).status).toBeGreaterThanOrEqual(400);
  });

  it("suit une fiche supprimée ou fusionnée, et part avec sa source", async () => {
    await post(`/api/deeds/${ids.act}`, body());
    await owner.request("DELETE", `/api/persons/${ids.marie}`);
    expect((await deed()).people[1]).toMatchObject({ name: "Marie Fictive", person: null });
    const twin = (await post("/api/persons", { given: "Paul", surname: "Exemple", sex: "M" })).id as string;
    const act2 = (await post("/api/sources", { title: "Vente", kind: "notarial" })).id as string;
    await post(`/api/deeds/${act2}`, { type: "sale", people: [{ personId: twin, role: "seller" }] });
    const compared = (await owner.request("GET", `/api/persons/${ids.paul}/merge/${twin}`)).json;
    const choices = Object.fromEntries(compared.details.map((x: { key: string }) => [x.key, "a"]));
    await post(`/api/persons/${ids.paul}/merge/${twin}`, { choices, confirm: true });
    expect((await person(ids.paul)).deeds).toHaveLength(2);
    await owner.request("DELETE", `/api/sources/${ids.act}`);
    expect(t.store.db.prepare("SELECT COUNT(*) AS n FROM deeds WHERE deleted_at IS NULL").get()!.n).toBe(1);
    expect(t.store.db.prepare("SELECT COUNT(*) AS n FROM deed_people WHERE deleted_at IS NULL").get()!.n).toBe(1);
  });

  it("cache aux lecteurs les personnes masquées, et les biens avec elles", async () => {
    await post(`/api/deeds/${ids.act}`, body());
    const account = await owner.request("POST", "/api/accounts", { username: "lecteur", displayName: "Lecteur", role: "reader" });
    const reader = browser(t.app);
    await reader.request("POST", "/api/auth/login", { username: "lecteur", password: account.json.password });
    await reader.request("POST", "/api/auth/password", { currentPassword: account.json.password, newPassword: `${PASSWORD} deux` });
    const seen = async () => (await reader.request("GET", `/api/sources/${ids.act}`)).json;
    expect((await seen()).deed.assets).toHaveLength(2);
    expect((await reader.request("POST", `/api/deeds/${ids.act}`, { ...body(), replace: true })).status).toBe(403);

    await owner.request("PATCH", `/api/persons/${ids.paul}`, { isPrivate: true });
    const masked = await seen();
    expect(JSON.stringify(masked)).not.toMatch(/Paul|un tiers|fils aîné|Les Combes|usufruit/);
    expect(masked.deed.people[2]).toMatchObject({ name: null, person: null });
    await owner.request("PATCH", `/api/persons/${ids.paul}`, { isPrivate: false });
    // Acte récent : rien ne dit que « Luc », sans fiche, soit mort.
    await owner.request("PATCH", `/api/sources/${ids.act}`, { documentDate: String(new Date().getFullYear() - 5) });
    const recent = await seen();
    expect(JSON.stringify(recent.deed)).not.toMatch(/Luc|Les Combes/);
  });

  it("se propose par l'IA, sans jamais remplacer un acte déjà détaillé", async () => {
    const { token } = await post("/api/tokens", { name: "IA", scope: "propose" });
    const propose = (fields: object) =>
      t.app.inject({ method: "POST", url: "/api/proposals", headers: { authorization: `Bearer ${token}` }, payload: { operation: "enter_deed", method: "POST", path: `/api/deeds/${ids.act}`, body: fields, summary: "Inventaire de Jean", reason: "Lu dans la transcription" } });
    expect((await propose({ ...body(), replace: true })).json()).toMatchObject({ error: "unknown_fields" });
    expect((await propose({ ...body(), type: "roman" })).statusCode).toBe(400);
    const first = await propose(body());
    expect(first.statusCode, first.body).toBe(200);
    const id = first.json().id as string;
    const listed = (await owner.request("GET", "/api/proposals")).json[0];
    expect(listed.act.id).toBe(ids.act);
    const preview = await post(`/api/proposals/${id}/preview`, {});
    expect(preview.changes.map((c: { table: string }) => c.table)).toEqual(expect.arrayContaining(["deeds", "deed_people", "deed_assets"]));
    expect(await deed()).toBeNull();
    await post(`/api/proposals/${id}/accept`, {});
    expect((await deed()).people).toHaveLength(4);
    expect((await propose(body())).json().error).toBe("deed_exists");
  });

  it("s'exporte en note de la source, sans les biens quand quelqu'un est masqué", async () => {
    await post(`/api/deeds/${ids.act}`, body());
    const { exportGedcom } = await import("@stemma84/core");
    const { readTreeForExport } = await import("../src/routes/gedcom.ts");
    const tables = readTreeForExport(t.store.db);
    const text = (options = {}) => exportGedcom(tables, options).text;
    expect(text()).toContain("Inventaire après décès, notaire : Me Modèle, Fablac");
    expect(text()).toContain("Paul Exemple, héritier, fils aîné, un tiers");
    expect(text()).toContain("Dette : Dû au meunier, 200 fr. 50");
    const hidden = text({ hiddenPersons: new Set([ids.paul]) });
    expect(hidden).not.toMatch(/un tiers|Les Combes/);
    expect(hidden).toContain("Jean Exemple, défunt");
  });
});
