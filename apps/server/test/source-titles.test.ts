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
