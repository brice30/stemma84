// Recensement saisi par foyer : enregistrement, liens à cocher, comparaison, annulation, IA. Arbre fictif.
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, householdKind, relationSex } from "@stemma84/core";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => t.close());

type Any = Record<string, any>;
const db = () => t.store.realDb;
const all = (sql: string, ...args: string[]) => db().prepare(sql).all(...args) as Any[];
const count = (table: string) => Number(all(`SELECT COUNT(*) AS n FROM ${table} WHERE deleted_at IS NULL`)[0]!.n);
const events = (id: string, type: string) => all("SELECT * FROM events WHERE person_id = ? AND type = ? AND deleted_at IS NULL ORDER BY created_at, rowid", id, type);
const person = async (given: string, surname: string, sex: string) => (await owner.request("POST", "/api/persons", { given, surname, sex })).json.id as string;
const idOf = (given: string) => String(all("SELECT person_id FROM person_names WHERE given = ? AND deleted_at IS NULL", given)[0]?.person_id);
const TABLES = ["persons", "person_names", "families", "family_children", "events", "sources", "citations", "media", "places", "notes", "census_households", "census_lines"];
const photo = () => JSON.stringify(TABLES.map((x) => all(`SELECT * FROM ${x} WHERE deleted_at IS NULL ORDER BY id`).map(({ version, updated_at, ...row }) => row)));

const place = (detail = "Le Mas") => ({ placeName: "Villeneuve-Exemple", placeDepartment: "30", placeDetail: detail });
const M = (key: string, given: string, surname: string, relation: string, more: Any = {}) => ({ key, given, surname, relation, ...more });
const census = (more: Any = {}): Any => ({
  date: "1891",
  place: place(),
  source: { new: { callNumber: "10 M 12", view: "4" } },
  members: [
    M("a", "Louis", "Dupont", "chef", { sex: "M", age: "40 ans", occupation: "cultivateur" }),
    M("b", "Marie", "Lefèvre", "sa femme", { age: "35 ans" }),
    M("c", "Jules", "Dupont", "leur fils", { birthYear: 1880 }),
    M("d", "Rose", "Martin", "domestique", { age: "18 ans", occupation: "servante" }),
  ],
  ...more,
});
const preview = async (entry: Any) => {
  const r = await owner.request("POST", "/api/census/preview", entry);
  expect(r.json).not.toHaveProperty("error");
  return r.json as Any;
};
const save = async (entry: Any, extra: Any = {}) => owner.request("POST", "/api/census", { ...entry, ...extra, fingerprint: (await preview(entry)).fingerprint });
const saved = async (entry: Any, extra: Any = {}) => {
  const r = await save(entry, extra);
  expect(r.json).toEqual({ personId: expect.any(String), sourceId: expect.any(String), householdId: expect.any(String), revisionId: expect.any(String) });
  return r.json as { personId: string; sourceId: string; householdId: string; revisionId: string };
};
const household = async (key: string) => (await owner.request("GET", `/api/census/household?key=${key}`)).json as Any;
const LINKS = { "b.spouse": true, "c.head": true, "c.spouse": true };

describe("le lien écrit avec le chef", () => {
  it.each([
    ["chef de ménage", "head"], ["sa femme", "spouse"], ["épouse", "spouse"], ["leur fils", "child"], ["fille", "child"],
    ["beau-fils", "family"], ["belle-mère", "family"], ["petit-fils", "family"], ["neveu", "family"], ["femme de chambre", "other"],
    ["domestique", "other"], ["garçon de ferme", "other"], ["pensionnaire", "other"], ["fils adoptif", "family"], ["son", "child"], ["son associé", "other"], ["", "other"],
  ])("%s : %s", (text, kind) => expect(householdKind(text)).toBe(kind));
  it("dit le sexe quand il le peut", () => {
    expect([relationSex("sa femme"), relationSex("leur fils"), relationSex("enfant"), relationSex("son associé")]).toEqual(["F", "M", null, null]);
  });
});

