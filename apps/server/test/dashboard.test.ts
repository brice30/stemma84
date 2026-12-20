// Tableau de bord : chiffres de l'arbre, ancêtres de la personne de référence. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, regionOfDepartment } from "@stemma84/core";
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
    expect(d.events).toMatchObject({ birth: 3, death: 1, union: 1 });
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
      { generation: 2, theoretical: 2, found: 2, distinct: 2 },
      { generation: 3, theoretical: 4, found: 1, distinct: 1 },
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

  it("trouve la région d'un département", () => {
    expect(regionOfDepartment("30")).toBe("Occitanie");
    expect(regionOfDepartment("7")).toBe("Auvergne-Rhône-Alpes");
    expect(regionOfDepartment("2a")).toBe("Corse");
    expect(regionOfDepartment("974")).toBe("La Réunion");
    expect(regionOfDepartment("99")).toBeNull();
  });
});
