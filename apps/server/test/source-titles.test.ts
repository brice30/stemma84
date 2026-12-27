// Titres standard des sources : calcul, recalcul automatique, titre forcé. Données fictives.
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

const source = async (id: string) => (await b.request("GET", `/api/sources/${id}`)).json;

describe("titres des sources", () => {
  it("calcule le titre, le suit quand le nom change, et garde l'ancien titre", async () => {
    const jean = (await b.request("POST", "/api/persons", { given: "Jean", surname: "Dupont", sex: "M" })).json.id;
    const birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" })).json.id;
    const cited = await b.request("POST", "/api/citations", { eventId: birth, newSource: { title: "naiss. Jean (registre)", kind: "civil" } });
    const id = cited.json.sourceId;

    expect(await source(id)).toMatchObject({ title: "Acte de naissance - DUPONT Jean", titleAuto: true, titleOriginal: "naiss. Jean (registre)" });

    await b.request("PATCH", `/api/persons/${jean}`, { given: "Jean Pierre" });
    expect((await source(id)).title).toBe("Acte de naissance - DUPONT Jean Pierre");
    expect((await source(id)).titleOriginal).toBe("naiss. Jean (registre)");

    // Le document est celui du titre : l'événement cité peut changer sans le renommer.
    await b.request("PATCH", `/api/events/${birth}`, { type: "BAPM" });
    expect((await source(id)).title).toBe("Acte de naissance - DUPONT Jean Pierre");
  });

  it("ne touche plus un titre forcé à la main, jusqu'au retour au titre automatique", async () => {
    const anne = (await b.request("POST", "/api/persons", { given: "Anne", surname: "Lefèvre", sex: "F" })).json.id;
    const death = (await b.request("POST", "/api/events", { personId: anne, type: "DEAT" })).json.id;
    const id = (await b.request("POST", "/api/citations", { eventId: death, newSource: { title: "x", kind: "civil" } })).json.sourceId;

    await b.request("PATCH", `/api/sources/${id}`, { title: "Mon titre à moi", titleAuto: false });
    await b.request("PATCH", `/api/persons/${anne}`, { given: "Anne Marie" });
    expect(await source(id)).toMatchObject({ title: "Mon titre à moi", titleAuto: false, standardTitle: "Acte de décès - LEFÈVRE Anne Marie" });

    await b.request("PATCH", `/api/sources/${id}`, { titleAuto: true });
    expect((await source(id)).title).toBe("Acte de décès - LEFÈVRE Anne Marie");
  });

  it("nomme les deux membres d'un couple pour un mariage", async () => {
    const louis = (await b.request("POST", "/api/persons", { given: "Louis", surname: "Dupont", sex: "M" })).json.id;
    const wife = await b.request("POST", `/api/persons/${louis}/relatives`, { relation: "partner", newPerson: { given: "Rose", surname: "Lefèvre", sex: "F" }, kind: "married" });
    const marriage = (await b.request("POST", "/api/events", { familyId: wife.json.familyId, type: "MARR" })).json.id;
    const id = (await b.request("POST", "/api/citations", { eventId: marriage, newSource: { title: "mariage", kind: "civil" } })).json.sourceId;
    expect((await source(id)).title).toBe("Acte de mariage - DUPONT Louis et LEFÈVRE Rose");
  });

  it("garde le titre quand la règle ne peut rien calculer", async () => {
    const id = (await b.request("POST", "/api/sources", { title: "Carnet de famille (fictif)", kind: "other" })).json.id;
    expect(await source(id)).toMatchObject({ title: "Carnet de famille (fictif)", titleOriginal: null, standardTitle: null });
  });

  it("garde un titre stable quand deux mariages différents citent le même acte, et le signale", async () => {
    const couple = async (given: string, surname: string, wifeGiven: string, wifeSurname: string) => {
      const man = (await b.request("POST", "/api/persons", { given, surname, sex: "M" })).json.id;
      const rel = await b.request("POST", `/api/persons/${man}/relatives`, { relation: "partner", newPerson: { given: wifeGiven, surname: wifeSurname, sex: "F" }, kind: "married" });
      return (await b.request("POST", "/api/events", { familyId: rel.json.familyId, type: "MARR" })).json.id as string;
    };
    const vrai = await couple("Jean", "Dupont", "Marie", "Martin");
    const faux = await couple("Paul Louis", "Dupont", "Rose", "Lefèvre");
    const id = (await b.request("POST", "/api/citations", { eventId: vrai, newSource: { title: "Acte de mariage - DUPONT MARTIN", kind: "civil" } })).json.sourceId;
    const titre = "Acte de mariage - DUPONT Jean et MARTIN Marie";
    expect((await source(id)).title).toBe(titre);

    // Une citation erronée ajoutée ensuite ne change pas le titre.
    const erreur = (await b.request("POST", "/api/citations", { eventId: faux, sourceId: id })).json.id;
    expect(await source(id)).toMatchObject({ title: titre, standardTitle: titre });

    const checks = (await b.request("GET", "/api/checks")).json.findings as { code: string; sourceId?: string; values: Record<string, unknown> }[];
    expect(checks.find((f) => f.code === "unrelated_citations")).toMatchObject({ sourceId: id, values: { count: 2, type: "MARR" } });

    // Retirer la mauvaise citation : plus de signalement, le titre reste juste.
    expect((await b.request("DELETE", `/api/citations/${erreur}`)).status).toBe(200);
    expect((await source(id)).title).toBe(titre);
    expect(((await b.request("GET", "/api/checks")).json.findings as { code: string }[]).some((f) => f.code === "unrelated_citations")).toBe(false);
  });
});

