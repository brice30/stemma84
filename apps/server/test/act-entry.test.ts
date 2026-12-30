// Saisie à partir de l'acte : pistes, aperçu, enregistrement d'un bloc, annulation. Arbre fictif.
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { compareDates } from "../src/acts/apply.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
/** Une image PNG d'un point. */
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
const person = async (given: string, surname: string, sex: string) => (await owner.request("POST", "/api/persons", { given, surname, sex })).json.id as string;
const event = async (body: Any) => (await owner.request("POST", "/api/events", body)).json.id as string;
const relative = async (id: string, body: Any) => (await owner.request("POST", `/api/persons/${id}/relatives`, body)).json as { personId: string; familyId: string };
const record = async (id: string) => (await owner.request("GET", `/api/persons/${id}`)).json as Any;

const preview = async (entry: Any) => {
  const r = await owner.request("POST", "/api/act-entry/preview", entry);
  expect(r.json).not.toHaveProperty("error");
  return r.json as Any;
};
/** Vérifie puis enregistre, comme l'écran. */
const save = async (entry: Any, extra: Any = {}) => {
  const p = await preview(entry);
  return owner.request("POST", "/api/act-entry", { ...entry, ...extra, fingerprint: p.fingerprint });
};
const saved = async (entry: Any, extra: Any = {}) => {
  const r = await save(entry, extra);
  expect(r.json).toEqual({ personId: expect.any(String), sourceId: expect.any(String), revisionId: expect.any(String) });
  return r.json as { personId: string; sourceId: string; revisionId: string };
};

const P = (key: string, given: string, surname: string, more: Any = {}) => ({ key, role: key, given, surname, ...more });
const birth = (more: Any = {}, people: Any[] = []): Any => ({
  type: "BIRT",
  date: "12 mars 1851",
  place: { placeName: "Villeneuve-Exemple", placeDepartment: "30" },
  source: { new: { callNumber: "5 E 12", view: "71", recordNumber: "18" } },
  people: [P("child", "Louis", "Dupont", { sex: "M" }), P("father", "Pierre", "Dupont", { age: "30 ans", occupation: "laboureur", residence: { placeName: "Villeneuve-Exemple", placeDepartment: "30", placeDetail: "Le Mas" } }), P("mother", "Anne", "Lefèvre"), ...people],
  ...more,
});
const events = (id: string, type: string) => all("SELECT * FROM events WHERE person_id = ? AND type = ? AND deleted_at IS NULL ORDER BY created_at, rowid", id, type);
/** Chaque table de l'arbre, sans les colonnes techniques : pour comparer avant et après. */
const photo = () =>
  JSON.stringify(
    ["persons", "person_names", "families", "family_children", "events", "event_participants", "sources", "citations", "media", "places", "notes", "research_tasks"].map((x) =>
      all(`SELECT * FROM ${x} WHERE deleted_at IS NULL ORDER BY id`).map(({ version, updated_at, ...row }) => row),
    ),
  );

describe("comparer la date de l'arbre et celle de l'acte", () => {
  it.each([
    ["12 MAR 1851", "12 MAR 1851", "same"],
    ["ABT 1850", "12 MAR 1851", "finer"],
    ["1851", "12 MAR 1851", "finer"],
    ["12 MAR 1851", "MAR 1851", "coarser"],
    ["12 MAR 1851", "13 MAR 1851", "different"],
    ["BEF 1840", "1851", "different"],
  ])("%s / %s : %s", (a, b, expected) => expect(compareDates(a, b)).toBe(expected));
});

