// Choisir à la main un lien de parenté entre deux lignes d'un foyer. Noms fictifs.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parentsNotHead, spouseOfAnother } from "@stemma84/core";
import { browser, testServer } from "./helpers.ts";

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" });
});
afterEach(async () => t.close());

type Any = Record<string, any>;
const all = (sql: string) => t.store.realDb.prepare(sql).all() as Any[];
const send = async (url: string, body: Any) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, JSON.stringify(r.json)).toBeLessThan(300);
  return r.json as Any;
};
const L = (key: string, given: string, surname: string, sex: string, age: string, relation = "", more: Any = {}) => ({ key, given, surname, sex, age, relation, record: true, ...more });
/** Le chef, puis le ménage de son gendre, sans lien écrit ou presque. */
const entry = (links: Any = {}, more: Any[] = []) => ({
  date: "1856",
  place: { placeName: "Villeneuve-Exemple", placeDepartment: "30" },
  source: { new: { callNumber: "6 M 1" } },
  members: [L("a", "Louis", "Garnier", "M", "68 ans"), L("b", "Pierre", "Dupont", "M", "52 ans"), L("c", "Marie", "Garnier", "F", "42 ans", "femme Dupont"), L("d", "Jules", "Dupont", "M", "9 ans"), ...more],
  links,
});
const preview = (e: Any) => send("/api/census/preview", e);
const save = async (e: Any) => send("/api/census", { ...e, fingerprint: (await preview(e)).fingerprint });
const codes = (p: Any) => p.warnings.map((w: Any) => w.code);
const NAME = "(SELECT given FROM person_names WHERE person_id = ";
const couples = () => all(`SELECT ${NAME}f.partner1_id) AS a, ${NAME}f.partner2_id) AS b FROM families f WHERE f.deleted_at IS NULL ORDER BY a`).map((f) => [f.a, f.b]);
const children = () => all(`SELECT ${NAME}c.child_id) AS c, ${NAME}f.partner1_id) AS a, ${NAME}f.partner2_id) AS b FROM family_children c JOIN families f ON f.id = c.family_id WHERE c.deleted_at IS NULL ORDER BY c`).map((x) => [x.c, x.a, x.b]);

describe("« femme Dupont » chez un autre chef", () => {
  const line = (surname: string, given: string, sex: string, relation = "") => ({ surname, given, sex, relation });
  it.each([
    ["femme Dupont", 1],
    ["épouse de Dupont", 1],
    ["femme de Pierre", 1],
    ["femme DUPONT", 1],
    ["sa femme", null],
    ["femme", null],
    ["femme du chef", null],
    ["femme Garnier", null],
    ["femme de Louis", null],
    ["femme Morel", -1],
    ["leur fille", null],
  ])("%s : %s", (relation, at) => {
    expect(spouseOfAnother([line("Garnier", "Louis", "M"), line("Dupont", "Pierre", "M"), line("Fabre", "Marie", "F", relation)], 2)).toBe(at);
  });

  it("propose le mari nommé, jamais le chef", async () => {
    const p = await preview(entry());
    expect(p.links.map((l: Any) => [l.id, l.of, l.accepted])).toEqual([["c.spouse.b", "Pierre DUPONT", false]]);
    await save(entry({ "c.spouse.b": true }));
    expect(couples()).toEqual([["Pierre", "Marie"]]);
  });

  it("garde « sa femme » pour le chef", async () => {
    const e = entry();
    e.members[2] = L("c", "Rose", "Fabre", "F", "60 ans", "sa femme");
    expect((await preview(e)).links.map((l: Any) => l.id)).toEqual(["c.spouse"]);
  });
});