describe("source citée par des événements sans rapport : preuves directes seulement", () => {
  const person = async (given: string, surname: string, sex = "M") => (await b.request("POST", "/api/persons", { given, surname, sex })).json.id as string;
  const event = async (personId: string, type: string, date?: string) => (await b.request("POST", "/api/events", { personId, type, date })).json.id as string;
  const cite = async (eventId: string, evidence: string, on: { sourceId: string } | { title: string }) => {
    const target = "title" in on ? { newSource: { title: on.title, kind: "civil" } } : on;
    const res = await b.request("POST", "/api/citations", { eventId, evidence, ...target });
    expect(res.status).toBeLessThan(300);
    return { id: res.json.id as string, sourceId: res.json.sourceId as string };
  };
  const alerts = async () =>
    ((await b.request("GET", "/api/checks")).json.findings as { code: string; sourceId?: string; values: Record<string, unknown> }[]).filter((f) => f.code === "unrelated_citations");

  it("un acte de mariage donne la naissance des deux époux : pas d'alerte", async () => {
    const jean = await person("Jean", "Dupont");
    const rel = (await b.request("POST", `/api/persons/${jean}/relatives`, { relation: "partner", newPerson: { given: "Marie", surname: "Exemple", sex: "F" }, kind: "married" })).json;
    const marriage = (await b.request("POST", "/api/events", { familyId: rel.familyId, type: "MARR", date: "30 juillet 1904" })).json.id as string;
    // Titre hors format, comme un titre forcé à la main ; une naissance est citée en premier.
    const { sourceId } = await cite(await event(rel.personId, "BIRT", "12 février 1884"), "indirect", { title: "Mariage de Dupont et Exemple, 1904" });
    await cite(await event(jean, "BIRT", "7 juin 1877"), "indirect", { sourceId });
    await cite(marriage, "direct", { sourceId });
    expect(await alerts()).toEqual([]);
  });

  it("un acte de naissance donne celle des parents : pas d'alerte", async () => {
    const { sourceId } = await cite(await event(await person("Rose", "Fictif", "F"), "BIRT", "23 juin 1888"), "direct", { title: "Acte de naissance" });
    await cite(await event(await person("Paul", "Fictif"), "BIRT", "1861"), "indirect", { sourceId });
    await cite(await event(await person("Anne", "Martin", "F"), "BIRT", "1863"), "indirect", { sourceId });
    expect(await alerts()).toEqual([]);
  });

  it("deux décès en preuve directe : l'alerte reste, et part si l'un devient indirect", async () => {
    const { sourceId } = await cite(await event(await person("Félicien", "Exemple"), "DEAT", "22 octobre 1899"), "direct", { title: "Acte de décès - EXEMPLE Félicien" });
    const second = await cite(await event(await person("Louis", "Exemple"), "DEAT", "22 octobre 1899"), "direct", { sourceId });
    expect(await alerts()).toMatchObject([{ sourceId, values: { count: 2, type: "DEAT" } }]);
    expect((await b.request("PATCH", `/api/citations/${second.id}`, { evidence: "indirect" })).status).toBe(200);
    expect(await alerts()).toEqual([]);
  });

  it("des jumeaux déclarés ensemble ne sont pas signalés, un autre enfant dans l'acte l'est", async () => {
    const father = await person("Pierre", "Exemple");
    const wife = await b.request("POST", `/api/persons/${father}/relatives`, { relation: "partner", newPerson: { given: "Marie", surname: "Martin", sex: "F" }, kind: "married" });
    const child = async (given: string, date: string) => {
      const id = await person(given, "Exemple");
      const res = await b.request("POST", `/api/persons/${father}/relatives`, { relation: "child", personId: id, familyId: wife.json.familyId });
      expect(res.status).toBeLessThan(300);
      return event(id, "BIRT", date);
    };
    const { sourceId } = await cite(await child("Jules", "3 mai 1850"), "direct", { title: "Acte de naissance" });
    await cite(await child("Émile", "3 mai 1850"), "direct", { sourceId });
    expect(await alerts()).toEqual([]);
    await cite(await child("Henri", "8 avril 1853"), "direct", { sourceId });
    expect(await alerts()).toMatchObject([{ sourceId, values: { type: "BIRT" } }]);
  });

  it("un recensement cité par toute une maison n'est pas signalé", async () => {
    const { sourceId } = await cite(await event(await person("Paul", "Fictif"), "CENS", "1886"), "direct", { title: "Recensement" });
    await cite(await event(await person("Anne", "Martin", "F"), "CENS", "1886"), "direct", { sourceId });
    expect(await alerts()).toEqual([]);
  });
});
