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
});