describe("les parents de « leur fils »", () => {
  const line = (given: string, surname: string, sex: string, age: number | null, relation = "") => ({ given, surname, sex, age: age === null ? null : `${age}y`, relation });
  const garnier = [
    line("Louis", "Garnier", "M", 64, "chef"),
    line("Rose", "Serre", "F", 65, "sa femme"),
    line("Pierre", "Dupont", "M", 48, "leur gendre"),
    line("Marie", "Garnier", "F", 36, "sa femme"),
    line("Jean", "Dupont", "M", 18, "leur fils"),
    line("Jules", "Dupont", "M", 1, "leur fils"),
  ];
  it("sont le gendre et sa femme, même si un frère est assez âgé", () => {
    expect(spouseOfAnother(garnier, 1)).toBeNull();
    expect(spouseOfAnother(garnier, 3)).toBe(2);
    expect([4, 5].map((i) => parentsNotHead(garnier, i))).toEqual([{ father: 2, mother: 3 }, { father: 2, mother: 3 }]);
  });
  it("chez une veuve : « leur » désigne le couple, « son fils » reste le sien", () => {
    const list = [line("Rose", "Serre", "F", 69, "veuve"), line("Jean", "Dupont", "M", 35), line("Anne", "Fabre", "F", 27, "sa femme"), line("Paul", "Dupont", "M", 3, "leur fils"), line("Luc", "Dupont", "M", 20, "son fils")];
    expect(spouseOfAnother(list, 2)).toBe(1);
    expect(parentsNotHead(list, 3)).toEqual({ father: 1, mother: 2 });
    expect(parentsNotHead(list, 4)).toBeNull();
  });
  it("suit « femme du fils »", () => {
    const list = [line("Jean", "Dupont", "M", 79, "chef"), line("Pierre", "Dupont", "M", 51, "son fils"), line("Anne", "Fabre", "F", 53, "femme du fils")];
    expect(spouseOfAnother(list, 2)).toBe(1);
  });
  it("ne change rien sans homme de ce nom, avec un frère, un trop jeune, ou le nom du chef", () => {
    const head = [line("Louis", "Garnier", "M", 45, "chef"), line("Rose", "Serre", "F", 40, "épouse")];
    expect(parentsNotHead([...head, line("Ida", "Serre", "F", 6, "fille")], 2)).toBeNull();
    expect(parentsNotHead([...head, line("Ida", "Dupont", "F", 25, "fille"), line("Jo", "Dupont", "M", 24, "fils"), line("Al", "Dupont", "M", 3, "fils")], 4)).toBeNull();
    expect(parentsNotHead([...head, line("Jo", "Dupont", "M", 15, "neveu"), line("Al", "Dupont", "M", 3, "fils")], 3)).toBeNull();
    expect(parentsNotHead([...head, line("Jo", "Garnier", "M", 24, "frère"), line("Al", "Garnier", "M", 3, "fils")], 3)).toBeNull();
  });

  it("les propose au lieu du chef, et n'enregistre que ce qui est coché", async () => {
    const e = entry();
    e.members[1]!.relation = "gendre";
    e.members[3]!.relation = "leur fils";
    const offered = (await preview(e)).links;
    expect(offered.map((l: Any) => [l.id, l.of])).toEqual([["c.spouse.b", "Pierre DUPONT"], ["d.child.b", "Pierre DUPONT"], ["d.child.c", "Marie GARNIER"]]);
    e.links = { "c.spouse.b": true, "d.child.b": true, "d.child.c": true };
    expect((await preview(e)).links.map((l: Any) => l.accepted)).toEqual([true, true, true]);
    await save(e);
    expect(children()).toEqual([["Jules", "Pierre", "Marie"]]);
  });
});

describe("un lien choisi à la main", () => {
  it("relie enfants, parents et couple, et s'annule d'un coup", async () => {
    const { revisionId } = await save(entry({ "c.spouse.b": true, "d.child.b": true, "d.child.c": true, "c.child.a": true }));
    expect(couples()).toEqual([["Louis", null], ["Pierre", "Marie"]]);
    expect(children()).toEqual([["Jules", "Pierre", "Marie"], ["Marie", "Louis", null]]);
    await send(`/api/revisions/${revisionId}/undo`, {});
    expect([couples(), children()]).toEqual([[], []]);
  });

  it("marie deux personnes sans que la liste le dise", async () => {
    await save(entry({ "e.spouse.d": true }, [L("e", "Anne", "Fabre", "F", "22 ans")]));
    expect(couples()).toEqual([["Jules", "Anne"]]);
  });

  it("l'emporte sur le chef que la liste propose comme père", async () => {
    const e = entry({ "d.child.b": true, "d.head": true });
    Object.assign(e.members[3]!, { relation: "fils", surname: "Garnier" });
    expect((await preview(e)).links.map((l: Any) => l.id)).toEqual(["c.spouse.b"]);
    await save(e);
    expect(children()).toEqual([["Jules", "Pierre", null]]);
  });

  it("refuse deux pères, et le dit", async () => {
    const e = entry({ "d.child.b": true, "d.child.a": true });
    expect(codes(await preview(e))).toContain("kin_other_parent");
    await save(e);
    expect(children()).toEqual([["Jules", "Pierre", null]]);
  });

  it("refuse une boucle, et ignore une ligne sans fiche ou disparue", async () => {
    expect(codes(await preview(entry({ "b.child.a": true, "a.child.b": true })))).toContain("kin_loop");
    const e = entry({ "d.child.b": true, "d.child.zz": true, "d.child.d": true, "b.head.a.c": true });
    e.members[3]!.record = false;
    const p = await preview(e);
    expect(codes(p)).toEqual([]);
    await save(e);
    expect(children()).toEqual([]);
  });

  it("dit qu'un lien est déjà dans l'arbre, et respecte un parent connu", async () => {
    await save(entry({ "d.child.b": true, "c.spouse.b": true }));
    const id = (given: string) => String(all(`SELECT person_id FROM person_names WHERE given = '${given}'`)[0]!.person_id);
    const again = (links: Any) => {
      const e = entry(links);
      e.date = "1861";
      e.members = e.members.map((m) => ({ ...m, personId: id(m.given), age: "" }));
      return e;
    };
    expect(codes(await preview(again({ "d.child.b": true, "b.spouse.c": true })))).toEqual(["kin_known", "kin_known"]);
    expect((await preview(again({ "d.child.a": true }))).warnings).toMatchObject([{ code: "kin_other_parent", names: ["Pierre DUPONT"] }]);
    await save(again({ "d.child.c": true }));
    expect(children()).toHaveLength(1);
    expect(children()[0]!.slice(1)).toEqual(["Pierre", "Marie"]);
  });
});