describe("saisir un foyer", () => {
  it("montre tout avant, sans rien changer ni cocher de lien", async () => {
    const before = photo();
    const p = await preview(census());
    expect(photo()).toBe(before);
    expect(p.links.map((l: Any) => [l.id, l.weak, l.accepted])).toEqual([["b.spouse", false, false], ["c.head", false, false], ["c.spouse", true, false]]);
    expect(p.births.map((b: Any) => [b.key, b.accepted])).toEqual([["a", true], ["b", true], ["c", true]]);
    expect(p.changes.filter((c: Any) => c.table === "persons" && c.kind === "create")).toHaveLength(3);
  });

  it("n'enregistre aucun lien de parenté sans la case, et garde le domestique par son nom", async () => {
    const { householdId, sourceId } = await saved(census());
    expect([count("persons"), count("families"), count("family_children"), count("census_lines")]).toEqual([3, 0, 0, 4]);
    const louis = idOf("Louis");
    expect(events(louis, "CENS")[0]).toMatchObject({ date_gedcom: "1891", place_detail: "Le Mas", age: "40y" });
    expect(events(louis, "OCCU")[0]).toMatchObject({ label: "cultivateur", date_gedcom: "1891" });
    expect(events(idOf("Marie"), "CENS")[0]!.notes).toContain("sa femme");
    expect(events(idOf("Jules"), "BIRT")[0]!.date_gedcom).toBe("1880");
    expect(all("SELECT kind, title FROM sources WHERE id = ?", sourceId)[0]).toMatchObject({ kind: "census", title: expect.stringContaining("DUPONT") });
    const h = await household(`h:${householdId}`);
    expect(h.members[3]).toMatchObject({ given: "Rose", personId: null, relation: "domestique", occupation: "servante" });
    // Rose n'apparaît dans aucun texte d'une autre fiche.
    expect(JSON.stringify(all("SELECT notes FROM events"))).not.toMatch(/Rose|MARTIN/i);
  });

  it("crée les liens cochés : un couple, ses enfants", async () => {
    const more = census();
    more.members.push(M("e", "Anne", "Dupont", "leur fille", { age: "3 ans" }));
    await saved({ ...more, links: { ...LINKS, "e.head": true, "e.spouse": true } });
    expect([count("families"), count("family_children")]).toEqual([1, 2]);
    expect(all("SELECT * FROM families")[0]).toMatchObject({ partner1_id: idOf("Louis"), partner2_id: idOf("Marie") });
  });

  it("garde ensemble les enfants d'un seul parent coché", async () => {
    const more = census();
    more.members.push(M("e", "Anne", "Dupont", "leur fille", { age: "3 ans" }));
    await saved({ ...more, links: { "c.head": true, "e.head": true } });
    expect([count("families"), count("family_children")]).toEqual([1, 2]);
    expect(all("SELECT * FROM families")[0]!.partner2_id).toBeNull();
  });

  it("s'annule en entier", async () => {
    await person("Paul", "Ancien", "M");
    const before = photo();
    const { revisionId } = await saved(census({ links: LINKS }), { file: { fileName: "liste.png", data: PNG } });
    expect(count("media")).toBe(1);
    const r = await owner.request("POST", `/api/revisions/${revisionId}/undo`, {});
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(photo()).toBe(before);
  });

  it("ne change jamais une naissance connue, et signale les désaccords", async () => {
    const louis = await person("Louis", "Dupont", "M");
    await owner.request("POST", "/api/events", { personId: louis, type: "BIRT", date: "12 mars 1845" });
    await owner.request("POST", "/api/events", { personId: louis, type: "DEAT", date: "1889" });
    const e = census();
    e.members[0].personId = louis;
    const p = await preview(e);
    expect(p.warnings.map((w: Any) => w.code).sort()).toEqual(["age", "census_dead"]);
    expect(p.births.map((b: Any) => b.key)).not.toContain("a");
    await saved(e);
    expect(events(louis, "BIRT").map((x) => x.date_gedcom)).toEqual(["12 MAR 1845"]);
  });

  it("refuse une naissance estimée décochée", async () => {
    await saved(census({ births: { b: false } }));
    expect(events(idOf("Marie"), "BIRT").every((e) => !e.date_gedcom)).toBe(true);
  });

  it("complète le recensement déjà sur la fiche, sans doublon", async () => {
    const louis = await person("Louis", "Dupont", "M");
    await owner.request("POST", "/api/events", { personId: louis, type: "CENS", date: "1891" });
    const e = census();
    e.members[0].personId = louis;
    await saved(e);
    expect(events(louis, "CENS")).toHaveLength(1);
    expect(events(louis, "CENS")[0]).toMatchObject({ place_detail: "Le Mas", age: "40y" });
  });

  it("ne remplace pas un parent déjà connu", async () => {
    const jules = await person("Jules", "Dupont", "M");
    await owner.request("POST", `/api/persons/${jules}/relatives`, { relation: "father", newPerson: { given: "Autre", surname: "Dupont", sex: "M" } });
    const e = census();
    e.members[2].personId = jules;
    const p = await preview(e);
    expect(p.links.map((l: Any) => l.id)).toEqual(["b.spouse", "c.spouse"]);
    expect(p.warnings).toEqual([expect.objectContaining({ code: "census_other_parent" })]);
  });

  it("donne à la source le nom du chef, même si son ancien titre ressemble à celui d'un autre", async () => {
    const { sourceId } = (await owner.request("POST", "/api/citations", { personId: await person("Paul", "Ancien", "M"), newSource: { title: "Liste de Lefèvre-les-Bains", kind: "census" } })).json as { sourceId: string };
    await saved(census({ source: { id: sourceId } }));
    expect(all("SELECT title FROM sources WHERE id = ?", sourceId)[0]!.title).toBe("Recensement - DUPONT Louis");
  });

  it("refuse une saisie incomplète, une source déjà saisie, une liste qui a changé", async () => {
    const error = async (e: Any) => (await owner.request("POST", "/api/census/preview", e)).json.error;
    expect(await error(census({ date: "" }))).toBe("census_date_required");
    expect(await error(census({ members: [] }))).toBe("census_members_required");
    expect(await error(census({ members: [M("a", "Louis", "Dupont", "chef", { birthYear: 40 })] }))).toBe("census_birth_year");
    const { sourceId } = await saved(census());
    expect(await error(census({ source: { id: sourceId } }))).toBe("census_exists");
    const other = census({ date: "1896" });
    const p = await preview(other);
    const stale = await owner.request("POST", "/api/census", { ...other, members: other.members.slice(0, 2), fingerprint: p.fingerprint });
    expect([stale.status, stale.json.error]).toEqual([409, "act_changed"]);
  });
});