describe("naissance", () => {
  it("montre tout avant d'enregistrer, sans rien changer", async () => {
    const before = photo();
    const p = await preview(birth());
    expect(photo()).toBe(before);
    expect(all("SELECT 1 FROM revisions")).toHaveLength(0);
    expect(p.undecided).toBe(0);
    expect(p.changes.filter((c: Any) => c.table === "persons" && c.kind === "create")).toHaveLength(3);
    expect(p.changes.map((c: Any) => c.table)).toEqual(expect.arrayContaining(["families", "family_children", "events", "sources", "citations", "places"]));
    expect(p.births).toEqual([{ key: "father", name: "Pierre DUPONT", age: "30y", date: "CAL 1820", accepted: true }]);
    // Même saisie, même empreinte ; une autre saisie en donne une autre.
    expect((await preview(birth())).fingerprint).toBe(p.fingerprint);
    expect((await preview(birth({ date: "13 mars 1851" }))).fingerprint).not.toBe(p.fingerprint);
  });

  it("enregistre personnes, filiation, métier, domicile, et cite l'acte partout", async () => {
    const { personId, sourceId } = await saved(birth());
    const child = await record(personId);
    expect(child.parents[0]).toMatchObject({ father: { given: "Pierre", surname: "DUPONT" }, mother: { given: "Anne", surname: "LEFÈVRE" } });
    const [b] = events(personId, "BIRT");
    expect(events(personId, "BIRT")).toHaveLength(1);
    expect(b).toMatchObject({ date_gedcom: "12 MAR 1851", research_state: "done" });
    const father = child.parents[0].father.id as string;
    expect(events(father, "OCCU")).toEqual([expect.objectContaining({ label: "laboureur", date_gedcom: "12 MAR 1851", age: "30y" })]);
    expect(events(father, "RESI")).toEqual([expect.objectContaining({ place_detail: "Le Mas", date_gedcom: "12 MAR 1851", place_id: b!.place_id })]);
    expect(events(father, "BIRT")[0]).toMatchObject({ date_gedcom: "CAL 1820" });
    const cites = all("SELECT c.evidence, c.person_id, e.type FROM citations c LEFT JOIN events e ON e.id = c.event_id WHERE c.source_id = ? AND c.deleted_at IS NULL", sourceId);
    expect(cites).toHaveLength(5);
    expect(cites).toEqual(expect.arrayContaining([
      { evidence: "direct", person_id: null, type: "OCCU" },
      { evidence: "direct", person_id: null, type: "RESI" },
      { evidence: "indirect", person_id: null, type: "BIRT" },
      { evidence: "direct", person_id: null, type: "BIRT" },
      { evidence: "direct", person_id: child.parents[0].mother.id, type: null },
    ]));
    expect(all("SELECT title, kind, call_number, document_date_gedcom FROM sources WHERE id = ?", sourceId)[0]).toEqual({ title: "Acte de naissance - DUPONT Louis", kind: "civil", call_number: "5 E 12", document_date_gedcom: "12 MAR 1851" });
  });

  it("laisse la naissance vide quand l'estimation est refusée", async () => {
    const { personId } = await saved(birth({ births: { father: false } }));
    const father = (await record(personId)).parents[0].father.id as string;
    expect(events(father, "BIRT")[0]!.date_gedcom).toBeNull();
    expect(events(father, "OCCU")[0]!.age).toBe("30y");
  });

  it("écrit les témoins sans fiche dans la note, sans créer personne", async () => {
    const witness = { key: "w1", role: "witness", given: "Jacques", surname: "Martin", age: "45 ans", occupation: "tisserand", residence: { placeName: "Saint-Fictif" }, note: "voisin" };
    const { personId } = await saved(birth({}, [witness, { key: "w2", role: "declarant", sameAs: "father" }]));
    expect(count("persons")).toBe(3);
    expect(events(personId, "BIRT")[0]!.notes).toBe("Témoin : Jacques MARTIN, 45 ans, tisserand, demeurant à Saint-Fictif (voisin)");
    expect(all("SELECT name FROM places WHERE name = 'Saint-Fictif'")).toHaveLength(0);
    const father = (await record(personId)).parents[0].father.id;
    expect(all("SELECT person_id, role FROM event_participants WHERE deleted_at IS NULL")).toEqual([{ person_id: father, role: "declarant" }]);
  });

  it("relie un témoin qui a déjà sa fiche", async () => {
    const jacques = await person("Jacques", "Martin", "M");
    const { personId } = await saved(birth({}, [{ key: "w1", role: "witness", personId: jacques, given: "Jacques", surname: "Martin", occupation: "tisserand" }]));
    expect(all("SELECT person_id, role FROM event_participants WHERE deleted_at IS NULL")).toEqual([{ person_id: jacques, role: "witness" }]);
    expect(events(jacques, "OCCU")).toHaveLength(1);
    expect(events(personId, "BIRT")[0]!.notes).toBeNull();
  });
});

