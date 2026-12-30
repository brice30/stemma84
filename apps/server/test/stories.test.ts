// Récits enregistrés : retouches gardées, comparaison avec l'arbre, confidentialité. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanStoryNodes, storyText, type StoryElement, type StoryNode } from "@stemma84/core";
import { keepMine, storyChanges, storyFacts, storyNodes, takeNew, type Option, type Story } from "../../web/src/tools/storyNodes.ts";
import { browser, testServer } from "./helpers.ts";

const PASSWORD = "cheval agrafe batterie";
const options: Record<Option, boolean> = { portraits: true, images: true, history: false, notes: false, questions: false, index: true, living: false, private: false };
const settings = { scope: "ancestors", generations: 4, lang: "fr", options };

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let ids: Record<"paul" | "guy" | "rose", string>;
const post = async (url: string, body: object) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};
const event = (personId: string, type: string, date: string, title?: string) =>
  post("/api/events", { personId, type, date, placeName: "Fablac" }).then(async (e) => {
    if (title) await post("/api/citations", { eventId: e.id, newSource: { title, kind: "civil" } });
  });
const relative = async (id: string, relation: string, given: string, surname: string) => (await post(`/api/persons/${id}/relatives`, { relation, newPerson: { given, surname } })).personId as string;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: PASSWORD });
  const paul = (await post("/api/persons", { given: "Paul", surname: "Exemple", sex: "M" })).id as string;
  ids = { paul, guy: await relative(paul, "father", "Guy", "Exemple"), rose: await relative(paul, "mother", "Rose", "Fictive") };
  await event(paul, "BIRT", "12 mars 1850", "Naissance de Paul");
  await event(ids.guy, "BIRT", "1820", "Naissance de Guy");
  await event(ids.rose, "BIRT", "1822", "Naissance de Rose");
});
afterEach(async () => t.close());

const story = async (): Promise<Story> => (await owner.request("GET", `/api/story?personId=${ids.paul}&scope=ancestors&generations=4&lang=fr`)).json;
const write = async () => {
  const s = await story();
  const nodes = storyNodes(s, options, "30 décembre 2026");
  return { nodes, facts: storyFacts(s, nodes) };
};
const sections = (nodes: StoryNode[]): StoryElement[] => nodes.flatMap((n) => (typeof n === "string" ? [] : n.section ? [n] : sections(n.kids ?? [])));
const order = (nodes: StoryNode[]) => sections(nodes).map((s) => s.section);
const passage = (nodes: StoryNode[], id: string) => storyText(sections(nodes).filter((s) => s.section === id));
/** Retouche le passage d'une personne, comme on le ferait dans la page. */
const touchUp = (nodes: StoryNode[], id: string): StoryNode[] =>
  nodes.map((n) => (typeof n === "string" ? n : n.section === id ? { ...n, kids: [...n.kids!, { tag: "p", kids: ["Il aimait la pêche."] }] } : n.kids ? { ...n, kids: touchUp(n.kids, id) } : n));