describe("retrouver et comparer", () => {
  /** 1891, puis 1896 : Jules mort, Rose partie, Anne née, un pensionnaire arrivé. */
  async function two() {
    const first = await saved(census({ links: LINKS }));
    const [louis, marie, jules] = [idOf("Louis"), idOf("Marie"), idOf("Jules")];
    await owner.request("POST", "/api/events", { personId: jules, type: "DEAT", date: "5 mai 1894" });
    const anne = await person("Anne", "Dupont", "F");
    await owner.request("POST", "/api/events", { personId: anne, type: "BIRT", date: "1893" });
    const next = census({
      date: "1896",
      members: [
        M("a", "Louis", "Dupont", "chef", { personId: louis, age: "45 ans" }),
        M("b", "Marie", "Lefèvre", "femme", { personId: marie, age: "40 ans" }),
        M("c", "Anne", "Dupont", "fille", { personId: anne, age: "3 ans" }),
        M("d", "Émile", "Roux", "pensionnaire", { age: "60 ans" }),
      ],
    });
    return { first, next, louis, marie, jules, anne };
  }

  it("propose le foyer précédent sans le choisir, puis dit qui arrive et qui part", async () => {
    const { first, next } = await two();
    const s = (await owner.request("POST", "/api/census/suggest", next)).json as Any;
    expect(s.previous[0]).toMatchObject({ key: `h:${first.householdId}`, year: 1891, sameAddress: true });
    expect(s.previous[0].shared).toHaveLength(2);
    expect((await preview(next)).comparison).toBeNull();
    const c = (await preview({ ...next, previous: s.previous[0].key })).comparison;
    expect(c.present).toHaveLength(2);
    expect(c.arrivals.map((x: Any) => [x.name, x.facts])).toEqual([["Anne DUPONT", [{ code: "born", date: "1893" }]], ["Émile ROUX", []]]);
    expect(c.departures.map((x: Any) => [x.name, x.facts])).toEqual([["Jules DUPONT", [{ code: "died", date: "5 MAY 1894" }]], ["Rose MARTIN", []]]);
    const { householdId } = await saved({ ...next, previous: s.previous[0].key });
    expect((await household(`h:${householdId}`)).comparison.departures).toHaveLength(2);
  });

  it("compare aussi avec des recensements saisis fiche par fiche", async () => {
    const louis = await person("Louis", "Dupont", "M");
    const paul = await person("Paul", "Dupont", "M");
    for (const id of [louis, paul]) await owner.request("POST", "/api/events", { personId: id, type: "CENS", date: "1886", ...place() });
    const e = census();
    e.members[0].personId = louis;
    const s = (await owner.request("POST", "/api/census/suggest", e)).json as Any;
    expect(s.previous[0]).toMatchObject({ key: expect.stringMatching(/^e:/), members: ["Louis DUPONT", "Paul DUPONT"] });
    const { householdId } = await saved({ ...e, previous: s.previous[0].key });
    expect((await household(`h:${householdId}`)).comparison.departures.map((x: Any) => x.name)).toEqual(["Paul DUPONT"]);
  });

  it("refuse un foyer précédent qui n'est pas antérieur", async () => {
    const { first } = await two();
    expect((await owner.request("POST", "/api/census/preview", census({ date: "1886", previous: `h:${first.householdId}` }))).json.error).toBe("census_previous");
  });

  it("montre les homonymes sans choisir, la fiche dont la famille concorde d'abord", async () => {
    const { louis } = await two();
    const other = await person("Louis", "Dupont", "M");
    await owner.request("POST", "/api/events", { personId: other, type: "BIRT", date: "1850" });
    const s = (await owner.request("POST", "/api/census/suggest", census({ date: "1901" }))).json as Any;
    const ids = s.suggestions.a.map((c: Any) => c.id ?? c.personId);
    expect(ids[0]).toBe(louis);
    expect(ids).toContain(other);
    expect((await preview(census({ date: "1901" }))).lookalikes.map((l: Any) => l.key)).toContain("a");
  });

  it("donne la famille proche des fiches choisies et proposées", async () => {
    const { louis } = await two();
    const entry = census({ date: "1901" });
    const names = (s: Any, ids: string[]) => ids.map((id) => s.kin.people[id].given);
    // Louis est seulement proposé, puis choisi : ses liens sont ceux de l'arbre dans les deux cas.
    for (const chosen of [false, true]) {
      if (chosen) entry.members[0].personId = louis;
      const s = (await owner.request("POST", "/api/census/suggest", entry)).json as Any;
      const family = s.kin.families.find((f: Any) => f.partners.includes(louis) && f.children.length > 0);
      expect(names(s, family.partners).sort()).toEqual(["Louis", "Marie"]);
      expect(names(s, family.children)).toContain("Jules");
      expect(s.kin.people[family.children[0]].death).toBe(1894);
    }
    expect(((await owner.request("POST", "/api/census/suggest", { members: [] })).json as Any).kin).toEqual({ people: {}, families: [] });
  });

  it("dit quels recensements manquent", async () => {
    const { jules } = await two();
    const r = (await owner.request("GET", `/api/census/missing?personId=${jules}`)).json as Any;
    expect(r).toMatchObject({ birthKnown: true });
    expect(r.missing.map((m: Any) => m.year)).toEqual([1881, 1886]);
  });

  it("cherche par nom, commune et année, et liste les recensements à saisir", async () => {
    await two();
    await owner.request("POST", "/api/citations", { personId: idOf("Louis"), newSource: { title: "Recensement à lire", kind: "census" } });
    const find = async (q: string) => (await owner.request("GET", `/api/census?${q}`)).json as Any;
    expect((await find("q=martin")).total).toBe(1);
    expect((await find("commune=villeneuve&year=1891")).total).toBe(1);
    expect((await find("year=1901")).total).toBe(0);
    expect((await find("")).toEnter.map((s: Any) => s.title)).toHaveLength(1);
  });
});

