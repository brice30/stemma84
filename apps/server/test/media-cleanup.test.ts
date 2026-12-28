// Rangement avec accord, vignettes, types d'actes, suppression et ménage des médias. Données fictives.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renameSourceImages, repairViews, waitsForRefiling } from "../src/routes/media.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]).toString("base64");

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

const file = (relative: string) => path.join(t.config.mediaDir, relative);
const post = async (url: string, body: unknown) => (await b.request("POST", url, body)).json;
/** Un acte cité par un événement, avec son image. */
async function act(type: string, title: string, place: Record<string, unknown> = {}, data = PNG) {
  const person = (await post("/api/persons", { given: "Jean", surname: "Exemple", sex: "M" })).id as string;
  const event = (await post("/api/events", { personId: person, type, date: "1825", ...place })).id as string;
  const source = (await post("/api/citations", { eventId: event, newSource: { title, kind: "civil" } })).sourceId as string;
  const image = await post(`/api/sources/${source}/images`, { data });
  return { person, source, mediaId: image.mediaId as string, path: image.path as string };
}

describe("rangement des images", () => {
  it("range par département, par pays ou à part quand le lieu est inconnu", async () => {
    expect((await act("BIRT", "Acte de naissance", { placeName: "Nîmes", placeDepartment: "30", placeCountry: "France" })).path).toMatch(/^naissances\/30\//);
    expect((await act("DEAT", "Acte de décès", { placeName: "Vienne", placeCountry: "Autriche" })).path).toMatch(/^deces\/Autriche\//);
    expect((await act("BIRT", "Acte de naissance")).path).toMatch(/^naissances\/sans-departement\//);
  });

  it("montre d'abord les images rangées à l'ancienne façon, puis les range après accord", async () => {
    const a = await act("BIRT", "Acte de naissance", { placeName: "Nîmes", placeDepartment: "30", placeCountry: "France" });
    const old = "naissances/AD/ancien.png";
    mkdirSync(path.dirname(file(old)), { recursive: true });
    writeFileSync(file(old), Buffer.from(PNG, "base64"));
    t.store.realDb.prepare("UPDATE media SET path = ? WHERE id = ?").run(old, a.mediaId);
    expect(waitsForRefiling(t.store.realDb, t.config.mediaDir)).toBe(true);
    const plan = (await b.request("GET", "/api/media/refile")).json;
    expect(plan.count).toBe(1);
    expect(plan.moves[0].from).toBe(old);
    expect(plan.moves[0].to).toMatch(/^naissances\/30\//);
    expect(existsSync(file(old))).toBe(true);
    expect((await post("/api/media/refile", {})).renamed).toBe(1);
    expect(existsSync(file(plan.moves[0].to))).toBe(true);
    expect((await b.request("GET", "/api/media/refile")).json.count).toBe(0);
    expect(waitsForRefiling(t.store.realDb, t.config.mediaDir)).toBe(false);
  });
});

describe("retirer l'image d'un acte", () => {
  const images = async (id: string) => (await b.request("GET", `/api/sources/${id}`)).json.images as { id: string; otherActs?: unknown[] }[];

  it("ne touche ni l'exemplaire d'un autre acte, ni l'acte, ses citations et sa transcription, et s'annule", async () => {
    const a = await act("BAPM", "Baptême (fictif)");
    const c = await act("BURI", "Sépulture (fictive)", {}, JPEG);
    const first = await post(`/api/sources/${c.source}/images`, { data: PNG, fileName: "page.png" });
    await b.request("PATCH", `/api/sources/${c.source}`, { transcription: "L'an mil huit cent" });
    const order = (await images(c.source)).map((i) => i.id);
    expect((await images(a.source))[0]!.otherActs).toHaveLength(1);
    const copyPath = (t.store.realDb.prepare("SELECT path FROM media WHERE id = ?").get(first.mediaId) as { path: string }).path;

    const done = await b.request("POST", `/api/media/${first.mediaId}/remove`, {});
    expect(done.json).toEqual({ ok: true, sourceId: c.source, revisionId: expect.any(String), erased: 0 });
    expect((await images(c.source)).map((i) => i.id)).toEqual([c.mediaId]);
    expect((await images(a.source)).map((i) => i.id)).toEqual([a.mediaId]);
    expect(existsSync(file(a.path)) && existsSync(file(copyPath))).toBe(true);
    const source = (await b.request("GET", `/api/sources/${c.source}`)).json;
    expect(source.transcription).toBe("L'an mil huit cent");
    expect(source.citations).toHaveLength(1);
    expect((await b.request("POST", `/api/media/${first.mediaId}/remove`, {})).status).toBe(404);

    expect((await b.request("POST", `/api/revisions/${done.json.revisionId}/undo`, {})).status).toBe(200);
    expect((await images(c.source)).map((i) => i.id)).toEqual(order);
    expect((await b.request("GET", `/api/media/${first.mediaId}/file`)).status).toBe(200);
  });

  it("retire la première image de l'acte puis la remet à sa place, fichiers compris", async () => {
    const a = await act("BIRT", "Acte de naissance");
    const second = await post(`/api/sources/${a.source}/images`, { data: JPEG, fileName: "verso.jpg" });
    const done = await b.request("POST", `/api/media/${a.mediaId}/remove`, {});
    expect((await b.request("POST", `/api/revisions/${done.json.revisionId}/undo`, {})).status).toBe(200);
    expect((await images(a.source)).map((i) => i.id)).toEqual([a.mediaId, second.mediaId]);
    for (const id of [a.mediaId, second.mediaId]) expect((await b.request("GET", `/api/media/${id}/file`)).status).toBe(200);
  });

  it("n'efface que le fichier de cet acte quand on le demande", async () => {
    const a = await act("BAPM", "Baptême (fictif)");
    const c = await act("BURI", "Sépulture (fictive)");
    expect((await b.request("POST", `/api/media/${c.mediaId}/remove`, { eraseFile: true })).json.erased).toBe(1);
    expect(existsSync(file(c.path))).toBe(false);
    expect(existsSync(file(a.path))).toBe(true);
  });

  it("garde le portrait d'une personne quand l'image quitte l'acte", async () => {
    const a = await act("BIRT", "Acte de naissance");
    t.store.realDb.prepare("UPDATE persons SET portrait_media_id = ? WHERE id = ?").run(a.mediaId, a.person);
    expect((await b.request("POST", `/api/media/${a.mediaId}/remove`, { eraseFile: true })).json.erased).toBe(0);
    expect(await images(a.source)).toEqual([]);
    expect(existsSync(file(a.path))).toBe(true);
    expect((t.store.realDb.prepare("SELECT portrait_media_id AS p FROM persons WHERE id = ?").get(a.person) as { p: string }).p).toBe(a.mediaId);
  });
});

describe("vue prise dans la cote (avant la 0.28.1)", () => {
  it("corrige la vue de l'image et de la source, et renomme ; ne touche pas une vue tapée à la main", async () => {
    const a = await act("DEAT", "Acte de décès");
    const c = await act("DEAT", "Acte de décès", {}, JPEG);
    const db = t.store.realDb;
    const wrong = db.prepare("UPDATE media SET view = ?, original_name = ? WHERE id = ?");
    const source = db.prepare("UPDATE sources SET view = ?, call_number = ? WHERE id = ?");
    wrong.run("1234", "Décés - 3E 1234 - Lot 1 - Média 282 - EXEMPLE Jean.jpg", a.mediaId);
    source.run("1234", "3 E 1234", a.source);
    // Ici la vue 71 est aussi un nombre de la cote, mais le nom du fichier ne la contient pas : elle a été tapée.
    wrong.run("71", "3E 71 - Lot 1 - Média 72 - EXEMPLE Jean.jpg", c.mediaId);
    source.run("71", "3 E 71", c.source);
    expect(repairViews(db)).toBe(1);
    renameSourceImages(db, t.config.mediaDir);
    const of = (id: string) => db.prepare("SELECT m.view, s.view AS source_view, m.path FROM media m JOIN sources s ON s.id = m.source_id WHERE m.id = ?").get(id) as Record<string, string>;
    expect(of(a.mediaId)).toMatchObject({ view: "282", source_view: "282" });
    expect(of(a.mediaId).path).toMatch(/_?3E1234_0282_deces_/);
    expect(existsSync(file(of(a.mediaId).path!))).toBe(true);
    expect(of(c.mediaId)).toMatchObject({ view: "71", source_view: "71" });
    expect(repairViews(db)).toBe(0);
  });

  it("garde « 136-137 » de la source quand l'image unique est la vue 136", async () => {
    const a = await act("BIRT", "Acte de naissance");
    const db = t.store.realDb;
    db.prepare("UPDATE media SET view = NULL, original_name = ? WHERE id = ?").run("Naissance - 3E 1234 - Lot 1 - Média 136 - EXEMPLE Jean.jpg", a.mediaId);
    db.prepare("UPDATE sources SET view = '136-137', call_number = '3 E 1234' WHERE id = ?").run(a.source);
    renameSourceImages(db, t.config.mediaDir);
    expect((db.prepare("SELECT path FROM media WHERE id = ?").get(a.mediaId) as { path: string }).path).toContain("3E1234_0136-0137_naissance");
  });
});

describe("médiathèque", () => {
  it("donne le type d'acte de chaque image, dans chacun de ses actes", async () => {
    const a = await act("BIRT", "Acte de naissance");
    const c = await act("DEAT", "Acte de décès", {}, JPEG);
    await post(`/api/sources/${c.source}/images/reuse`, { mediaId: a.mediaId });
    const items = (await b.request("GET", "/api/media")).json as { id: string; types: string[] }[];
    expect([...items.find((m) => m.id === a.mediaId)!.types].sort()).toEqual(["BIRT", "DEAT"]);
    expect(items.find((m) => m.id === c.mediaId)!.types).toEqual(["DEAT"]);
  });

  it("sert une vignette, gardée à part, et répond 304 quand le navigateur l'a déjà", async () => {
    const a = await act("BIRT", "Acte de naissance");
    const thumb = (await b.request("GET", `/api/media/${a.mediaId}/thumb`)).response;
    expect(thumb.statusCode).toBe(200);
    expect(thumb.headers["content-type"]).toBe("image/jpeg");
    expect(thumb.headers["cache-control"]).toBe("private, no-cache");
    expect(readdirSync(path.join(t.dir, "cache", "vignettes"))).toHaveLength(1);
    const cookie = thumb.headers.etag as string;
    expect(cookie).toMatch(/-v"$/);
    const original = (await b.request("GET", `/api/media/${a.mediaId}/file`)).response;
    expect(original.headers["content-type"]).toBe("image/png");
    expect(original.rawPayload.equals(Buffer.from(PNG, "base64"))).toBe(true);
    // Une image illisible est servie telle quelle.
    const broken = await act("DEAT", "Acte de décès", {}, JPEG);
    const same = (await b.request("GET", `/api/media/${broken.mediaId}/thumb`)).response;
    expect(same.statusCode).toBe(200);
    expect(same.rawPayload.equals(Buffer.from(JPEG, "base64"))).toBe(true);
    // Sans session, rien.
    expect((await browser(t.app).request("GET", `/api/media/${a.mediaId}/thumb`)).status).toBe(401);
  });

  it("supprime une image en gardant ou en effaçant son fichier", async () => {
    const a = await act("BIRT", "Acte de naissance");
    const c = await act("DEAT", "Acte de décès", {}, JPEG);
    expect(await post("/api/media/delete", { ids: [a.mediaId], eraseFiles: false })).toEqual({ media: 1, erased: 0 });
    expect(existsSync(file(a.path))).toBe(true);
    expect(await post("/api/media/delete", { ids: [c.mediaId], eraseFiles: true })).toEqual({ media: 1, erased: 1 });
    expect(existsSync(file(c.path))).toBe(false);
    expect((await b.request("GET", "/api/media")).json).toEqual([]);
    expect((await b.request("POST", "/api/media/delete", { ids: [a.mediaId] })).status).toBe(404);
    expect((await b.request("POST", "/api/media/delete", { ids: [] })).status).toBe(400);
  });
});

describe("ménage", () => {
  it("liste et supprime ce qui ne sert à rien, et rien d'autre", async () => {
    const used = await act("BIRT", "Acte de naissance");
    const unusedSource = (await post("/api/sources", { title: "Source oubliée", kind: "civil" })).id as string;
    const image = await post(`/api/sources/${unusedSource}/images`, { data: JPEG });
    writeFileSync(file("perdu.txt"), "rien");
    mkdirSync(file("@eaDir"), { recursive: true });
    writeFileSync(file("@eaDir/vignette.jpg"), "x");
    let list = (await b.request("GET", "/api/cleanup")).json;
    expect(list.sources.map((s: { id: string }) => s.id)).toEqual([unusedSource]);
    expect(list.sources[0].images).toBe(1);
    expect(list.media).toEqual([]);
    expect(list.files).toEqual([{ path: "perdu.txt", size: 4 }]);

    // Ce qui sert, ou n'est pas dans la liste, est refusé en silence.
    const nothing = await post("/api/cleanup/delete", { sourceIds: [used.source], mediaIds: [used.mediaId], files: [used.path, "../stemma84.db"], eraseFiles: true });
    expect(nothing).toEqual({ sources: 0, media: 0, erased: 0 });
    expect(existsSync(file(used.path))).toBe(true);

    expect(await post("/api/cleanup/delete", { sourceIds: [unusedSource], files: ["perdu.txt"], eraseFiles: false })).toEqual({ sources: 1, media: 1, erased: 1 });
    expect(existsSync(file("perdu.txt"))).toBe(false);
    list = (await b.request("GET", "/api/cleanup")).json;
    expect(list.sources).toEqual([]);
    // Le fichier gardé est maintenant inconnu de l'arbre.
    expect(list.files.map((f: { path: string }) => f.path)).toEqual([image.path]);
  });
});
