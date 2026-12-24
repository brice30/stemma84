// Imports the fictional file tests/fixtures/famille-fictive.ged only.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const content = readFileSync(new URL("../../../tests/fixtures/famille-fictive.ged", import.meta.url), "utf8");

let t: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => {
  t = await testServer();
});
afterEach(async () => {
  await t.close();
});

describe("GEDCOM import", () => {
  it("analyses, imports with a backup first, and lists the persons", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);

    const analyse = await b.request("POST", "/api/gedcom/analyse", { content });
    expect(analyse.json).toMatchObject({ currentPersons: 0, report: { counts: { persons: 6 } } });
    expect((await b.request("GET", "/api/persons")).json).toEqual([]); // analysing stores nothing

    const done = await b.request("POST", "/api/gedcom/import", { content, fileName: "famille-fictive.ged" });
    expect(done.status).toBe(200);
    expect(t.backups.get(done.json.backupId)).toMatchObject({ kind: "before-operation" });

    const persons = (await b.request("GET", "/api/persons")).json as { surname: string; given: string; birthYear: string; gauge: string[] }[];
    expect(persons).toHaveLength(6);
    const jean = persons.find((p) => p.given === "Jean Pierre")!;
    // Birth and marriage sourced with date and place: full; death "vers 1890": half.
    expect(jean).toMatchObject({ surname: "DUPONT", birthYear: "1825", gauge: ["complete", "complete", "entered"] });
    expect(persons.find((p) => p.given === "Pierre")!.birthYear).toBe("1793"); // republican date
  });

  it("refuses to mix two trees, replaces on request, and rejects other files", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    await b.request("POST", "/api/gedcom/import", { content });
    expect((await b.request("POST", "/api/gedcom/import", { content })).json).toEqual({ error: "tree_not_empty" });
    expect((await b.request("POST", "/api/gedcom/import", { content, replace: true })).status).toBe(200);
    expect((await b.request("GET", "/api/persons")).json).toHaveLength(6);
    expect((await b.request("POST", "/api/gedcom/analyse", { content: "Bonjour" })).json).toEqual({ error: "not_gedcom" });
  });

  it("gives the full record of a person", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    await b.request("POST", "/api/gedcom/import", { content });
    const persons = (await b.request("GET", "/api/persons")).json as { id: string; given: string }[];
    const jean = persons.find((p) => p.given === "Jean Pierre")!;

    const record = (await b.request("GET", `/api/persons/${jean.id}`)).json;
    expect(record).toMatchObject({ sex: "M", occupations: ["Laboureur"], years: "1825 – v. 1890", gauge: ["complete", "complete", "entered"] });
    // La profession sans date est un événement à part, rangé sans date.
    expect(record.events.filter((e: { type: string }) => e.type === "OCCU").map((e: { label: string }) => e.label)).toEqual(["Laboureur"]);
    expect(record.events.filter((e: { type: string }) => e.type !== "OCCU").map((e: { type: string; dateText: string }) => [e.type, e.dateText])).toEqual([
      ["BIRT", "12 mars 1825"],
      ["DEAT", "vers 1890"],
    ]);
    const birth = record.events.find((e: { type: string }) => e.type === "BIRT");
    expect(birth.place.short).toContain("Villeneuve-Exemple");
    expect(birth.citations[0]).toMatchObject({ title: "Acte de naissance - DUPONT Jean Pierre", callNumber: "5 E 1234", evidence: "unknown" });
    expect(record.parents[0]).toMatchObject({ father: { given: "Pierre", years: "1793 – 1861" }, mother: { given: "Anne" }, siblings: [] });
    expect(record.unions[0].partner).toMatchObject({ given: "Marie Rose" });
    expect(record.unions[0].events[0]).toMatchObject({ type: "MARR", dateText: "4 février 1851" });
    expect(record.unions[0].children.map((c: { given: string }) => c.given)).toEqual(["Louis", "Claire"]);
    // La recherche notée dans le fichier reste une note de recherche, pas une tâche.
    expect(record.research).toEqual([]);
    expect(record.notes).toEqual([expect.objectContaining({ kind: "research", text: expect.stringContaining("tables décennales") })]);
    expect(record.pending).toEqual({ research: 0, corrections: 0 });
    expect((persons as unknown as { given: string; pending: unknown }[]).find((p) => p.given === "Jean Pierre")!.pending).toEqual({ research: 0, corrections: 0 });
    expect((persons as unknown as { given: string; pending: unknown }[]).find((p) => p.given === "Louis")!.pending).toEqual({ research: 0, corrections: 0 });

    const pierre = persons.find((p) => p.given === "Pierre")!;
    const pierreRecord = (await b.request("GET", `/api/persons/${pierre.id}`)).json;
    expect(pierreRecord.events[0].dateText).toBe("13 frimaire an II (3 décembre 1793)");

    expect((await b.request("GET", "/api/persons/inconnu")).status).toBe(404);
  });

  it("exports the tree as a GEDCOM file, for the owner only", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    await b.request("POST", "/api/gedcom/import", { content });
    // Un article de presse garde sa page, sa colonne et son genre.
    await b.request("POST", "/api/sources", { title: "Avis de décès", kind: "press", document: "Le Petit Exemple", documentDate: "14/07/1934", articleGenre: "death", page: "3", pressColumn: "2" });
    const done = await b.request("GET", "/api/gedcom/export");
    expect(done.status).toBe(200);
    expect(done.response.headers["content-disposition"]).toMatch(/attachment; filename="stemma84-\d{4}-\d{2}-\d{2}\.ged"/);
    const text = done.response.body;
    expect(text).toContain("1 SOUR STEMMA84");
    expect(text.match(/^0 @I\d+@ INDI/gm)).toHaveLength(6);

    // Le fichier exporté se réimporte à l'identique.
    await b.request("POST", "/api/gedcom/import", { content: text, replace: true });
    expect((await b.request("GET", "/api/persons")).json).toHaveLength(6);
    const press = ((await b.request("GET", "/api/sources")).json as { id: string; kind: string }[]).find((x) => x.kind === "press")!;
    expect((await b.request("GET", `/api/sources/${press.id}`)).json).toMatchObject({ page: "3", pressColumn: "2", articleGenre: "death", document: "Le Petit Exemple" });

    await b.request("POST", "/api/auth/logout");
    expect((await b.request("GET", "/api/gedcom/export")).status).toBe(401);
  });
});