describe("ce que l'arbre sait déjà", () => {
  it("propose les personnes ressemblantes, avec les raisons", async () => {
    const pierre = await person("Pierre", "Dupond", "M");
    await event({ personId: pierre, type: "BIRT", date: "1821" });
    const anne = (await relative(pierre, { relation: "partner", newPerson: { given: "Anne", surname: "Lefebvre", sex: "F" } })).personId;
    const young = await person("Pierre", "Dupont", "M");
    await event({ personId: young, type: "BIRT", date: "1849" });
    await person("Paul", "Dupont", "M");
    const { suggestions } = (await owner.request("POST", "/api/act-entry/suggest", { type: "BIRT", date: "12 mars 1851", people: birth().people })).json;
    expect(suggestions.father.map((c: Any) => c.id)).toEqual([pierre]);
    expect(suggestions.father[0]).toMatchObject({ birthYear: 1821, spouses: ["Anne LEFEBVRE"] });
    expect(suggestions.father[0].reasons).toEqual([{ code: "sound" }, { code: "birth", year: 1821 }, { code: "spouse", name: "Anne LEFEBVRE" }]);
    expect(suggestions.mother[0].id).toBe(anne);
    expect(suggestions.child).toEqual([]);
    // Une date calculée compte pour l'année écrite, pas pour le début de sa marge.
    await event({ personId: anne, type: "BIRT", date: "calculé 1824" });
    const again = (await owner.request("POST", "/api/act-entry/suggest", { type: "BIRT", date: "12 mars 1851", people: birth().people })).json.suggestions;
    expect(again.mother.find((c: Any) => c.id === anne).birthYear).toBe(1824);
    // La page de vérification le rappelle si l'on crée quand même une fiche.
    const p = await preview(birth());
    expect(p.lookalikes.map((l: Any) => l.key)).toEqual(["father", "mother"]);
  });

  it("complète la fiche choisie, au lieu d'en créer une seconde", async () => {
    const louis = await person("Louis", "Dupont", "M");
    const pierre = (await relative(louis, { relation: "father", newPerson: { given: "Pierre", surname: "Dupont" } })).personId;
    await event({ personId: louis, type: "BIRT", date: "vers 1850" });
    const entry = birth();
    entry.people[0].personId = louis;
    entry.people[1].personId = pierre;
    const p = await preview(entry);
    // La date de l'acte précise celle de l'arbre : proposée, sans bloquer.
    expect(p.choices).toEqual([expect.objectContaining({ id: "event.date", tree: "ABT 1850", act: "12 MAR 1851", suggested: "act", chosen: "act" })]);
    expect(p.changes.filter((c: Any) => c.table === "persons")).toHaveLength(1);
    await saved(entry);
    expect(count("persons")).toBe(3);
    expect(count("families")).toBe(1);
    expect(events(louis, "BIRT")).toEqual([expect.objectContaining({ date_gedcom: "12 MAR 1851" })]);
  });

  it("demande si le père tapé est celui que l'enfant a déjà", async () => {
    const louis = await person("Louis", "Dupont", "M");
    await relative(louis, { relation: "father", newPerson: { given: "Pierre", surname: "Dupont" } });
    const entry = birth();
    entry.people[0].personId = louis;
    const p = await preview(entry);
    expect(p.choices).toEqual([expect.objectContaining({ id: "father.same", topic: "same_person", chosen: null })]);
    expect((await save(entry)).json.error).toBe("act_choices");
    expect(count("persons")).toBe(2);
    await saved({ ...entry, choices: { "father.same": "tree" } });
    expect(count("persons")).toBe(3);
  });

  it("laisse décider quand l'acte donne un autre père", async () => {
    const louis = await person("Louis", "Dupont", "M");
    const paul = (await relative(louis, { relation: "father", newPerson: { given: "Paul", surname: "Durand" } })).personId;
    const entry = birth();
    entry.people[0].personId = louis;
    expect((await preview(entry)).choices).toEqual([expect.objectContaining({ id: "father.parent", topic: "parent", tree: "Paul DURAND", act: "Pierre DUPONT", chosen: null })]);
    // Garder l'arbre : le père de l'acte est noté, sans fiche.
    const kept = await saved({ ...entry, choices: { "father.parent": "tree" } });
    expect((await record(louis)).parents[0].father.id).toBe(paul);
    expect(events(louis, "BIRT")[0]!.notes).toContain("Père : Pierre DUPONT, 30 ans, laboureur");
    await owner.request("POST", `/api/revisions/${kept.revisionId}/undo`, {});
    // Prendre l'acte : l'enfant change de parents, Paul garde sa fiche.
    await saved({ ...entry, choices: { "father.parent": "act" } });
    const parents = (await record(louis)).parents;
    expect(parents).toHaveLength(1);
    expect(parents[0]).toMatchObject({ father: { given: "Pierre" }, mother: { given: "Anne" } });
    expect((await record(paul)).id).toBe(paul);
  });

  it("n'écrase ni date ni lieu contraires sans décision", async () => {
    const louis = await person("Louis", "Dupont", "M");
    await event({ personId: louis, type: "BIRT", date: "3 mai 1852", placeName: "Autre-Village", placeDepartment: "30" });
    const entry = birth();
    entry.people[0].personId = louis;
    const p = await preview(entry);
    expect(p.choices.map((c: Any) => [c.id, c.chosen])).toEqual([["event.date", null], ["event.place", null]]);
    expect(p.undecided).toBe(2);
    await saved({ ...entry, choices: { "event.date": "tree", "event.place": "act" } });
    const [e] = events(louis, "BIRT");
    expect(e!.date_gedcom).toBe("3 MAY 1852");
    expect(all("SELECT name FROM places WHERE id = ?", e!.place_id)[0]!.name).toBe("Villeneuve-Exemple");
  });

  it("garde l'orthographe de l'arbre, sauf avis contraire", async () => {
    const louis = await person("Louis Marie", "Dupond", "M");
    const entry = birth();
    entry.people[0].personId = louis;
    expect((await preview(entry)).choices).toEqual([expect.objectContaining({ id: "child.name", tree: "Louis Marie DUPOND", act: "Louis DUPONT", chosen: "tree" })]);
    await saved({ ...entry, choices: { "child.name": "act" } });
    expect((await record(louis)).names[0]).toMatchObject({ given: "Louis", surname: "DUPONT" });
  });

  it("prévient quand l'âge contredit la naissance connue, sans la toucher", async () => {
    const pierre = await person("Pierre", "Dupont", "M");
    await event({ personId: pierre, type: "BIRT", date: "1810" });
    const entry = birth();
    entry.people[1].personId = pierre;
    const p = await preview(entry);
    expect(p.births).toEqual([]);
    expect(p.warnings).toEqual([{ code: "age", name: "Pierre DUPONT", age: "30y", birth: "1810" }]);
    await saved(entry);
    expect(events(pierre, "BIRT")[0]!.date_gedcom).toBe("1810");
  });

  it("refuse une fiche du mauvais sexe, deux fois la même personne, ou une boucle", async () => {
    const marie = await person("Marie", "Dupont", "F");
    const entry = birth();
    entry.people[1].personId = marie;
    const code = async (e: Any) => (await owner.request("POST", "/api/act-entry/preview", e)).json.error;
    expect(await code(entry)).toBe("act_sex");
    entry.people[2].personId = marie;
    expect(await code(entry)).toBe("act_same_person");
    const child = (await relative(marie, { relation: "child", newPerson: { given: "Jean", surname: "Dupont", sex: "M" } })).personId;
    const loop = birth();
    loop.people[0] = P("child", "Marie", "Dupont", { sex: "F", personId: marie });
    loop.people[1].personId = child;
    expect(await code(loop)).toBe("would_loop");
    expect(await code(birth({ people: [P("father", "Pierre", "Dupont")] }))).toBe("act_subject_required");
    expect(await code(birth({}, [{ key: "w", role: "witness", occupation: "tisserand" }]))).toBe("act_name_missing");
    expect(await code(birth({ date: "le jour d'après" }))).toBe("date_unreadable");
  });
});

