// Tableau de bord : chiffres de l'arbre, ancêtres de la personne de référence. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, regionOfDepartment } from "@stemma84/core";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { oneLetterApart, rareNames } from "../src/persons/rare-names.ts";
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

const relative = async (id: string, relation: string, newPerson: object) =>
  (await b.request("POST", `/api/persons/${id}/relatives`, { relation, newPerson })).json as { personId: string; familyId: string };

describe("tableau de bord", () => {
  it("compte l'arbre vide sans erreur", async () => {
    const d = (await b.request("GET", "/api/dashboard")).json;
    expect(d.people.total).toBe(0);
    expect(d.periods).toEqual([]);
    expect(d.ancestors).toBeNull();
  });

  it("compte individus, événements, ascendants et actes non sourcés", async () => {
    const jean = (await b.request("POST", "/api/persons", { given: "Jean Pierre", surname: "Dupont", sex: "M" })).json.id as string;
    await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825", placeName: "Villeneuve-Exemple" });
    await b.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "1890" });
    const father = await relative(jean, "father", { given: "Pierre", surname: "Dupont" });
    const mother = await relative(jean, "mother", { given: "Anne", surname: "Lefèvre" });
    await b.request("POST", "/api/events", { personId: father.personId, type: "BIRT", date: "1793" });
    const sourced = (await b.request("POST", "/api/events", { personId: mother.personId, type: "BIRT", date: "1795" })).json.id;
    await b.request("POST", "/api/citations", { eventId: sourced, newSource: { title: "Acte" } });
    await b.request("POST", "/api/events", { familyId: father.familyId, type: "MARR", date: "1820" });
    await relative(father.personId, "father", { given: "Louis", surname: "Dupont" });

    // Sans personne de référence : pas d'ascendants.
    let d = (await b.request("GET", "/api/dashboard")).json;
    expect(d.ancestors).toBeNull();
    expect(d.people).toMatchObject({ total: 4, male: 3, female: 1, recent: 4 });
    // Louis, ajouté sans rien, a quand même sa naissance.
    expect(d.events).toMatchObject({ birth: 4, death: 1, union: 1 });
    expect(d.names.topSurnames[0]).toEqual({ name: "DUPONT", count: 3 });
    expect(d.names.topGiven.map((g: { name: string }) => g.name)).toContain("Jean");
    expect(d.places.top[0].name).toBe("Villeneuve-Exemple");
    expect(d.periods.find((p: { from: number }) => p.from === 1775)).toMatchObject({ births: 2 });
    // Pierre, né en 1793, marié en 1820 : 27 ans.
    expect(d.unionAge).toEqual([{ from: 1800, to: 1849, men: 27, menCount: 1, women: 25, womenCount: 1 }]);
    expect(d.backup).not.toBeNull();

    await b.request("PUT", "/api/preferences", { ...DEFAULT_PREFERENCES, general: { ...DEFAULT_PREFERENCES.general, rootPersonId: jean } });
    d = (await b.request("GET", "/api/dashboard")).json;
    expect(d.ancestors).toMatchObject({ rootId: jean, rootName: "DUPONT Jean Pierre", total: 3 });
    expect(d.ancestors.generations).toEqual([
      { generation: 2, theoretical: 2, found: 2, distinct: 2, implex: 0 },
      { generation: 3, theoretical: 4, found: 1, distinct: 1, implex: 0 },
    ]);
    // Génération 1 : naissance et décès de Jean, non sourcés ; génération 2 : 2 naissances (1 sourcée) et le mariage.
    expect(d.ancestors.unsourced.slice(0, 2)).toEqual([
      { generation: 1, acts: 2, unsourced: 2 },
      { generation: 2, acts: 3, unsourced: 2 },
    ]);
    // L'arbre part maintenant de la personne de référence.
    expect((await b.request("GET", "/api/tree")).json.rootId).toBe(jean);
  });

  it("filtre par période, compte l'écart d'âge entre conjoints et l'origine des ancêtres", async () => {
    const root = (await b.request("POST", "/api/persons", { given: "Louis", surname: "Martin", sex: "M" })).json.id as string;
    const father = await relative(root, "father", { given: "Paul", surname: "Martin", sex: "M" });
    const mother = await relative(root, "mother", { given: "Rose", surname: "Durand", sex: "F" });
    const gard = (await b.request("POST", "/api/places", { name: "Bourg-Exemple", departmentCode: "30" })).json.id as string;
    const breton = (await b.request("POST", "/api/places", { name: "Port-Exemple", departmentCode: "29" })).json.id as string;
    await b.request("POST", "/api/events", { personId: root, type: "BIRT", date: "1850" });
    await b.request("POST", "/api/events", { personId: father.personId, type: "BIRT", date: "1820", placeId: gard });
    await b.request("POST", "/api/events", { personId: mother.personId, type: "BIRT", date: "1826", placeId: breton });
    await b.request("POST", "/api/events", { familyId: father.familyId, type: "MARR", date: "1848" });
    await b.request("PUT", "/api/preferences", { ...DEFAULT_PREFERENCES, general: { ...DEFAULT_PREFERENCES.general, rootPersonId: root } });

    let d = (await b.request("GET", "/api/dashboard")).json;
    // Le mari a 6 ans de plus que son épouse.
    expect(d.spouseGap).toEqual([{ from: 1800, to: 1849, count: 1, average: 6, manOlder: 1, womanOlder: 0, sameYear: 0 }]);
    expect(d.ancestors.origins).toEqual([
      { name: "Bretagne", count: 1 },
      { name: "Occitanie", count: 1 },
    ]);
    expect(d.events.birth).toBe(3);
    expect(d.period).toEqual({ from: null, to: null });

    // Période 1825-1900 : le père (1820) sort de l'origine, le mariage (1848) reste.
    d = (await b.request("GET", "/api/dashboard?from=1825&to=1900")).json;
    expect(d.period).toEqual({ from: 1825, to: 1900 });
    expect(d.events.birth).toBe(2);
    expect(d.ancestors.origins).toEqual([{ name: "Bretagne", count: 1 }]);
    expect(d.spouseGap).toHaveLength(1);
    // Années inversées : remises dans l'ordre ; avant le mariage : plus d'écart compté.
    d = (await b.request("GET", "/api/dashboard?from=1847&to=1800")).json;
    expect(d.period).toEqual({ from: 1800, to: 1847 });
    expect(d.spouseGap).toEqual([]);
    // Valeur illisible : ignorée.
    expect((await b.request("GET", "/api/dashboard?from=abc")).json.period.from).toBeNull();
  });

  it("compte les couples pacsés dans l'écart entre conjoints et l'âge à la première union", async () => {
    const man = (await b.request("POST", "/api/persons", { given: "Hugo", surname: "Exemple", sex: "M" })).json.id as string;
    const partner = await relative(man, "partner", { given: "Léa", surname: "Modèle", sex: "F" });
    await b.request("POST", "/api/events", { personId: man, type: "BIRT", date: "1975" });
    await b.request("POST", "/api/events", { personId: partner.personId, type: "BIRT", date: "1978" });
    // PACS comme l'écrit Heredis (EVEN, TYPE PACS), puis mariage plus tard : l'union compte dès le PACS.
    await b.request("POST", "/api/events", { familyId: partner.familyId, type: "EVEN", label: "PACS", date: "2003" });
    await b.request("POST", "/api/events", { familyId: partner.familyId, type: "MARR", date: "2012" });
    // Un autre couple, seulement pacsé (libellé écrit en entier).
    const other = (await b.request("POST", "/api/persons", { given: "Marc", surname: "Fictif", sex: "M" })).json.id as string;
    const wife = await relative(other, "partner", { given: "Inès", surname: "Inventé", sex: "F" });
    await b.request("POST", "/api/events", { personId: other, type: "BIRT", date: "1980" });
    await b.request("POST", "/api/events", { personId: wife.personId, type: "BIRT", date: "1982" });
    await b.request("POST", "/api/events", { familyId: wife.familyId, type: "EVEN", label: "Pacte civil de solidarité", date: "2010" });
    // Un événement de couple qui n'est pas une union ne compte pas.
    const third = (await b.request("POST", "/api/persons", { given: "Noé", surname: "Essai", sex: "M" })).json.id as string;
    const third2 = await relative(third, "partner", { given: "Zoé", surname: "Essai", sex: "F" });
    await b.request("POST", "/api/events", { personId: third, type: "BIRT", date: "1970" });
    await b.request("POST", "/api/events", { personId: third2.personId, type: "BIRT", date: "1971" });
    await b.request("POST", "/api/events", { familyId: third2.familyId, type: "EVEN", label: "Déménagement", date: "2005" });

    const d = (await b.request("GET", "/api/dashboard")).json;
    // Tuile des unions : 2 couples, l'un marié (et pacsé avant), l'autre pacsé (le déménagement ne compte pas).
    expect(d.events.union).toBe(2);
    expect(d.unions).toEqual({ total: 2, married: 1, pacs: 1, free: 0, other: 0 });
    expect(d.spouseGap).toEqual([{ from: 2000, to: 2049, count: 2, average: 2.5, manOlder: 2, womanOlder: 0, sameYear: 0 }]);
    // Hugo pacsé à 28 ans, Marc à 30 ; Léa à 25, Inès à 28.
    expect(d.unionAge).toEqual([{ from: 2000, to: 2049, men: 29, menCount: 2, women: 26.5, womenCount: 2 }]);
  });

  it("compte tout couple uni par un événement daté et sourcé, quel que soit son libellé, sauf un divorce", async () => {
    const pair = async (name: string, event: Record<string, unknown>, sourced: boolean) => {
      const one = (await b.request("POST", "/api/persons", { given: name, surname: "Exemple", sex: "M" })).json.id as string;
      const two = await relative(one, "partner", { given: "Ada", surname: "Modèle", sex: "F" });
      const id = (await b.request("POST", "/api/events", { familyId: two.familyId, ...event })).json.id as string;
      if (sourced) await b.request("POST", "/api/citations", { eventId: id, newSource: { title: `Pièce ${name}`, kind: "other" } });
    };
    const before = (await b.request("GET", "/api/dashboard")).json.unions.total;
    await pair("Un", { type: "EVEN", label: "Union", date: "2001" }, true);
    await pair("Deux", { type: "EVEN", label: "Union", date: "2002" }, false); // sans source
    await pair("Trois", { type: "EVEN", label: "Union" }, true); // sans date
    await pair("Quatre", { type: "DIV", date: "2003" }, true);
    await pair("Cinq", { type: "EVEN", label: "Union libre" }, false);
    const unions = (await b.request("GET", "/api/dashboard")).json.unions;
    expect(unions.total).toBe(before + 2);
    expect(unions).toMatchObject({ free: 1, other: 1 });
  });

  it("range les prénoms les plus originaux, sans fautes de frappe ni prénoms courants", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "stemma-prenoms-"));
    const file = path.join(dir, "catalogues.db");
    const catalogue = new DatabaseSync(file);
    catalogue.exec(`CREATE TABLE given_names (name TEXT, folded TEXT, usual_sex TEXT, births_male INTEGER, births_female INTEGER);
      INSERT INTO given_names VALUES ('Marie', 'marie', 'F', 100, 900000), ('Antoine', 'antoine', 'M', 300000, 0),
        ('Cunégonde', 'cunegonde', 'F', 0, 30), ('Cunegonde', 'cunegonde', 'F', 0, 5), ('Pancrace', 'pancrace', 'M', 95, 0);`);
    catalogue.close();
    try {
      const add = async (given: string) => (await b.request("POST", "/api/persons", { given, surname: "Exemple", sex: "U" })).json.id as string;
      const first = await add("Marie-Cunégonde");
      await b.request("POST", "/api/events", { personId: first, type: "BIRT", date: "1820" });
      for (let i = 0; i < 4; i++) await add('Marie "Pancrace"');
      await add("Antoinne"); // une lettre de trop : faute probable
      await add("Inconnu");
      await add("Zéphirolin");
      const list = rareNames(t.store.realDb, 10, file);
      expect(list.map((r) => [r.name, r.births, r.persons])).toEqual([["Zéphirolin", 0, 1], ["Cunégonde", 35, 1], ["Pancrace", 95, 4]]);
      expect(list[1]!.bearers).toEqual([{ id: first, name: expect.stringContaining("EXEMPLE"), year: 1820 }]);
      expect(list[2]!.bearers).toHaveLength(3);
      expect(rareNames(t.store.realDb, 10, path.join(dir, "absent.db"))).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(oneLetterApart("jaen", "jean")).toBe(true);
    expect(oneLetterApart("pierrre", "pierre")).toBe(true);
    expect(oneLetterApart("jean", "jean")).toBe(false);
    expect(oneLetterApart("jean", "anne")).toBe(false);
  });

  it("trouve la région d'un département", () => {
    expect(regionOfDepartment("30")).toBe("Occitanie");
    expect(regionOfDepartment("7")).toBe("Auvergne-Rhône-Alpes");
    expect(regionOfDepartment("2a")).toBe("Corse");
    expect(regionOfDepartment("974")).toBe("La Réunion");
    expect(regionOfDepartment("99")).toBeNull();
  });
});
