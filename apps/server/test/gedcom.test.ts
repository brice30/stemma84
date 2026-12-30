// Imports the fictional file tests/fixtures/famille-fictive.ged only.
import { readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { crc32 } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("reads the official GEDZIP samples, compressed or not, and shows witnesses on the record", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    const sample = (name: string) => readFileSync(new URL(`../../../tests/fixtures/gedcom7/${name}`, import.meta.url));
    const minimal = (await b.upload("/api/gedcom/upload", sample("minimal70.gdz"))).json.uploadId;
    expect((await b.request("POST", "/api/gedcom/analyse", { uploadId: minimal })).json.report).toMatchObject({ gedcomVersion: "7.0" });
    expect((await b.request("DELETE", `/api/gedcom/upload/${minimal}`)).json).toEqual({ ok: true });
    expect((await b.request("POST", "/api/gedcom/analyse", { uploadId: minimal })).json).toEqual({ error: "upload_expired" });

    const uploadId = (await b.upload("/api/gedcom/upload", sample("maximal70.gdz"))).json.uploadId;
    const done = await b.request("POST", "/api/gedcom/import", { uploadId, fileName: "maximal70.gdz" });
    expect(done.status).toBe(200);
    for (let i = 0; i < 5; i++) if ((await b.request("POST", `/api/gedcom/upload/${uploadId}/media`)).json.finished !== false) break;
    const persons = (await b.request("GET", "/api/persons")).json as { id: string; surname: string }[];
    const records = await Promise.all(persons.map(async (p) => (await b.request("GET", `/api/persons/${p.id}`)).json));
    expect(records.flatMap((r) => r.events).flatMap((e: { participants: unknown[] }) => e.participants).length).toBeGreaterThan(0);

    const broken = (await b.upload("/api/gedcom/upload", Buffer.from("PK\u0003\u0004 pas une archive"))).json.uploadId;
    expect((await b.request("POST", "/api/gedcom/analyse", { uploadId: broken })).json).toEqual({ error: "zip_unreadable" });
    expect((await b.request("POST", "/api/gedcom/analyse", { uploadId: "../../stemma84" })).json).toEqual({ error: "upload_expired" });
  });

  it("refuses to mix two trees, replaces on request, and rejects other files", async () => {
    const b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
    await b.request("POST", "/api/gedcom/import", { content });
    expect((await b.request("POST", "/api/gedcom/import", { content })).json).toEqual({ error: "tree_not_empty" });
    const change = async () => ((await b.request("GET", "/api/revisions")).json.revisions as unknown[]).length;
    await b.request("POST", "/api/persons", { given: "Jean", surname: "Ajouté", sex: "M" });
    expect(await change()).toBe(1);
    expect((await b.request("POST", "/api/gedcom/import", { content, replace: true })).status).toBe(200);
    // L'historique de l'ancien arbre, qui ne pourrait plus rien annuler, part avec lui.
    expect(await change()).toBe(0);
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

    // En 7.0 : une archive .gdz, « gedcom.ged » d'abord, qui se réimporte avec ses images.
    const person = ((await b.request("GET", "/api/persons")).json as { id: string; given: string }[]).find((p) => p.given === "Louis")!;
    const face = Buffer.concat([Buffer.from(image, "base64"), Buffer.from("autre")]);
    await b.request("PUT", `/api/persons/${person.id}/portrait`, { data: face.toString("base64"), fileName: "louis.png" });
    const gdz = await b.request("GET", "/api/gedcom/export?media=zip&version=7");
    expect(gdz.response.headers["content-disposition"]).toMatch(/stemma84-.*\.gdz"/);
    const inside = unzip(gdz.response.rawPayload);
    expect(Object.keys(inside).sort()).toEqual(["gedcom.ged", `media/${stored}`, "media/portraits/DUPONT_Louis.png"].sort());
    expect(Object.keys(inside)[0]).toBe("gedcom.ged");
    expect(inside["gedcom.ged"]!.toString("utf8")).toContain("2 VERS 7.0");

    const { uploadId } = (await b.upload("/api/gedcom/upload", gdz.response.rawPayload)).json;
    const seen = await b.request("POST", "/api/gedcom/analyse", { uploadId });
    expect(seen.json.report).toMatchObject({ gedcomVersion: "7.0", missingMedia: 0, counts: { persons: 6, media: 2 } });
    expect((await b.request("POST", "/api/gedcom/import", { uploadId, fileName: "arbre.gdz", replace: true })).json).toMatchObject({ media: 2 });
    expect((await b.request("POST", `/api/gedcom/upload/${uploadId}/media`)).json).toEqual({ done: 2, total: 2, stored: 2, skipped: [], finished: true });
    // Les fichiers déjà en place sont repris, pas copiés une seconde fois.
    const paths = (t.store.db.prepare("SELECT path FROM media WHERE deleted_at IS NULL ORDER BY path").all() as { path: string }[]).map((r) => r.path);
    expect(paths).toEqual([stored, "portraits/DUPONT_Louis.png"].sort());
    expect(t.store.db.prepare("SELECT COUNT(*) AS n FROM persons WHERE portrait_media_id IS NOT NULL").get()).toEqual({ n: 1 });
    expect((await b.request("POST", `/api/gedcom/upload/${uploadId}/media`)).json).toMatchObject({ finished: true, stored: 2 });

    // Encore une fois, avec un portrait qui portait « _2 » : son fichier est retrouvé, sans « _3 ».
    // La page fermée juste après l'import : le serveur range les images seul.
    const alone = (await b.upload("/api/gedcom/upload", gdz.response.rawPayload)).json.uploadId;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      expect((await b.request("POST", "/api/gedcom/import", { uploadId: alone, fileName: "arbre.gdz", replace: true })).json).toMatchObject({ media: 2 });
      expect(t.store.db.prepare("SELECT COUNT(*) AS n FROM media").get()).toEqual({ n: 0 });
      vi.advanceTimersByTime(15_000);
    } finally {
      vi.useRealTimers();
    }
    await vi.waitFor(() => expect(t.store.db.prepare("SELECT COUNT(*) AS n FROM media WHERE deleted_at IS NULL").get()).toEqual({ n: 2 }));
    await vi.waitFor(async () => expect((await b.request("POST", `/api/gedcom/upload/${alone}/media`)).json).toMatchObject({ finished: true, stored: 2 }));

    renameSync(path.join(t.config.mediaDir, "portraits/DUPONT_Louis.png"), path.join(t.config.mediaDir, "portraits/DUPONT_Louis_2.png"));
    writeFileSync(path.join(t.config.mediaDir, "portraits/DUPONT_Louis.png"), "un autre fichier");
    const again = (await b.upload("/api/gedcom/upload", gdz.response.rawPayload)).json.uploadId;
    await b.request("POST", "/api/gedcom/import", { uploadId: again, fileName: "arbre.gdz", replace: true });
    await b.request("POST", `/api/gedcom/upload/${again}/media`);
    expect(readdirSync(path.join(t.config.mediaDir, "portraits")).sort()).toEqual(["DUPONT_Louis.png", "DUPONT_Louis_2.png"]);

    // Une image dont le fichier a disparu n'est pas citée par l'archive.
    rmSync(path.join(t.config.mediaDir, stored));
    const partial = unzip((await b.request("GET", "/api/gedcom/export?media=zip&version=7")).response.rawPayload);
    expect(partial["images-manquantes.txt"]!.toString("utf8")).toContain(stored);
    expect(partial["gedcom.ged"]!.toString("utf8").match(/^1 FILE .*$/gm)).toEqual(["1 FILE media/portraits/DUPONT_Louis_2.png"]);

    // Le fichier exporté se réimporte à l'identique.
    await b.request("POST", "/api/gedcom/import", { content: text, replace: true });
    expect((await b.request("GET", "/api/persons")).json).toHaveLength(6);
    const press = ((await b.request("GET", "/api/sources")).json as { id: string; kind: string }[]).find((x) => x.kind === "press")!;
    expect((await b.request("GET", `/api/sources/${press.id}`)).json).toMatchObject({ page: "3", pressColumn: "2", articleGenre: "death", document: "Le Petit Exemple" });

    await b.request("POST", "/api/auth/logout");
    expect((await b.request("GET", "/api/gedcom/export")).status).toBe(401);
  });
});
