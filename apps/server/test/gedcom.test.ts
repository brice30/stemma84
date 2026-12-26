// Imports the fictional file tests/fixtures/famille-fictive.ged only.
import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const content = readFileSync(new URL("../../../tests/fixtures/famille-fictive.ged", import.meta.url), "utf8");

/** Lit une archive ZIP sans compression par son répertoire central, en vérifiant les empreintes. */
function unzip(zip: Buffer): Record<string, Buffer> {
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const out: Record<string, Buffer> = {};
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50);
    const [crc, size, nameLength, extra] = [zip.readUInt32LE(at + 16), zip.readUInt32LE(at + 24), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30)];
    const local = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString("utf8");
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    out[name] = zip.subarray(start, start + size);
    expect(crc32(out[name]!)).toBe(crc);
    at += 46 + nameLength + extra;
  }
  return out;
}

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

    // Chaque partie peut être laissée de côté.
    const bare = (await b.request("GET", "/api/gedcom/export?sources=without&notes=without&research=without&media=none&living=without")).response.body;
    expect(bare).not.toMatch(/^\d+ (SOUR @|NOTE|REPO|OBJE|_RECH|_FNA)/m);
    expect(bare).not.toMatch(/^0 @\w+@ (SOUR|REPO|NOTE)/m);
    expect(bare).toContain("DUPONT");

    // Avec les images : une archive ZIP, le GEDCOM et le dossier media.
    const image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const act = ((await b.request("GET", "/api/sources")).json as { id: string; kind: string }[]).find((x) => x.kind !== "press")!;
    const stored = (await b.request("POST", `/api/sources/${act.id}/images`, { data: image })).json.path as string;
    const zip = await b.request("GET", "/api/gedcom/export?media=zip");
    expect(zip.response.headers["content-type"]).toBe("application/zip");
    const files = unzip(zip.response.rawPayload);
    expect(Object.keys(files)).toEqual([expect.stringMatching(/^stemma84-.*\.ged$/), `media/${stored}`]);
    expect(files[`media/${stored}`]!.equals(Buffer.from(image, "base64"))).toBe(true);
    expect(Object.values(files)[0]!.toString("utf8")).toContain(`FILE media/${stored}`);

    // Le fichier exporté se réimporte à l'identique.
    await b.request("POST", "/api/gedcom/import", { content: text, replace: true });
    expect((await b.request("GET", "/api/persons")).json).toHaveLength(6);
    const press = ((await b.request("GET", "/api/sources")).json as { id: string; kind: string }[]).find((x) => x.kind === "press")!;
    expect((await b.request("GET", `/api/sources/${press.id}`)).json).toMatchObject({ page: "3", pressColumn: "2", articleGenre: "death", document: "Le Petit Exemple" });

    await b.request("POST", "/api/auth/logout");
    expect((await b.request("GET", "/api/gedcom/export")).status).toBe(401);
  });
});