describe("filtrer et trier les foyers", () => {
  it("par commune exacte, avec les années et communes possibles", async () => {
    const at = (date: string, placeName: string, surname: string) => census({ date, place: { placeName, placeDepartment: "30" }, source: { new: { title: `${placeName} ${date}` } }, members: [M("a", "Paul", surname, "chef", { sex: "M", age: "40 ans" })] });
    await saved(at("1891", "Villeneuve-Exemple", "Bernard"));
    await saved(at("1881", "Villeneuve-Exemple", "Zola"));
    await saved(at("1901", "Écully-Exemple", "Martin"));
    const paul = await person("Paul", "Seul", "M");
    await owner.request("POST", "/api/events", { personId: paul, type: "CENS", date: "1886" });
    const find = async (q = "") => (await owner.request("GET", `/api/census?${q}`)).json as Any;
    const years = (r: Any) => r.households.map((h: Any) => h.year);

    expect(years(await find())).toEqual([1881, 1886, 1891, 1901]);
    expect(years(await find("sort=recent"))).toEqual([1901, 1891, 1886, 1881]);
    // L'accent ne compte pas ; sans commune, à la fin.
    expect(years(await find("sort=commune"))).toEqual([1901, 1881, 1891, 1886]);
    expect(years(await find("sort=name"))).toEqual([1891, 1901, 1886, 1881]);
    expect(years(await find("sort=inconnu"))).toEqual([1881, 1886, 1891, 1901]);

    const { communes } = await find();
    expect(communes.map((c: Any) => [c.name, c.count])).toEqual([[expect.stringContaining("Écully"), 1], [expect.stringContaining("Villeneuve"), 2], [null, 1]]);
    const town = await find(`placeId=${communes[1].id}`);
    expect([years(town), town.years, town.communes.length]).toEqual([[1881, 1891], [1881, 1891], 3]);
    expect(years(await find("placeId=none"))).toEqual([1886]);
    expect((await find("year=1901")).communes).toHaveLength(1);
  });
});

describe("les chiffres du tableau de bord", () => {
  const people = async (kind: string, value: string | number, more = "") => (await owner.request("GET", `/api/dashboard/people?kind=${kind}&value=${value}${more}`)).json.people as Any[];

  it("compte foyers et personnes, ancêtres trouvés et à chercher, comme leurs listes", async () => {
    await saved(census({ links: LINKS }));
    let d = (await owner.request("GET", "/api/dashboard")).json as Any;
    // Sans individu principal : aucun ancêtre. La domestique, sans fiche, n'est pas comptée.
    expect(d.census).toEqual({ households: 1, people: 3, toEnter: 0, years: [{ year: 1891, households: 1, people: 3, found: 0, missing: 0 }] });

    const [louis, marie, jules] = [idOf("Louis"), idOf("Marie"), idOf("Jules")];
    await owner.request("PUT", "/api/preferences", { ...DEFAULT_PREFERENCES, general: { ...DEFAULT_PREFERENCES.general, rootPersonId: jules } });
    await owner.request("POST", "/api/events", { personId: louis, type: "DEAT", date: "1900" });
    await owner.request("POST", "/api/events", { personId: marie, type: "DEAT", date: "1903" });
    await owner.request("POST", "/api/citations", { personId: louis, newSource: { title: "Recensement à lire", kind: "census" } });
    d = (await owner.request("GET", "/api/dashboard")).json as Any;
    expect(d.census.toEnter).toBe(1);
    const year = (y: number) => d.census.years.find((x: Any) => x.year === y);
    expect(year(1891)).toEqual({ year: 1891, households: 1, people: 3, found: 2, missing: 0 });
    expect(year(1896)).toEqual({ year: 1896, households: 0, people: 0, found: 0, missing: 2 });
    // Louis est mort en 1900.
    expect(year(1901)).toMatchObject({ found: 0, missing: 1 });
    expect(year(1906)).toBeUndefined();
    for (const y of d.census.years) {
      expect(await people("census", y.year)).toHaveLength(y.people);
      expect(await people("censusFound", y.year)).toHaveLength(y.found);
      expect(await people("censusMissing", y.year)).toHaveLength(y.missing);
    }
    expect(await people("censusMissing", 1901)).toEqual([{ id: marie, sosa: 3, censusAge: 45 }]);
    // Les mêmes années que sur la fiche.
    const sheet = (await owner.request("GET", `/api/census/missing?personId=${marie}`)).json.missing.map((m: Any) => m.year);
    expect(d.census.years.map((y: Any) => y.year).filter((y: number) => sheet.includes(y))).toEqual(sheet);

    d = (await owner.request("GET", "/api/dashboard?from=1895&to=1900")).json as Any;
    expect(d.census).toMatchObject({ households: 0, people: 0, years: [{ year: 1896, missing: 2 }] });
    expect(await people("census", "all", "&from=1895&to=1900")).toEqual([]);
    expect(await people("census", "all")).toHaveLength(3);
  });
});