describe("mariage, décès, baptême, sépulture", () => {
  const wedding = (more: Any = {}): Any => ({
    type: "MARR",
    date: "4 mai 1875",
    place: { placeName: "Villeneuve-Exemple", placeDepartment: "30" },
    source: { new: {} },
    people: [
      P("husband", "Louis", "Dupont", { sex: "M", age: "24 ans", occupation: "charron", birthDate: "12 mars 1851", birthPlace: { placeName: "Villeneuve-Exemple", placeDepartment: "30" } }),
      P("wife", "Marie", "Martin", { sex: "F", age: "20 ans" }),
      P("husbandFather", "Pierre", "Dupont"),
      P("husbandMother", "Anne", "Lefèvre"),
      P("wifeFather", "Jacques", "Martin"),
    ],
    ...more,
  });

  it("marie deux personnes avec leurs parents et leurs âges", async () => {
    const { personId, sourceId } = await saved(wedding());
    const husband = await record(personId);
    const union = husband.unions[0];
    expect(union).toMatchObject({ kind: "married", partner: { given: "Marie", surname: "MARTIN" } });
    expect(all("SELECT husband_age, wife_age, date_gedcom FROM events WHERE type = 'MARR'")).toEqual([{ husband_age: "24y", wife_age: "20y", date_gedcom: "4 MAY 1875" }]);
    expect(events(personId, "BIRT")).toEqual([expect.objectContaining({ date_gedcom: "12 MAR 1851" })]);
    expect(events(union.partner.id, "BIRT")).toEqual([expect.objectContaining({ date_gedcom: "CAL 1854" })]);
    expect(husband.parents[0].mother.given).toBe("Anne");
    expect(all("SELECT title FROM sources WHERE id = ?", sourceId)[0]!.title).toBe("Acte de mariage - DUPONT Louis et MARTIN Marie");
  });

  it("ajoute un second mariage à côté du premier (civil et religieux)", async () => {
    const { personId } = await saved(wedding());
    const wife = (await record(personId)).unions[0].partner.id;
    const second = wedding({ date: "6 mai 1875", people: [P("husband", "Louis", "Dupont", { personId, sex: "M" }), P("wife", "Marie", "Martin", { personId: wife, sex: "F" })] });
    expect((await preview(second)).choices[0]).toMatchObject({ id: "event.date", options: ["tree", "act", "separate"], chosen: null });
    await saved({ ...second, choices: { "event.date": "separate" } });
    expect(all("SELECT date_gedcom FROM events WHERE type = 'MARR' AND deleted_at IS NULL ORDER BY date_sort").map((e) => e.date_gedcom)).toEqual(["4 MAY 1875", "6 MAY 1875"]);
    expect(count("families")).toBe(3);
  });

  it("enregistre un décès avec le conjoint et les parents", async () => {
    const { personId } = await saved({
      type: "DEAT",
      date: "3 mai 1890",
      time: "23:00",
      source: { new: {} },
      people: [P("deceased", "Pierre", "Dupont", { sex: "M", age: "70 ans" }), P("spouse", "Anne", "Lefèvre", { sex: "F", age: "65 ans" }), P("father", "Jean", "Dupont")],
    });
    const r = await record(personId);
    expect(events(personId, "DEAT")).toEqual([expect.objectContaining({ date_gedcom: "3 MAY 1890", age: "70y", time: "23:00", notes: "Conjoint : Anne LEFÈVRE, 65 ans" })]);
    expect(events(personId, "BIRT")[0]!.date_gedcom).toBe("CAL 1819");
    expect(r.unions[0]).toMatchObject({ kind: "married", partner: { given: "Anne" } });
    expect(r.parents[0]).toMatchObject({ father: { given: "Jean" }, mother: null });
  });

  it("date la naissance par le baptême, et le décès par la sépulture", async () => {
    const baptism = await saved({
      type: "BAPM",
      date: "13 mars 1751",
      source: { new: {} },
      people: [P("child", "Jean", "Dupont", { sex: "M", birthDate: "12 mars 1751" }), P("father", "Paul", "Dupont"), { key: "g1", role: "godfather", given: "Jean", surname: "Martin" }],
    });
    expect(events(baptism.personId, "BAPM")[0]).toMatchObject({ date_gedcom: "13 MAR 1751", notes: "Parrain : Jean MARTIN" });
    expect(events(baptism.personId, "BIRT")).toEqual([expect.objectContaining({ date_gedcom: "12 MAR 1751" })]);
    expect(all("SELECT title, kind FROM sources WHERE id = ?", baptism.sourceId)[0]).toEqual({ title: "Acte de baptême - DUPONT Jean", kind: "parish" });
    await saved({ type: "BURI", date: "2 janvier 1790", source: { new: {} }, people: [P("deceased", "Jean", "Dupont", { personId: baptism.personId, sex: "M", deathDate: "1er janvier 1790" })] });
    expect(events(baptism.personId, "BURI")).toHaveLength(1);
    expect(events(baptism.personId, "DEAT")).toEqual([expect.objectContaining({ date_gedcom: "1 JAN 1790" })]);
  });
});