describe("récits enregistrés", () => {
  it("garde les retouches, et refuse d'écraser celles d'un autre", async () => {
    const w = await write();
    const nodes = touchUp(w.nodes, ids.guy);
    const { id, version } = await post("/api/stories", { title: "Les Exemple", personId: ids.paul, settings, nodes, facts: w.facts });
    const got = (await owner.request("GET", `/api/stories/${id}`)).json;
    expect(got).toMatchObject({ title: "Les Exemple", personId: ids.paul, settings, version, facts: w.facts });
    expect(got.nodes).toEqual(nodes);
    expect((await owner.request("GET", "/api/stories")).json).toEqual([expect.objectContaining({ id, title: "Les Exemple", personName: "EXEMPLE Paul" })]);

    const second = await owner.request("PATCH", `/api/stories/${id}`, { version, nodes: w.nodes, facts: w.facts });
    expect(second.status).toBe(200);
    const stale = await owner.request("PATCH", `/api/stories/${id}`, { version, nodes, facts: w.facts });
    expect(stale.json.error).toBe("story_changed");
    expect((await owner.request("GET", `/api/stories/${id}`)).json.nodes).toEqual(w.nodes);
    const renamed = await owner.request("PATCH", `/api/stories/${id}`, { title: "Autre nom" });
    expect(renamed.json.previous).toBe(second.json.version);

    // Supprimé, puis retrouvé par l'historique, qui le nomme sans montrer son contenu.
    await owner.request("DELETE", `/api/stories/${id}`);
    expect((await owner.request("GET", "/api/stories")).json).toEqual([]);
    const last = (await owner.request("GET", "/api/revisions")).json.revisions[0];
    expect(last.subjects).toEqual([expect.objectContaining({ table: "stories", name: "Autre nom" })]);
    await post(`/api/revisions/${last.id}/undo`, {});
    expect((await owner.request("GET", "/api/stories")).json).toHaveLength(1);
  });

  it("n'accepte que du texte de récit", async () => {
    expect(cleanStoryNodes([{ tag: "script", kids: ["alert(1)"] }])).toBeNull();
    expect(cleanStoryNodes("<p>")).toBeNull();
    expect(cleanStoryNodes([{ tag: "p", onclick: "x", style: "x", cls: "story-item topbar", person: "a b", kids: ["Bonjour", { tag: "img", src: "https://exemple.invalid/x.png" }] }])).toEqual([{ tag: "p", cls: "story-item", kids: ["Bonjour"] }]);
    const w = await write();
    for (const wrong of [{ nodes: [{ tag: "iframe" }] }, { nodes: [] }, { facts: { x: ["a"] } }, { settings: { ...settings, scope: "tout" } }, { title: " " }, { personId: "inconnu" }]) {
      const r = await owner.request("POST", "/api/stories", { title: "Essai", personId: ids.paul, settings, ...w, ...wrong });
      expect(r.status, JSON.stringify(wrong)).toBeGreaterThanOrEqual(400);
    }
  });

  it("reste invisible aux lecteurs, aux comptes d'une branche et à l'IA", async () => {
    const { id } = await post("/api/stories", { title: "Secret", personId: ids.paul, settings, ...(await write()) });
    for (const [username, role, more] of [["lecteur", "reader", {}], ["branche", "editor", { branch: { personId: ids.guy, kind: "ancestors" } }]] as const) {
      const account = await owner.request("POST", "/api/accounts", { username, displayName: username, role, ...more });
      expect(account.status, JSON.stringify(account.json)).toBeLessThan(300);
      const other = browser(t.app);
      const given = account.json.password as string;
      await other.request("POST", "/api/auth/login", { username, password: given });
      await other.request("POST", "/api/auth/password", { currentPassword: given, newPassword: `${PASSWORD} deux` });
      expect((await other.request("GET", "/api/dashboard")).status).toBe(200);
      expect((await other.request("GET", "/api/stories")).status).toBe(403);
      expect((await other.request("GET", `/api/stories/${id}`)).status).toBe(403);
      expect((await other.request("DELETE", `/api/stories/${id}`)).status).toBe(403);
    }
    const { token } = await post("/api/tokens", { name: "IA", scope: "propose" });
    const ai = await t.app.inject({ method: "GET", url: "/api/stories", headers: { authorization: `Bearer ${token}` } });
    expect(ai.statusCode).toBe(403);
  });
});