describe("suivre les autres outils", () => {
  it("fusion, suppression d'une fiche et de la source", async () => {
    const { householdId, sourceId } = await saved(census());
    const twin = await person("Louis", "Dupont", "M");
    const louis = String(all("SELECT person_id FROM census_lines WHERE position = 0")[0]!.person_id);
    const differences = (await owner.request("GET", `/api/persons/${twin}/merge/${louis}`)).json.details as { key: string }[];
    const merged = await owner.request("POST", `/api/persons/${twin}/merge/${louis}`, { confirm: true, choices: Object.fromEntries(differences.map((d) => [d.key, "b"])) });
    expect(merged.status, JSON.stringify(merged.json)).toBe(200);
    expect((await household(`h:${householdId}`)).members[0].personId).toBe(twin);
    await owner.request("DELETE", `/api/persons/${idOf("Marie")}`, {});
    expect((await household(`h:${householdId}`)).members[1]).toMatchObject({ personId: null, given: "Marie" });
    await owner.request("DELETE", `/api/sources/${sourceId}`, {});
    expect([count("census_households"), count("census_lines")]).toEqual([0, 0]);
  });

  it("écrit les noms sans fiche dans l'export GEDCOM", async () => {
    await saved(census());
    const r = await owner.request("GET", "/api/gedcom/export");
    expect(r.response.body).toContain("Ménage au recensement de 1891");
    expect(r.response.body).toContain("Rose MARTIN, domestique, 18 ans, servante");
    // Le même fichier sans les vivants tait un recensement récent.
    await saved(census({ date: "1990", members: [M("a", "Hector", "Vivant", "chef", { age: "20 ans" }), M("b", "Zoé", "Locataire", "pensionnaire")] }));
    expect((await owner.request("GET", "/api/gedcom/export")).response.body).toContain("Zoé LOCATAIRE");
    expect((await owner.request("GET", "/api/gedcom/export?living=without")).response.body).not.toMatch(/Zoé|Hector/);
  });
});

describe("supprimer un foyer en double", () => {
  const CITED = ["persons", "person_names", "families", "family_children", "events", "citations", "sources", "media"];
  const rows = (tables: string[]) => JSON.stringify(tables.map((x) => all(`SELECT * FROM ${x} ORDER BY id`)));
  const lines = (id: string) => all("SELECT id, position, person_id, event_id, surname, given, age, occupation, relation, deleted_at FROM census_lines WHERE household_id = ? ORDER BY position", id);
  /** Le même ménage saisi deux fois, sous deux sources : mêmes fiches, mêmes événements. */
  const twice = async () => {
    const kept = await saved(census(), { file: { data: PNG, fileName: "liste.png" } });
    const again = census({ source: { new: { callNumber: "10 M 12 bis", view: "4" } } });
    again.members = again.members.map((m: Any) => (m.key === "d" ? m : { ...m, personId: idOf(m.given) }));
    const twin = await saved(again);
    const shared = (id: string) => lines(id).map((l) => l.event_id);
    expect(shared(twin.householdId)).toEqual(shared(kept.householdId));
    expect(shared(kept.householdId).filter(Boolean)).toHaveLength(3);
    return { kept, twin };
  };
  const remove = (id: string) => owner.request("DELETE", `/api/census/${id}`);

  it("ne retire que lui et ses lignes ; l'annuler le rétablit dans l'ordre", async () => {
    const { kept, twin } = await twice();
    const removal = (await owner.request("GET", `/api/census/${twin.householdId}/removal`)).json as Any;
    expect(removal).toMatchObject({ date: "1891", placeDetail: "Le Mas", source: { id: twin.sourceId, images: 0 }, eventsLeftAlone: 0 });
    expect(removal.members.map((m: Any) => m.name)).toEqual(["Louis DUPONT", "Marie LEFÈVRE", "Jules DUPONT", "Rose MARTIN"]);
    const [others, keptLines, twinLines] = [rows(CITED), lines(kept.householdId), lines(twin.householdId)];
    const r = await remove(twin.householdId);
    expect(r.json).toEqual({ ok: true, revisionId: expect.any(String) });
    expect(rows(CITED)).toBe(others);
    expect(lines(kept.householdId)).toEqual(keptLines);
    expect(lines(twin.householdId).every((l) => l.deleted_at)).toBe(true);
    expect((await owner.request("GET", "/api/census")).json.households.map((h: Any) => h.key)).toEqual([`h:${kept.householdId}`]);
    expect([(await remove(twin.householdId)).status, (await remove("inconnu")).json.error]).toEqual([404, "household_not_found"]);
    const [revision] = (await owner.request("GET", "/api/revisions")).json.revisions as Any[];
    expect(revision!.subjects[0].name).toBe("Louis DUPONT, 1891");

    expect((await owner.request("POST", `/api/revisions/${r.json.revisionId}/undo`, {})).status).toBe(200);
    expect(lines(twin.householdId)).toEqual(twinLines);
    expect((await household(`h:${twin.householdId}`)).members).toHaveLength(4);
    expect(rows(CITED)).toBe(others);
  });

  it("signale les événements qu'aucun autre foyer ne porte, et remet le lien du recensement suivant", async () => {
    const first = await saved(census());
    const next = await saved(census({ date: "1896", previous: `h:${first.householdId}`, members: census().members.map((m: Any) => (m.key === "d" ? m : { ...m, personId: idOf(m.given) })) }));
    const previous = () => all("SELECT previous_id FROM census_households WHERE id = ?", next.householdId)[0]!.previous_id;
    expect(previous()).toBe(first.householdId);
    expect((await owner.request("GET", `/api/census/${first.householdId}/removal`)).json.eventsLeftAlone).toBe(3);
    const { revisionId } = (await remove(first.householdId)).json;
    expect(previous()).toBeNull();
    await owner.request("POST", `/api/revisions/${revisionId}/undo`, {});
    expect(previous()).toBe(first.householdId);
  });

  it("la source en double part ensuite, et revient avant le foyer", async () => {
    const { kept, twin } = await twice();
    for (const c of all("SELECT id FROM citations WHERE source_id = ? AND deleted_at IS NULL", twin.sourceId)) await owner.request("DELETE", `/api/citations/${c.id}`);
    const removeSource = () => owner.request("POST", `/api/sources/${twin.sourceId}/delete-duplicate`, { keepSourceId: kept.sourceId });
    expect((await removeSource()).json.error).toBe("source_not_empty");
    const { revisionId } = (await remove(twin.householdId)).json;
    expect((await removeSource()).status).toBe(200);
    const [source] = (await owner.request("GET", "/api/revisions")).json.revisions as Any[];
    for (const force of [false, true]) expect((await owner.request("POST", `/api/revisions/${revisionId}/undo`, { force })).json.error).toBe("undo_source_first");
    expect(all("SELECT 1 FROM census_households WHERE id = ? AND deleted_at IS NULL", twin.householdId)).toHaveLength(0);
    for (const id of [source!.id, revisionId]) expect((await owner.request("POST", `/api/revisions/${id}/undo`, {})).status).toBe(200);
    expect((await household(`h:${twin.householdId}`)).sourceId).toBe(twin.sourceId);
  });
});