describe("source et image", () => {
  it("range le nouveau fichier avec l'acte, et reconnaît un fichier déjà là", async () => {
    expect((await owner.request("POST", "/api/act-entry/file", { data: PNG })).json).toEqual({ mimeType: "image/png", known: [] });
    const { sourceId } = await saved(birth(), { file: { data: PNG, fileName: "scan.png" } });
    const [m] = all("SELECT path, view FROM media WHERE source_id = ? AND deleted_at IS NULL", sourceId);
    expect(m!.view).toBe("71");
    expect(existsSync(path.join(t.config.mediaDir, m!.path))).toBe(true);
    expect((await owner.request("POST", "/api/act-entry/file", { data: PNG })).json.known).toEqual([{ id: sourceId, title: "Acte de naissance - DUPONT Louis" }]);
    expect((await owner.request("POST", "/api/act-entry/file", { data: "YWJj" })).json.error).toBe("not_document");
  });

  it("n'enregistre rien si le fichier est illisible", async () => {
    const before = photo();
    expect((await save(birth(), { file: { data: "YWJj", fileName: "x.png" } })).json.error).toBe("not_document");
    expect(photo()).toBe(before);
  });

  it("reprend la source de l'acte, et ce que l'arbre en sait", async () => {
    const { personId, sourceId } = await saved(birth(), { file: { data: PNG, fileName: "scan.png" } });
    const start = (await owner.request("GET", `/api/act-entry/start?sourceId=${sourceId}`)).json;
    expect(start).toMatchObject({ source: { id: sourceId, callNumber: "5 E 12" }, known: { type: "BIRT", event: { date: "12 MAR 1851" } } });
    expect(start.images).toHaveLength(1);
    expect(start.known.people.map((p: Any) => p.key)).toEqual(["child", "father", "mother"]);
    // La même saisie, avec les fiches et la source : rien à changer.
    const again = birth({ source: { id: sourceId } });
    for (const p of again.people) p.personId = start.known.people.find((k: Any) => k.key === p.key).personId;
    const p = await preview(again);
    expect(p.changes).toEqual([]);
    expect(p.choices).toEqual([]);
    expect(personId).toBe(again.people[0].personId);
  });

  it("donne sa propre source à un autre acte de la même page", async () => {
    const first = await saved(birth(), { file: { data: PNG, fileName: "page.png" } });
    const [m] = all("SELECT id FROM media WHERE source_id = ?", first.sourceId);
    const second = await saved(birth({ mediaId: m!.id, people: [P("child", "Rose", "Fictive", { sex: "F" })] }));
    expect(second.sourceId).not.toBe(first.sourceId);
    expect(all("SELECT sha256 FROM media WHERE deleted_at IS NULL").map((x) => x.sha256)).toHaveLength(2);
    expect(all("SELECT title FROM sources WHERE id = ?", second.sourceId)[0]!.title).toBe("Acte de naissance - FICTIVE Rose");
  });

  it("prévient quand l'événement a déjà une source", async () => {
    const { personId } = await saved(birth());
    const entry = birth({ people: [P("child", "Louis", "Dupont", { personId, sex: "M" })] });
    expect((await preview(entry)).warnings).toEqual([expect.objectContaining({ code: "already_sourced", names: ["Acte de naissance - DUPONT Louis"] })]);
  });

  it("ferme la recherche de cet acte", async () => {
    const louis = await person("Louis", "Dupont", "M");
    await owner.request("POST", "/api/research", { personId: louis, eventType: "BIRT" });
    const entry = birth();
    entry.people[0].personId = louis;
    expect((await preview(entry)).changes.map((c: Any) => c.table)).toContain("research_tasks");
    await saved(entry);
    expect(all("SELECT status FROM research_tasks")[0]!.status).toBe("found");
  });
});

