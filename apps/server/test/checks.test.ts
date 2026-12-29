// Contrôle des données : doublons, isolés, dates impossibles entre personnes. Famille fictive.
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

const person = async (given: string, surname: string, sex = "M") => (await b.request("POST", "/api/persons", { given, surname, sex })).json.id as string;
const event = async (owner: object, type: string, date: string) => (await b.request("POST", "/api/events", { ...owner, type, date })).json.id as string;
const relative = async (id: string, relation: string, newPerson: object) =>
  (await b.request("POST", `/api/persons/${id}/relatives`, { relation, newPerson })).json as { personId: string; familyId: string };
type Finding = { key: string; code: string; personIds: string[]; values: Record<string, unknown> };
const findings = async () => (await b.request("GET", "/api/checks")).json as { findings: Finding[]; ignoredFindings: Finding[]; ignored: number };
const codes = async () => (await findings()).findings.map((f) => f.code).sort();

describe("contrôle des données", () => {
  it("ne trouve rien dans un arbre vide", async () => {
    expect(await findings()).toMatchObject({ findings: [], ignored: 0 });
  });

  it("trouve les incohérences entre personnes et explique avec des chiffres", async () => {
    const jean = await person("Jean", "Dupont");
    await event({ personId: jean }, "BIRT", "1 mars 1850");
    const mother = await relative(jean, "mother", { given: "Anne", surname: "Lefèvre", sex: "F" });
    // La mère meurt en 1840, dix ans avant la naissance de Jean.
    await event({ personId: mother.personId }, "BIRT", "1820");
    await event({ personId: mother.personId }, "DEAT", "1840");
    // Jean se marie après sa mort.
    await event({ personId: jean }, "DEAT", "1880");
    const wife = await relative(jean, "partner", { given: "Marie", surname: "Martin", sex: "F" });
    await event({ familyId: wife.familyId }, "MARR", "1885");
    // Deux naissances pour Marie.
    await event({ personId: wife.personId }, "BIRT", "1855");
    await event({ personId: wife.personId }, "BIRT", "1856");

    const list = (await findings()).findings;
    const born = list.find((f) => f.code === "born_after_mother_death")!;
    expect(born.personIds).toEqual([jean, mother.personId]);
    expect(born.values.days).toBeGreaterThan(3000);
    expect(list.map((f) => f.code)).toEqual(expect.arrayContaining(["married_after_death", "several_births"]));
  });

  it("convertit une date tapée d'un bloc, et signale celles déjà enregistrées telles quelles", async () => {
    const jean = await person("Jean", "Dupont");
    const id = await event({ personId: jean }, "BIRT", "14051989");
    const stored = () => t.store.db.prepare("SELECT date_gedcom FROM events WHERE id = ?").get(id)?.date_gedcom;
    expect(stored()).toBe("14 MAY 1989");
    t.store.db.prepare("UPDATE events SET date_gedcom = '14051989', date_sort = '14051989-00-00' WHERE id = ?").run(id);
    expect(await codes()).toContain("unreadable_date");
    // Réenregistrer l'événement suffit à la convertir.
    await b.request("PATCH", `/api/events/${id}`, { date: "14051989" });
    expect(stored()).toBe("14 MAY 1989");
    expect(await codes()).not.toContain("unreadable_date");
  });

  it("repère doublons, branches isolées et sexe inconnu, et retient les problèmes ignorés", async () => {
    const main = await person("Jean", "Dupont");
    await relative(main, "father", { given: "Pierre", surname: "Dupont" });
    const a = await person("Louis", "Durand");
    const c = await person("Louis", "DURAND");
    await event({ personId: a }, "BIRT", "1801");
    await event({ personId: c }, "BIRT", "1801");
    await person("Claude", "Martin", "U");

    const list = (await findings()).findings;
    const duplicate = list.find((f) => f.code === "possible_duplicate")!;
    expect(duplicate.personIds.sort()).toEqual([a, c].sort());
    expect(list.filter((f) => f.code === "isolated_person").length).toBe(3);
    expect(await codes()).toContain("sex_unknown");

    await b.request("POST", "/api/checks/ignore", { key: duplicate.key });
    const after = await findings();
    expect(after.ignored).toBe(1);
    expect(after.findings.some((f) => f.code === "possible_duplicate")).toBe(false);
    // Le problème ignoré reste consultable, et peut être remis dans la liste seul.
    expect(after.ignoredFindings.map((f) => f.key)).toEqual([duplicate.key]);
    expect((await b.request("POST", "/api/checks/unignore", { key: duplicate.key })).status).toBe(200);
    const back = await findings();
    expect(back.ignored).toBe(0);
    expect(back.ignoredFindings).toEqual([]);
    expect(back.findings.some((f) => f.key === duplicate.key)).toBe(true);
    expect((await b.request("POST", "/api/checks/unignore", {})).status).toBe(400);
    await b.request("POST", "/api/checks/ignore", { key: duplicate.key });
    await b.request("DELETE", "/api/checks/ignore");
    expect((await findings()).ignored).toBe(0);
  });

  it("signale les actes peut-être en double, pas les différents actes d'une même page", async () => {
    const jean = await person("Jean", "Fictif");
    const marie = await person("Marie", "Exemple", "F");
    const act = async (title: string, more: object = {}, eventId?: string) => {
      const id = (await b.request("POST", "/api/sources", { title, callNumber: "GG 1", view: "12", ...more })).json.id as string;
      if (eventId) await b.request("POST", "/api/citations", { eventId, sourceId: id });
      return id;
    };
    const found = async () =>
      ((await findings()).findings as (Finding & { sources: { id: string }[] })[]).filter((f) => f.code === "duplicate_sources").map((f) => f.sources.map((s) => s.id).sort());
    const birth = await event({ personId: jean }, "BAPM", "3 mars 1750");
    const first = await act("Acte de baptême", {}, birth);
    // Deux baptêmes de la même page, une autre vue, un autre type d'acte : rien à signaler.
    await act("Acte de baptême", {}, await event({ personId: marie }, "BAPM", "4 mars 1750"));
    await act("Acte de baptême", { view: "13" });
    await act("Acte de sépulture");
    expect(await found()).toEqual([]);

    // Un acte vide de la même page, puis un second acte pour le même baptême.
    const empty = await act("Acte de baptême", { callNumber: "gg 1" });
    expect(await found()).toHaveLength(1);
    expect((await found())[0]).toEqual(expect.arrayContaining([first, empty]));
    await b.request("DELETE", `/api/sources/${empty}`);
    const again = await act("Acte de baptême", {}, birth);
    expect(await found()).toEqual([[first, again].sort()]);
  });
});
