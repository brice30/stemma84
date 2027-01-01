// Modifier un foyer de recensement déjà enregistré. Arbre fictif.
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

type Any = Record<string, any>;
const all = (sql: string, ...args: string[]) => t.store.realDb.prepare(sql).all(...args) as Any[];
const events = (id: string, type: string) => all("SELECT * FROM events WHERE person_id = ? AND type = ? AND deleted_at IS NULL", id, type);
const TABLES = ["persons", "person_names", "families", "family_children", "events", "sources", "citations", "places", "census_households", "census_lines"];
const photo = () => JSON.stringify(TABLES.map((x) => all(`SELECT * FROM ${x} WHERE deleted_at IS NULL ORDER BY id`).map(({ version, updated_at, ...row }) => row)));
const send = async (method: string, url: string, body?: Any) => {
  const r = await owner.request(method as "POST", url, body);
  expect(r.status, JSON.stringify(r.json)).toBeLessThan(300);
  return r.json as Any;
};
const person = async (given: string, surname: string, sex: string) => (await send("POST", "/api/persons", { given, surname, sex })).id as string;
const preview = (entry: Any) => send("POST", "/api/census/preview", entry);
const save = async (entry: Any) => send("POST", "/api/census", { ...entry, fingerprint: (await preview(entry)).fingerprint });
const M = (key: string, given: string, relation: string, more: Any = {}) => ({ key, given, surname: "Dupont", relation, ...more });
const first = async (members?: Any[]) =>
  save({
    date: "1891",
    place: { placeName: "Villeneuve-Exemple", placeDepartment: "30", placeDetail: "Le Mas" },
    source: { new: { callNumber: "10 M 12", view: "4" } },
    members: members ?? [M("a", "Louis", "chef", { sex: "M", age: "40 ans", occupation: "cultivateur" }), M("b", "Marie", "sa femme", { age: "35 ans" }), M("c", "Jules", "leur fils", { birthYear: 1880 })],
    links: { "b.spouse": true, "c.head": true },
  });
/** Le foyer tel que l'écran le renvoie, corrigé par `change`. */
const edited = async (householdId: string, change: (e: Any) => void = () => undefined) => {
  const h = await send("GET", `/api/census/edit?key=h:${householdId}`);
  const entry: Any = {
    householdId,
    date: h.date,
    place: { placeName: "Villeneuve-Exemple", placeDepartment: "30", placeDetail: h.placeDetail },
    notes: h.notes,
    previous: h.previous ?? "",
    source: { id: h.sourceId },
    births: { m1: false, m2: false, m3: false },
    members: h.members.map((m: Any, i: number) => ({ key: `m${i + 1}`, ...m })),
  };
  change(entry);
  return entry;
};
const warned = (p: Any) => p.warnings.map((w: Any) => w.code);