describe("comparaison avec l'arbre", () => {
  it("ne signale rien tant que l'arbre ne change pas", async () => {
    const w = await write();
    expect(storyChanges(w.nodes, w.facts, await story())).toEqual([]);
    expect(storyChanges(touchUp(w.nodes, ids.guy), w.facts, await story())).toEqual([]);
  });

  it("montre la fiche modifiée, et elle seule, même si les sources changent de numéro", async () => {
    const w = await write();
    await event(ids.guy, "DEAT", "1890", "Décès de Guy");
    const now = await story();
    const nodes = touchUp(w.nodes, ids.guy);
    expect(storyChanges(w.nodes, w.facts, now)).toEqual([expect.objectContaining({ personId: ids.guy, kind: "changed", retouched: false })]);
    const [change] = storyChanges(nodes, w.facts, now);
    expect(change!.retouched).toBe(true);

    const taken = takeNew({ nodes, facts: w.facts }, change!, now, options);
    expect(passage(taken.nodes, ids.guy)).toContain("1890");
    expect(passage(taken.nodes, ids.guy)).not.toContain("pêche");
    expect(passage(taken.nodes, ids.rose)).toBe(passage(w.nodes, ids.rose));
    expect(storyChanges(taken.nodes, taken.facts, now)).toEqual([]);
    // La nouvelle source prend le numéro 4 ; les trois premières gardent le leur.
    const lines = storyText(taken.nodes.filter((n) => storyText([n]).startsWith("Sources")));
    expect(lines).toMatch(/1\. .*2\. .*3\. .*4\. .*Guy/);
    const refs = (list: StoryNode[]): string[] => list.flatMap((n) => (typeof n === "string" ? [] : n.tag === "sup" ? [storyText([n])] : refs(n.kids ?? [])));
    expect(refs(sections(taken.nodes).filter((s) => s.section === ids.guy))).toContain("4");

    const kept = keepMine({ nodes, facts: w.facts }, change!, now);
    expect(kept.nodes).toBe(nodes);
    expect(storyChanges(kept.nodes, kept.facts, now)).toEqual([]);
  });

  it("place une nouvelle personne à côté des siens, ou dans un nouveau chapitre", async () => {
    let w = await write();
    const [louis, anne] = [await relative(ids.guy, "father", "Louis", "Exemple"), await relative(ids.guy, "mother", "Anne", "Modèle")];
    for (const id of [louis, anne]) await event(id, "BIRT", "1790");
    const now = await story();
    const added = storyChanges(w.nodes, w.facts, now).filter((c) => c.kind === "added");
    expect(added.map((c) => c.personId)).toEqual([louis, anne]);
    for (const c of added) w = takeNew(w, c, now, options);
    expect(order(w.nodes)).toEqual(now.chapters.flatMap((c) => c.sections.map((s) => s.personId)));
    const chapters = w.nodes.filter((n) => typeof n !== "string" && n.cls === "story-chapter");
    expect(chapters).toHaveLength(now.chapters.length);
    expect(storyText(chapters.slice(-1))).toContain(now.chapters.at(-1)!.title);
  });

  it("propose de retirer qui n'y est plus, et oublie un passage effacé par l'utilisateur", async () => {
    const w = await write();
    await owner.request("DELETE", `/api/persons/${ids.rose}`);
    const now = await story();
    const change = storyChanges(w.nodes, w.facts, now).find((c) => c.personId === ids.rose)!;
    expect(change.kind).toBe("removed");
    const taken = takeNew(w, change, now, options);
    expect(order(taken.nodes)).toEqual([ids.paul, ids.guy]);
    const kept = keepMine(w, change, now);
    expect(storyChanges(kept.nodes, kept.facts, now).map((c) => c.personId)).not.toContain(ids.rose);
    // Elle revient : son passage est comparé, jamais écrit une seconde fois.
    const last = (await owner.request("GET", "/api/revisions")).json.revisions[0];
    await post(`/api/revisions/${last.id}/undo`, {});
    const back = await story();
    const { [ids.rose]: _lost, ...older } = kept.facts;
    for (const [facts, retouched] of [[kept.facts, false], [older, true]] as const) {
      const again = storyChanges(kept.nodes, facts, back).find((c) => c.personId === ids.rose)!;
      expect(again).toMatchObject({ kind: "changed", retouched });
      expect(order(takeNew({ nodes: kept.nodes, facts }, again, back, options).nodes)).toEqual(order(w.nodes));
    }
    const without = takeNew(w, { ...change, personId: ids.guy }, now, options).nodes;
    expect(storyChanges(without, w.facts, now).map((c) => c.personId)).not.toContain(ids.guy);
  });
});
