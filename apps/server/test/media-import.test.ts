// Dossier d'import : liste des fichiers, rattachement proposé par l'IA, contrôles. Données fictives.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]);
const PDF = Buffer.from("%PDF-1.4\n%fictif\n");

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

/** Copie un fichier dans le dossier d'import, comme l'utilisateur depuis le NAS. */
function drop(relative: string, data: Buffer) {
  const file = path.join(t.config.importDir, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, data);
  return file;
}

/** Une personne fictive, sa naissance et la source qui la cite (cote 5 E 1234, vue 71). */
async function tree() {
  const repo = (await b.request("POST", "/api/repositories", { name: "Archives départementales (fictives) du Gard", kind: "AD", departmentCode: "30" })).json.id;
  const jean = (await b.request("POST", "/api/persons", { given: "Jean", surname: "Dupont", sex: "M" })).json.id;
  const birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" })).json.id;
  const cited = await b.request("POST", "/api/citations", {
    eventId: birth,
    newSource: { title: "Acte de naissance - DUPONT Jean", kind: "civil", repositoryId: repo, callNumber: "5 E 1234", view: "71" },
  });
  const marie = (await b.request("POST", "/api/persons", { given: "Marie", surname: "Martin", sex: "F" })).json.id;
  const death = (await b.request("POST", "/api/events", { personId: marie, type: "DEAT", date: "3 mai 1871" })).json.id;
  return { sourceId: cited.json.sourceId as string, birth, death, marie };
}