describe("modifier un foyer", () => {
  it("rouvre le foyer avec ses fiches, et ne change rien si rien n'est corrigé", async () => {
    const { householdId } = await first();
    const entry = await edited(householdId);
    expect(entry.members.map((m: Any) => [m.given, Boolean(m.personId)])).toEqual([["Louis", true], ["Marie", true], ["Jules", true]]);
    expect((await preview(entry)).changes).toEqual([]);
    const before = photo();
    expect(await save(entry)).toMatchObject({ householdId, revisionId: null });
    expect(photo()).toBe(before);
  });

  it("fait suivre l'adresse, l'âge, le métier et la date sur les fiches, sans doublon, et s'annule", async () => {
    const { householdId, personId } = await first();
    const before = photo();
    const { revisionId } = await save(
      await edited(householdId, (e) => {
        e.date = "1896";
        e.place.placeDetail = "Grand-Rue";
        Object.assign(e.members[0], { age: "45 ans", occupation: "berger" });
      }),
    );
    expect(events(personId, "CENS")).toMatchObject([{ date_gedcom: "1896", place_detail: "Grand-Rue", age: "45y", notes: "Chef de ménage" }]);
    expect(events(personId, "OCCU")).toMatchObject([{ label: "berger", date_gedcom: "1896", age: "45y" }]);
    expect(all("SELECT date_gedcom, source_id FROM census_households WHERE deleted_at IS NULL")).toHaveLength(1);
    expect(all("SELECT document_date_gedcom AS d FROM sources WHERE deleted_at IS NULL")).toEqual([{ d: "1896" }]);
    await send("POST", `/api/revisions/${revisionId}/undo`, {});
    expect(photo()).toBe(before);
  });

  it("change la fiche d'une ligne : l'ancienne perd ce que le foyer lui avait donné, et on le dit", async () => {
    const { householdId } = await first();
    const wrong = (await edited(householdId)).members[2].personId as string;
    const right = await person("Jules", "Dupont", "M");
    const entry = await edited(householdId, (e) => (e.members[2].personId = right));
    expect(warned(await preview(entry))).toEqual(["census_left"]);
    await save(entry);
    expect([events(wrong, "CENS"), events(wrong, "BIRT")]).toEqual([[], []]);
    expect(events(right, "CENS")).toMatchObject([{ date_gedcom: "1891", place_detail: "Le Mas" }]);
    expect(all("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL", wrong)).toHaveLength(1);
    expect(all("SELECT person_id FROM census_lines WHERE deleted_at IS NULL ORDER BY position")[2]).toEqual({ person_id: right });
  });

  it("ne touche ni à un recensement qui existait avant, ni à une valeur changée depuis", async () => {
    const jules = await person("Jules", "Dupont", "M");
    await send("POST", "/api/events", { personId: jules, type: "CENS", date: "1891", notes: "vu aux archives" });
    const { householdId, personId } = await first([M("a", "Louis", "chef", { sex: "M", age: "40 ans" }), M("c", "Jules", "neveu", { personId: jules })]);
    await send("PATCH", `/api/events/${events(personId, "CENS")[0]!.id}`, { placeDetail: "Le Moulin" });
    const entry = await edited(householdId, (e) => {
      e.place.placeDetail = "Grand-Rue";
      e.members.pop();
    });
    expect(warned(await preview(entry))).toEqual(["census_kept", "census_event_left"]);
    await save(entry);
    expect(events(jules, "CENS")).toHaveLength(1);
    expect(events(personId, "CENS")).toMatchObject([{ place_detail: "Le Moulin" }]);
    expect(all("SELECT 1 FROM census_lines WHERE deleted_at IS NULL")).toHaveLength(1);
  });

  it("propose de corriger la naissance que le foyer avait estimée, sans l'imposer", async () => {
    const { householdId } = await first();
    const change = (e: Any) => (e.members[2].birthYear = 1885);
    const entry = await edited(householdId, change);
    const jules = entry.members[2].personId;
    expect((await preview(entry)).births).toMatchObject([{ key: "m3", date: "1885", accepted: false }]);
    await save(entry);
    expect(events(jules, "BIRT")).toMatchObject([{ date_gedcom: "1880" }]);
  });

  it("corrige la naissance estimée quand on l'accepte", async () => {
    const { householdId } = await first();
    const entry = await edited(householdId, (e) => ((e.members[2].birthYear = 1885), (e.births.m3 = true)));
    await save(entry);
    expect(events(entry.members[2].personId, "BIRT")).toMatchObject([{ date_gedcom: "1885" }]);
  });

  it("échange deux lignes, en ajoute et en retire", async () => {
    const { householdId } = await first();
    const entry = await edited(householdId, (e) => {
      const [a, b] = e.members;
      e.members = [{ ...b, key: "m2", relation: "" }, { ...a, key: "m1", relation: "beau-frère" }, M("m9", "Paul", "fils", { record: true })];
    });
    await save(entry);
    const lines = all("SELECT given, event_id FROM census_lines WHERE deleted_at IS NULL ORDER BY position");
    expect(lines.map((l) => l.given)).toEqual(["Marie", "Louis", "Paul"]);
    expect(events(entry.members[0].personId, "CENS")).toMatchObject([{ id: lines[0]!.event_id, notes: "Chef de ménage" }]);
    expect(events(entry.members[1].personId, "CENS")).toMatchObject([{ id: lines[1]!.event_id, notes: "Lien avec le chef de ménage : beau-frère" }]);
  });

  it("fait un foyer d'un recensement saisi fiche par fiche", async () => {
    const source = await send("POST", "/api/sources", { title: "Recensement 1901", kind: "census" });
    const louis = await person("Louis", "Dupont", "M");
    const { id } = await send("POST", "/api/events", { personId: louis, type: "CENS", date: "1901" });
    await send("POST", "/api/citations", { sourceId: source.id, eventId: id });
    const h = await send("GET", `/api/census/edit?key=e:${id}`);
    expect(h).toMatchObject({ householdId: null, sourceId: source.id, members: [{ personId: louis, given: "Louis" }] });
    await save({ date: h.date, source: { id: source.id }, members: h.members.map((m: Any) => ({ key: "a", ...m })) });
    expect(all("SELECT event_id FROM census_lines WHERE deleted_at IS NULL")).toEqual([{ event_id: id }]);
  });

  it("refuse un foyer supprimé, et une autre source que la sienne", async () => {
    const { householdId } = await first();
    const other = await send("POST", "/api/sources", { title: "Autre", kind: "census" });
    const entry = await edited(householdId);
    expect((await owner.request("POST", "/api/census/preview", { ...entry, source: { id: other.id } })).status).toBe(400);
    await send("DELETE", `/api/census/${householdId}`);
    expect((await owner.request("POST", "/api/census/preview", entry)).json).toMatchObject({ error: "household_not_found" });
    expect((await owner.request("GET", `/api/census/edit?key=h:${householdId}`)).status).toBe(404);
  });
});