describe("enregistrement et annulation", () => {
  it("montre à nouveau la liste si l'arbre a changé entre-temps", async () => {
    const louis = await person("Louis", "Dupont", "M");
    const entry = birth();
    entry.people[0].personId = louis;
    const p = await preview(entry);
    await event({ personId: louis, type: "BIRT", date: "1852" });
    const r = await owner.request("POST", "/api/act-entry", { ...entry, fingerprint: p.fingerprint });
    expect(r.status).toBe(409);
    expect(r.json).toMatchObject({ error: "act_changed", preview: { undecided: 1 } });
    expect(count("persons")).toBe(1);
  });

  it("annule toute la saisie d'un coup, et remet l'arbre comme avant", async () => {
    const louis = await person("Louis", "Dupont", "M");
    await relative(louis, { relation: "father", newPerson: { given: "Pierre", surname: "Dupont" } });
    await event({ personId: louis, type: "BIRT", date: "vers 1850" });
    const before = photo();
    const entry = birth({ choices: { "father.same": "tree" } }, [{ key: "w1", role: "witness", given: "Jacques", surname: "Martin" }]);
    entry.people[0].personId = louis;
    const { revisionId } = await saved(entry, { file: { data: PNG, fileName: "scan.png" } });
    expect(photo()).not.toBe(before);
    const [revision] = (await owner.request("GET", "/api/revisions")).json.revisions;
    expect(revision).toMatchObject({ id: revisionId, kind: "edit", summary: "Saisie d'après l'acte : Acte de naissance - Louis Dupont - 12 mars 1851" });
    // Une seule révision, sans conflit : le renommage de l'image n'en est pas un.
    expect((await owner.request("GET", `/api/revisions/${revisionId}`)).json.undo).toEqual({ possible: true, conflicts: 0 });
    expect((await owner.request("POST", `/api/revisions/${revisionId}/undo`, {})).status).toBe(200);
    expect(photo()).toBe(before);
  });

  it("prévient quand quelque chose a été rattaché depuis à une fiche créée", async () => {
    const { personId, revisionId } = await saved(birth());
    await event({ personId, type: "OCCU", label: "Charron" });
    const detail = (await owner.request("GET", `/api/revisions/${revisionId}`)).json;
    expect(detail.undo).toEqual({ possible: true, conflicts: 1 });
    expect((await owner.request("POST", `/api/revisions/${revisionId}/undo`, {})).json.error).toBe("undo_conflict");
  });

  it("est réservée à qui modifie tout l'arbre", async () => {
    const { personId, sourceId } = await saved(birth());
    const account = async (username: string, more: Any) => {
      const made = await owner.request("POST", "/api/accounts", { username, displayName: username, ...more });
      const b = browser(t.app);
      await b.request("POST", "/api/auth/login", { username, password: made.json.password });
      expect((await b.request("POST", "/api/auth/password", { currentPassword: made.json.password, newPassword: "tortue violon marmite" })).status).toBe(200);
      return b;
    };
    const tries = async (b: ReturnType<typeof browser>) => [
      (await b.request("GET", `/api/act-entry/start?sourceId=${sourceId}`)).status,
      (await b.request("POST", "/api/act-entry/suggest", { type: "BIRT", people: birth().people })).status,
      (await b.request("POST", "/api/act-entry/preview", birth())).status,
      (await b.request("POST", "/api/act-entry", birth())).status,
    ];
    expect(await tries(browser(t.app))).toEqual([401, 401, 401, 401]);
    expect(await tries(await account("lectrice", { role: "reader" }))).toEqual([403, 403, 403, 403]);
    expect(await tries(await account("cousine", { role: "editor", branch: { personId, kind: "family" } }))).toEqual([403, 403, 403, 403]);
    expect(await tries(await account("editeur", { role: "editor" }))).toEqual([200, 200, 200, 409]);
    expect(count("persons")).toBe(3);
  });
});