describe("l'IA", () => {
  const bearer = async (scope: "read" | "propose") => {
    const token = (await owner.request("POST", "/api/tokens", { name: "Essai", scope })).json.token as string;
    return async (method: "GET" | "POST", url: string, payload?: object) => {
      const r = await t.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
      return { status: r.statusCode, json: r.json() as Any };
    };
  };
  const proposal = (body: Any) => ({ operation: "enter_census", method: "POST", path: "/api/census", body, summary: "Saisir le foyer Dupont, 1891", reason: "Liste lue" });
  const proposed = (): Any => {
    const { source: _s, place: p, ...rest } = census();
    return { ...rest, ...p, newSource: { callNumber: "10 M 12" }, members: rest.members.map(({ key: _k, ...m }: Any) => m) };
  };

  it("ne voit ni les vivants ni les noms sans fiche d'un recensement récent", async () => {
    await saved(census());
    await saved(census({ date: "1990", members: [M("a", "Hector", "Vivant", "chef", { age: "20 ans" }), M("b", "Zoé", "Locataire", "pensionnaire", { age: "20 ans" })] }));
    const ai = await bearer("read");
    const r = await ai("GET", "/api/census");
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).not.toMatch(/Hector|Zoé|VIVANT|LOCATAIRE/i);
    expect(JSON.stringify(r.json)).toContain("Rose MARTIN");
    expect(r.json.households.every((h: Any) => h.year === 1891)).toBe(true);
  });

  it("n'écrit pas elle-même, et sa proposition ne s'accepte pas d'un clic", async () => {
    const louis = await person("Louis", "Dupont", "M");
    const ai = await bearer("propose");
    for (const url of ["/api/census", "/api/census/preview", "/api/census/suggest"]) expect((await ai("POST", url, census())).status).toBe(403);
    const body = proposed();
    body.members[0] = { ...body.members[0], personId: louis, doubt: "âge effacé" };
    const before = photo();
    const sent = await ai("POST", "/api/proposals", proposal(body));
    expect(sent.status, JSON.stringify(sent.json)).toBeLessThan(300);
    const [p] = (await owner.request("GET", "/api/proposals?status=pending")).json as Any[];
    const refused = await owner.request("POST", `/api/proposals/${p!.id}/accept`, {});
    expect([refused.status, refused.json.error]).toEqual([409, "census_review_required"]);
    expect((await ai("GET", `/api/census/proposal/${p!.id}`)).status).toBe(403);
    expect(photo()).toBe(before);

    // La page : la fiche reconnue vient en premier, sans être choisie.
    const page = (await owner.request("GET", `/api/census/proposal/${p!.id}`)).json as Any;
    expect(page.body.members[0]).toMatchObject({ personId: louis, doubt: "âge effacé" });
    const entry = census();
    entry.members[0].hintId = louis;
    const s = (await owner.request("POST", "/api/census/suggest", entry)).json as Any;
    expect(s.suggestions.a[0].reasons[0].code).toBe("ai");
    entry.members[0].personId = louis;
    const { revisionId } = await saved(entry, { proposalId: p!.id });
    expect(all("SELECT status, decided_by FROM proposals")[0]).toMatchObject({ status: "accepted", decided_by: "proprietaire" });
    expect((await save(census({ date: "1896" }), { proposalId: p!.id })).json.error).toBe("already_decided");
    expect((await owner.request("POST", `/api/revisions/${revisionId}/undo`, {})).status).toBe(200);
    expect(photo()).toBe(before);
  });

  it("montre la page de la liste quand un autre foyer l'a déjà apportée", async () => {
    await saved(census(), { file: { data: PNG, fileName: "liste.png" } });
    const [m] = all("SELECT id FROM media WHERE deleted_at IS NULL");
    const ai = await bearer("propose");
    const pages = async (more: Any) => {
      const body = { ...proposed(), newSource: { callNumber: "10M12", view: "4" }, placeDetail: "La Tour", ...more };
      expect((await ai("POST", "/api/proposals", proposal(body))).status).toBeLessThan(300);
      const { id } = all("SELECT id FROM proposals ORDER BY rowid DESC LIMIT 1")[0]!;
      return ((await owner.request("GET", `/api/census/proposal/${id}`)).json.pages as Any[]).map((p) => p.id);
    };
    expect(await pages({})).toEqual([m!.id]);
    // Même cote et même vue, mais une autre année, une autre commune ou une autre vue : une autre page.
    expect(await pages({ date: "1896" })).toEqual([]);
    expect(await pages({ placeName: "Autreville-Exemple" })).toEqual([]);
    expect(await pages({ newSource: { callNumber: "10 M 12", view: "5" } })).toEqual([]);
    const second = await saved(census({ mediaId: m!.id, place: place("La Tour") }));
    expect(all("SELECT id FROM media WHERE source_id = ? AND deleted_at IS NULL", second.sourceId)).toHaveLength(1);
  });

  it("retrouve la page du registre quand la cote dit une pièce, d'abord d'après une image rangée", async () => {
    const name = (n: number) => `FRAD005_6M_00999_00${n}.png`;
    for (const n of [53, 54, 60]) writeFileSync(path.join(t.config.importDir, name(n)), Buffer.from(PNG, "base64"));
    const repository = (await owner.request("POST", "/api/repositories", { name: "Archives d'exemple", departmentCode: "05" })).json as Any;
    const source = async (view: string) => ((await owner.request("POST", "/api/sources", { title: `Recensement vue ${view}`, kind: "census", callNumber: "6 M 999/5", view, repositoryId: repository.id })).json as Any).id as string;
    const pages = async () => ((await owner.request("GET", "/api/media/import?names=1")).json as Any).files.map((f: Any) => [f.path, f.page?.view ?? null, f.page?.sure ?? null]);
    // Une seule vue attendue : trois fichiers possibles, rien n'est dit.
    const first = await source("4");
    expect(await pages()).toEqual([[name(53), null, null], [name(54), null, null], [name(60), null, null]]);
    await source("5");
    expect(await pages()).toEqual([[name(53), 4, true], [name(54), 5, true], [name(60), null, null]]);
    // Une fois la première rangée, elle donne le décalage de toute la pièce.
    expect((await owner.request("POST", "/api/media/import/attach", { file: name(53), sourceId: first })).status).toBeLessThan(300);
    await source("11");
    expect(await pages()).toEqual([[name(54), 5, true], [name(60), 11, true]]);
  });

  it("prend l'image dans le dossier d'import, qu'elle quitte une fois le foyer enregistré", async () => {
    const drop = (name: string, data = Buffer.from(PNG, "base64")) => (writeFileSync(path.join(t.config.importDir, name), data), path.join(t.config.importDir, name));
    const file = drop("FRAD030_135_1891_10M12_0004.png");
    const list = (await owner.request("GET", "/api/media/import?names=1")).json as Any;
    expect(list.files).toMatchObject([{ path: "FRAD030_135_1891_10M12_0004.png", proposed: false }]);
    expect((await owner.request("POST", "/api/act-entry/file", { importPath: list.files[0].path })).json).toMatchObject({ mimeType: "image/png", known: [] });

    // Refusé : le fichier reste où il est.
    expect((await owner.request("POST", "/api/census", { ...census(), file: { importPath: list.files[0].path }, fingerprint: "autre" })).status).toBe(409);
    expect((await save(census(), { file: { importPath: "../stemma.db" } })).json.error).toBe("import_path_invalid");
    expect((await save(census(), { file: { importPath: "absent.png" } })).json.error).toBe("import_file_missing");
    expect(existsSync(file)).toBe(true);
    expect(count("persons")).toBe(0);

    const first = await saved(census(), { file: { importPath: list.files[0].path } });
    expect(all("SELECT original_name FROM media WHERE source_id = ? AND deleted_at IS NULL", first.sourceId)).toEqual([{ original_name: "FRAD030_135_1891_10M12_0004.png" }]);
    expect(existsSync(file)).toBe(false);

    // Une proposition de l'IA attend ce fichier pour un autre acte : il reste dans le dossier.
    const waited = drop("autre.png");
    const ai = await bearer("propose");
    const attach = { operation: "attach_media", method: "POST", path: "/api/media/import/attach", summary: "Ranger la page", reason: "Lu", body: { file: "autre.png", sourceId: first.sourceId } };
    const sent = await ai("POST", "/api/proposals", attach);
    expect(sent.status, JSON.stringify(sent.json)).toBeLessThan(300);
    await saved(census({ date: "1896" }), { file: { importPath: "autre.png" } });
    expect(existsSync(waited)).toBe(true);
  });

  it("retrouve les deux pages d'un foyer, et range leurs images dans l'ordre", async () => {
    const png = (n: number) => Buffer.concat([Buffer.from(PNG, "base64"), Buffer.from([n])]);
    const drop = (name: string, n: number) => (writeFileSync(path.join(t.config.importDir, name), png(n)), path.join(t.config.importDir, name));
    const ai = await bearer("propose");
    const send = (body: Any) => ai("POST", "/api/proposals", proposal({ ...proposed(), newSource: { callNumber: "10 M 12", view: "4-5" }, ...body }));
    const open = async (body: Any) => {
      const r = await send(body);
      expect(r.status, JSON.stringify(r.json)).toBeLessThan(300);
      const { id } = all("SELECT id FROM proposals ORDER BY rowid DESC LIMIT 1")[0]!;
      return { id: String(id), pages: (await owner.request("GET", `/api/census/proposal/${id}`)).json.pages as Any[] };
    };
    for (const pages of [[], [{}], [{ view: "4" }, { view: "4" }], [{ view: "4", path: "x" }], [1, 2, 3, 4, 5].map((v) => ({ view: String(v) }))]) expect((await send({ pages })).json.error).toBe("census_pages");
    expect((await send({ pages: [{ mediaId: "inconnue" }] })).json.error).toBe("image_not_found");
    expect((await send({ pages: [{ file: "../stemma.db" }] })).json.error).toBe("import_path_invalid");
    expect((await send({ pages: [{ url: "http://127.0.0.1/a.jpg" }] })).status).toBe(400);

    // Rien ne porte ces vues : elles manquent, avec l'adresse que l'IA a donnée.
    const none = await open({ pages: [{ view: 4 }, { view: "5", url: "https://archives.example.org/p5.jpg" }] });
    expect(none.pages).toMatchObject([{ state: "missing", view: "4", url: null }, { state: "missing", view: "5", url: "https://archives.example.org/p5.jpg" }]);

    // Dans le dossier d'import : l'une est nommée, l'autre se reconnaît à sa cote et à sa vue.
    const second = drop("suite.png", 5);
    const first = drop("FRAD030_135_1891_10M12_0004.png", 4);
    const found = await open({ pages: [{ view: "4" }, { view: "5", file: "suite.png" }] });
    expect(found.pages).toMatchObject([{ state: "import", path: "FRAD030_135_1891_10M12_0004.png" }, { state: "import", path: "suite.png" }]);
    const entry = census({ source: { new: { callNumber: "10 M 12", view: "4-5" } } });
    // La suite est donnée d'abord : c'est l'ordre des pages qui compte, pas celui des noms.
    for (const p of all("SELECT id FROM proposals WHERE id <> ?", found.id)) await owner.request("POST", `/api/proposals/${p.id}/reject`, {});
    const images = [{ importPath: found.pages[0]!.path, view: "4" }, { importPath: "suite.png", view: "5" }];
    expect((await save(entry, { images: [images[0], images[0]] })).json.error).toBe("already_attached");
    expect((await save(entry, { images, file: { importPath: "suite.png" } })).status).toBe(400);
    const { sourceId } = await saved(entry, { images, proposalId: found.id });
    const stored = (id: string) => all("SELECT id, sha256, view FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position", id);
    expect(stored(sourceId).map((m) => m.view)).toEqual(["4", "5"]);
    expect([existsSync(first), existsSync(second)]).toEqual([false, false]);

    // Un foyer qui commence sur la seconde page : son image est reprise, la suivante manque.
    const next = await open({ newSource: { callNumber: "10 M 12", view: "5-6" }, placeDetail: "La Tour", pages: [{ view: "5" }, { view: "6" }] });
    expect(next.pages).toMatchObject([{ state: "tree", id: stored(sourceId)[1]!.id }, { state: "missing", view: "6" }]);
    const other = await saved(census({ place: place("La Tour"), source: { new: { callNumber: "10 M 12", view: "5-6" } } }), { images: [{ mediaId: next.pages[0]!.id, view: "5" }, { data: png(6).toString("base64"), fileName: "a.png", view: "6" }] });
    expect(stored(other.sourceId).map((m) => m.view)).toEqual(["5", "6"]);
    expect(stored(other.sourceId)[0]!.sha256).toBe(stored(sourceId)[1]!.sha256);

    // Le recensement est dans l'arbre avec sa seconde page seulement : la première passe devant.
    const alone = (await owner.request("POST", "/api/sources", { title: "Recensement", kind: "census" })).json.id as string;
    await owner.request("POST", `/api/sources/${alone}/images`, { data: png(8).toString("base64"), fileName: "b.png" });
    const own = stored(alone)[0]!.id;
    await saved(census({ date: "1901", source: { id: alone } }), { images: [{ data: png(7).toString("base64"), fileName: "c.png", view: "7" }, { mediaId: own, view: "8" }] });
    expect(stored(alone)).toHaveLength(2);
    expect(stored(alone)[1]!.id).toBe(own);

    // Une image supprimée depuis n'empêche pas d'ouvrir la proposition.
    const kept = await open({ pages: [{ view: "4", mediaId: stored(sourceId)[0]!.id }, { view: "9" }] });
    expect(kept.pages[0]).toMatchObject({ state: "tree" });
    expect((await owner.request("DELETE", `/api/sources/${sourceId}`, {})).status).toBe(200);
    expect(((await owner.request("GET", `/api/census/proposal/${kept.id}`)).json.pages as Any[]).map((p) => p.state)).toEqual(["missing", "missing"]);
  });

  it("range l'image donnée pour un recensement qui n'en avait pas", async () => {
    const { sourceId, revisionId } = await saved(census());
    await owner.request("POST", `/api/revisions/${revisionId}/undo`, {});
    const id = (await owner.request("POST", "/api/sources", { title: "Recensement", kind: "census" })).json.id as string;
    expect(id).not.toBe(sourceId);
    await saved(census({ source: { id } }), { file: { data: PNG, fileName: "liste.png" } });
    expect(all("SELECT id FROM media WHERE source_id = ? AND deleted_at IS NULL", id)).toHaveLength(1);
  });

  it("reçoit une erreur claire quand la proposition ne tient pas", async () => {
    const ai = await bearer("propose");
    const error = async (body: Any) => (await ai("POST", "/api/proposals", proposal(body))).json.error;
    expect(await error({ ...proposed(), newSource: undefined })).toBe("census_source_required");
    expect(await error({ ...proposed(), members: [{ given: "Louis", surname: "Dupont", fatherId: "x" }] })).toBe("census_member_fields");
    expect(await error({ ...proposed(), date: "" })).toBe("census_date_required");
    expect(count("persons")).toBe(0);
  });
});
