// Sources, repositories and citations. Fictional data only.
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

describe("sources and citations", () => {
  it("creates a source while citing it, cites it again, and lists who cites it", async () => {
    const repo = (await b.request("POST", "/api/repositories", { name: "Archives départementales (fictives) du Gard", kind: "AD", departmentCode: "30" })).json.id;
    expect((await b.request("GET", "/api/repositories")).json[0]).toMatchObject({ code: "AD30" });

    const jean = (await b.request("POST", "/api/persons", { given: "Jean", surname: "Dupont", sex: "M" })).json.id;
    const birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825", placeName: "Villeneuve-Exemple", researchState: "done" })).json.id;

    const cited = await b.request("POST", "/api/citations", {
      eventId: birth,
      newSource: { title: "Acte de naissance - DUPONT Jean", kind: "civil", repositoryId: repo, callNumber: "5 E 1234", view: "71", url: "https://archives.example.org/vue/71" },
      evidence: "direct",
      note: "acte n° 18",
    });
    expect(cited.status).toBe(200);

    // The birth is now sourced: complete in the gauge.
    let record = (await b.request("GET", `/api/persons/${jean}`)).json;
    expect(record.events[0].citations[0]).toMatchObject({ title: "Acte de naissance - DUPONT Jean", callNumber: "5 E 1234", evidence: "direct", note: "acte n° 18" });
    expect(record.events[0].state).toBe("complete");

    // The same record also proves something about the person.
    await b.request("POST", "/api/citations", { personId: jean, sourceId: cited.json.sourceId, evidence: "indirect" });
    const list = (await b.request("GET", "/api/sources")).json;
    expect(list[0]).toMatchObject({ citations: 2, repositoryCode: "AD30" });
    const source = (await b.request("GET", `/api/sources/${cited.json.sourceId}`)).json;
    expect(source).toMatchObject({ repository: "Archives départementales (fictives) du Gard", view: "71" });
    expect(source.citations.map((c: { eventType: string | null; people: { name: string }[] }) => [c.eventType, c.people[0]!.name])).toEqual([
      ["BIRT", "Jean DUPONT"],
      [null, "Jean DUPONT"],
    ]);

    await b.request("PATCH", `/api/citations/${cited.json.id}`, { evidence: "indirect", quality: 2 });
    record = (await b.request("GET", `/api/persons/${jean}`)).json;
    expect(record.events[0].citations[0]).toMatchObject({ evidence: "indirect", quality: 2 });

    expect((await b.request("PATCH", `/api/sources/${cited.json.sourceId}`, { title: "" })).json).toEqual({ error: "title_required" });
    expect((await b.request("PATCH", `/api/sources/${cited.json.sourceId}`, { url: "javascript:alert(1)" })).json).toEqual({ error: "bad_url" });
    expect((await b.request("PATCH", `/api/sources/${cited.json.sourceId}`, { documentDate: "12 mars 1825", certainty: 2 })).status).toBe(200);

    // Deleting the source removes its citations.
    expect((await b.request("DELETE", `/api/sources/${cited.json.sourceId}`)).status).toBe(200);
    record = (await b.request("GET", `/api/persons/${jean}`)).json;
    expect(record.events[0].citations).toEqual([]);
    expect(record.citations).toEqual([]);
  });

  it("refuses a citation without a target or with two", async () => {
    const jean = (await b.request("POST", "/api/persons", { given: "Jean", surname: "Dupont" })).json.id;
    expect((await b.request("POST", "/api/citations", { newSource: { title: "X" } })).status).toBe(400);
    expect((await b.request("POST", "/api/citations", { personId: jean, familyId: "x", newSource: { title: "X" } })).status).toBe(400);
    expect((await b.request("POST", "/api/citations", { personId: jean, newSource: { title: "" } })).json).toEqual({ error: "title_required" });
  });
});