describe("double envoi et heure impossible", () => {
  it("n'enregistre qu'une fois la même saisie envoyée deux fois, mais recommence après une annulation", async () => {
    const entry = birth();
    const { fingerprint } = await preview(entry);
    const send = () => owner.request("POST", "/api/act-entry", { ...entry, fingerprint });
    const first = await send();
    expect(first.status).toBe(200);
    const people = count("persons");
    const second = await send();
    expect([second.status, second.json]).toEqual([200, first.json]);
    expect(count("persons")).toBe(people);
    expect(count("sources")).toBe(1);
    expect((await owner.request("POST", `/api/revisions/${first.json.revisionId}/undo`, {})).status).toBe(200);
    expect(count("persons")).toBe(0);
    expect((await saved(entry)).revisionId).not.toBe(first.json.revisionId);
    expect(count("persons")).toBe(people);
  });

  it("refuse une heure impossible et range les autres sur 24 heures", async () => {
    expect((await owner.request("POST", "/api/act-entry/preview", birth({ time: "25:99" }))).json).toEqual({ error: "time_unreadable" });
    const { personId } = await saved(birth({ time: "4h30" }));
    expect(events(personId, "BIRT")[0]!.time).toBe("04:30");
  });

  it("laisse modifier un événement dont l'heure importée ne se lit pas", async () => {
    const id = await event({ personId: await person("Jean", "Fictif", "M"), type: "DEAT", date: "1880" });
    db().prepare("UPDATE events SET time = 'vers 4 h' WHERE id = ?").run(id);
    expect((await owner.request("PATCH", `/api/events/${id}`, { time: "vers 4 h", notes: "Note" })).status).toBe(200);
    expect(all("SELECT time, notes FROM events WHERE id = ?", id)[0]).toEqual({ time: "vers 4 h", notes: "Note" });
    expect((await owner.request("PATCH", `/api/events/${id}`, { time: "31:00" })).json).toEqual({ error: "time_unreadable" });
  });
});