describe("dossier d'import", () => {
  it("est créé au démarrage et liste les images d'actes, sans les fichiers cachés ni les vignettes du NAS", async () => {
    expect(existsSync(t.config.importDir)).toBe(true);
    await tree();
    drop("AD30/AD30_5E1234_0071.jpg", JPEG);
    drop("deces_MARTIN_Marie.png", PNG);
    drop("notes.txt", Buffer.from("pas une image"));
    drop(".cache/x.jpg", JPEG);
    drop("AD30/@eaDir/AD30_5E1234_0071.jpg/SYNOPHOTO_THUMB_M.jpg", JPEG);

    const list = await b.request("GET", "/api/media/import");
    expect(list.status).toBe(200);
    expect(list.json.total).toBe(2);
    expect(list.json.files.map((f: { path: string }) => f.path)).toEqual(["AD30/AD30_5E1234_0071.jpg", "deces_MARTIN_Marie.png"]);
    const [byCall, byPerson] = list.json.files;
    expect(byCall.match.status).toBe("source");
    expect(byPerson.match.status).toBe("event");
    expect(byPerson).toMatchObject({ size: PNG.length, proposed: false });

    // Pagination.
    const page = await b.request("GET", "/api/media/import?offset=1&limit=1");
    expect(page.json.files.map((f: { path: string }) => f.path)).toEqual(["deces_MARTIN_Marie.png"]);

    // Le fichier se voit avant d'accepter, mais on ne sort pas du dossier.
    const file = await b.request("GET", `/api/media/import/file?path=${encodeURIComponent("deces_MARTIN_Marie.png")}`);
    expect(file.response.headers["content-type"]).toBe("image/png");
    expect((await b.request("GET", `/api/media/import/file?path=${encodeURIComponent("../stemma84.db")}`)).status).toBe(400);
  });

  it("range un fichier dans une source existante et le retire du dossier", async () => {
    const { sourceId } = await tree();
    const file = drop("AD30/AD30_5E1234_0071.jpg", JPEG);
    const attached = await b.request("POST", "/api/media/import/attach", { file: "AD30/AD30_5E1234_0071.jpg", sourceId });
    expect(attached.status).toBe(200);
    expect(attached.json).toMatchObject({ sourceId, sourceCreated: false });
    expect(attached.json.path).toBe("naissances/30/AD30_5E1234_0071_naissance_DUPONT_Jean.jpg");
    expect(existsSync(path.join(t.config.mediaDir, attached.json.path))).toBe(true);
    expect(existsSync(file)).toBe(false);
    const images = (await b.request("GET", `/api/sources/${sourceId}`)).json.images;
    expect(images).toHaveLength(1);
    expect(images[0].originalName).toBe("AD30_5E1234_0071.jpg");
  });

  it("crée la source d'un événement qui n'en a pas, la cite et y range le fichier", async () => {
    const { death, marie } = await tree();
    drop("deces_MARTIN_Marie.pdf", PDF);
    const attached = await b.request("POST", "/api/media/import/attach", { file: "deces_MARTIN_Marie.pdf", eventId: death, callNumber: "4 E 98", view: "12" });
    expect(attached.status).toBe(200);
    expect(attached.json.sourceCreated).toBe(true);
    const source = (await b.request("GET", `/api/sources/${attached.json.sourceId}`)).json;
    expect(source).toMatchObject({ callNumber: "4 E 98", view: "12" });
    expect(source.title).toContain("MARTIN");
    expect(source.images).toHaveLength(1);
    const person = (await b.request("GET", `/api/persons/${marie}`)).json;
    const event = person.events.find((e: { id: string }) => e.id === death);
    expect(event.citations.map((c: { sourceId: string }) => c.sourceId)).toContain(attached.json.sourceId);
  });

  it("accepte ce que l'assistant écrit un peu librement : vue en nombre, source et événement, chemin avec « import/ », nom dans « path »", async () => {
    const { sourceId, birth, death } = await tree();
    drop("AD30/a.png", PNG);
    const both = await b.request("POST", "/api/media/import/attach", { file: "import\\AD30\\a.png", sourceId, eventId: birth, view: 71 });
    expect(both.status).toBe(200);
    expect(both.json).toMatchObject({ sourceId, sourceCreated: false });
    drop("b.jpg", JPEG);
    const created = await b.request("POST", "/api/media/import/attach", { path: "/b.jpg", eventId: death, view: 12, callNumber: 4098 });
    expect(created.status).toBe(200);
    expect((await b.request("GET", `/api/sources/${created.json.sourceId}`)).json).toMatchObject({ callNumber: "4098", view: "12" });
  });

  it("ne crée pas une seconde source pour un événement qui en a déjà une, sauf si on le demande", async () => {
    const { sourceId, birth } = await tree();
    drop("a.png", PNG);
    const refused = await b.request("POST", "/api/media/import/attach", { file: "a.png", eventId: birth });
    expect(refused.json.error).toBe("event_has_source");
    expect((await b.request("GET", "/api/sources")).json).toHaveLength(1);
    const forced = await b.request("POST", "/api/media/import/attach", { file: "a.png", eventId: birth, newSource: true });
    expect(forced.status).toBe(200);
    expect(forced.json.sourceCreated).toBe(true);
    expect(forced.json.sourceId).not.toBe(sourceId);
  });

  it("refuse proprement un fichier disparu, un doublon, une cible absente ou un chemin hors du dossier", async () => {
    const { sourceId, death } = await tree();
    expect((await b.request("POST", "/api/media/import/attach", { file: "absent.jpg", sourceId })).json.error).toBe("import_file_missing");
    expect((await b.request("POST", "/api/media/import/attach", { file: "../stemma84.db", sourceId })).json.error).toBe("import_path_invalid");

    drop("a.png", PNG);
    expect((await b.request("POST", "/api/media/import/attach", { file: "a.png" })).json.error).toBe("attach_target_required");
    expect((await b.request("POST", "/api/media/import/attach", { file: "a.png", sourceId: "inconnue" })).status).toBe(404);
    expect((await b.request("POST", "/api/media/import/attach", { file: "a.png", sourceId })).status).toBe(200);

    // Le même contenu, déjà rattaché à cette source : refusé, le fichier reste.
    const copy = drop("copie de a.png", PNG);
    const twice = await b.request("POST", "/api/media/import/attach", { file: "copie de a.png", sourceId });
    expect(twice.json.error).toBe("already_attached");
    expect(existsSync(copy)).toBe(true);
    // Une même page de registre pour un autre acte (ici le décès) : acceptée, rangée sous le nom de cet acte.
    const again = await b.request("POST", "/api/media/import/attach", { file: "copie de a.png", eventId: death });
    expect(again.status).toBe(200);
    expect(again.json.sourceCreated).toBe(true);
    expect(existsSync(copy)).toBe(false);
    expect((await b.request("GET", "/api/sources")).json).toHaveLength(2);
    // Le même fichier deux fois dans une liste reste refusé.
    drop("b1.png", PNG);
    drop("b2.png", PNG);
    expect((await b.request("POST", "/api/media/import/attach", { files: ["b1.png", "b2.png"], eventId: death, newSource: true })).json.error).toBe("already_in_tree");
  });

  it("ne crée pas un acte peut-être déjà dans l'arbre, sauf si on le demande, et peut citer celui qui existe", async () => {
    const { death } = await tree();
    const existing = (await b.request("POST", "/api/sources", { title: "Acte de décès", kind: "civil", callNumber: "4E12", view: "7" })).json.id as string;
    drop("a.png", PNG);
    const refused = await b.request("POST", "/api/media/import/attach", { file: "a.png", eventId: death, callNumber: "4 E 12", view: 7 });
    expect([refused.status, refused.json.error]).toEqual([422, "source_may_exist"]);
    expect((await b.request("GET", "/api/sources")).json).toHaveLength(2);
    drop("b.jpg", JPEG);
    const used = await b.request("POST", "/api/media/import/attach", { file: "a.png", eventId: death, sourceId: existing, citeEvent: true });
    expect(used.json).toMatchObject({ sourceId: existing, sourceCreated: false });
    expect((await b.request("GET", `/api/sources/${existing}`)).json.images).toHaveLength(1);
    const forced = await b.request("POST", "/api/media/import/attach", { file: "b.jpg", eventId: death, callNumber: "4 E 12", view: 7, newSource: true });
    expect(forced.json.sourceCreated).toBe(true);
  });
});
