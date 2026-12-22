// Images des actes rattachées aux sources : nommage, lecture, doublons, retrait. Données fictives.
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
// Une image PNG de 1 pixel, un JPEG minimal et un PDF minimal.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]).toString("base64");
const PDF = Buffer.from("%PDF-1.4\n%fictif\n").toString("base64");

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

async function birthSource() {
  const repo = (await b.request("POST", "/api/repositories", { name: "Archives départementales (fictives) du Gard", kind: "AD", departmentCode: "30" })).json.id;
  const jean = (await b.request("POST", "/api/persons", { given: "Jean Pierre", surname: "Dupont", sex: "M" })).json.id;
  const birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" })).json.id;
  const cited = await b.request("POST", "/api/citations", {
    eventId: birth,
    newSource: { title: "Acte de naissance - DUPONT Jean Pierre", kind: "civil", repositoryId: repo, callNumber: "5 E 1234", view: "71" },
  });
  return cited.json.sourceId as string;
}

describe("images des actes", () => {
  it("range l'image sous un nom lisible, la sert, refuse les doublons et la retire", async () => {
    const source = await birthSource();

    expect((await b.request("POST", `/api/sources/${source}/images`, { data: Buffer.from("texte").toString("base64") })).json.error).toBe("not_document");

    const sent = await b.request("POST", `/api/sources/${source}/images`, { data: `data:image/png;base64,${PNG}`, fileName: "IMG_0042.png" });
    expect(sent.status).toBe(200);
    expect(sent.json.path).toBe("naissances/AD30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.png");
    expect(existsSync(path.join(t.config.mediaDir, sent.json.path))).toBe(true);

    // La même image une seconde fois sur la même source : refusée.
    expect((await b.request("POST", `/api/sources/${source}/images`, { data: PNG })).json.error).toBe("already_attached");

    // Une autre vue de l'acte, puis un PDF : rangés à côté, numéro de vue propre ou suffixe.
    const verso = await b.request("POST", `/api/sources/${source}/images`, { data: JPEG, view: "72" });
    expect(verso.json.path).toBe("naissances/AD30/AD30_5E1234_0072_naissance_DUPONT_Jean-Pierre.jpg");
    const pdf = await b.request("POST", `/api/sources/${source}/images`, { data: PDF });
    expect(pdf.json.path).toBe("naissances/AD30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.pdf");

    // La fiche de la personne montre les images de l'acte avec l'événement.
    const jean = (await b.request("GET", "/api/persons")).json[0].id;
    const record = (await b.request("GET", `/api/persons/${jean}`)).json;
    expect(record.events[0].citations[0].images.map((i: { mimeType: string }) => i.mimeType)).toEqual(["image/png", "image/jpeg", "application/pdf"]);

    const detail = (await b.request("GET", `/api/sources/${source}`)).json;
    expect(detail.images.map((i: { id: string }) => i.id)).toEqual([sent.json.mediaId, verso.json.mediaId, pdf.json.mediaId]);
    expect(detail.images[0]).toMatchObject({ originalName: "IMG_0042.png", mimeType: "image/png", fileName: "AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.png" });

    const file = await b.request("GET", `/api/media/${pdf.json.mediaId}/file`);
    expect(file.response.headers["content-type"]).toBe("application/pdf");

    // Retirer : l'image disparaît de la source, le fichier reste dans le dossier.
    expect((await b.request("DELETE", `/api/sources/${source}/images/${sent.json.mediaId}`, {})).status).toBe(200);
    expect((await b.request("GET", `/api/sources/${source}`)).json.images).toHaveLength(2);
    expect(existsSync(path.join(t.config.mediaDir, sent.json.path))).toBe(true);
    expect((await b.request("DELETE", `/api/sources/${source}/images/${sent.json.mediaId}`, {})).status).toBe(404);
  });

  it("range une même page dans deux sources, un fichier par acte, et refuse de la rattacher deux fois à la même", async () => {
    const first = await birthSource();
    const other = (await b.request("POST", "/api/sources", { title: "Registre (fictif)" })).json.id;
    const a = await b.request("POST", `/api/sources/${first}/images`, { data: PNG });
    const c = await b.request("POST", `/api/sources/${other}/images`, { data: PNG });
    expect(c.status).toBe(200);
    expect(c.json.mediaId).not.toBe(a.json.mediaId);
    // Chaque acte a son fichier, à son nom : renommer ou retirer l'un ne touche pas l'autre.
    expect(c.json.path).not.toBe(a.json.path);
    expect(existsSync(path.join(t.config.mediaDir, a.json.path))).toBe(true);
    expect(existsSync(path.join(t.config.mediaDir, c.json.path))).toBe(true);
    expect((await b.request("POST", `/api/sources/${other}/images`, { data: PNG })).json.error).toBe("already_attached");
  });

  it("repère une page qui porte plusieurs actes, la propose aux actes de même cote et même vue, et la réutilise", async () => {
    const baptism = (await b.request("POST", "/api/sources", { title: "Baptême (fictif)", callNumber: "GG 5", view: "275" })).json.id;
    const burial = (await b.request("POST", "/api/sources", { title: "Sépulture (fictif)", callNumber: "gg5", view: "274-276" })).json.id;
    const elsewhere = (await b.request("POST", "/api/sources", { title: "Autre registre (fictif)", callNumber: "GG 6", view: "275" })).json.id;
    const page = (await b.request("POST", `/api/sources/${baptism}/images`, { data: PNG, fileName: "FRAD030_GG5_0275.png" })).json;

    // Même cote (écrite autrement) et vue comprise : proposée ; autre cote : rien.
    const suggested = (await b.request("GET", `/api/sources/${burial}`)).json.pageSuggestions;
    expect(suggested).toEqual([expect.objectContaining({ mediaId: page.mediaId, sourceId: baptism, view: "275" })]);
    expect((await b.request("GET", `/api/sources/${elsewhere}`)).json.pageSuggestions).toEqual([]);

    const reused = await b.request("POST", `/api/sources/${burial}/images/reuse`, { mediaId: page.mediaId });
    expect(reused.status).toBe(200);
    expect(reused.json.path).not.toBe(page.path);
    expect((await b.request("POST", `/api/sources/${burial}/images/reuse`, { mediaId: page.mediaId })).json.error).toBe("already_attached");
    expect((await b.request("POST", `/api/sources/${burial}/images/reuse`, { mediaId: "inconnu" })).status).toBe(404);

    // Chaque acte voit l'autre ; la suggestion disparaît une fois la page reprise.
    const burialDetail = (await b.request("GET", `/api/sources/${burial}`)).json;
    expect(burialDetail.images[0].otherActs).toEqual([{ sourceId: baptism, title: "Baptême (fictif)" }]);
    expect(burialDetail.pageSuggestions).toEqual([]);
    expect((await b.request("GET", `/api/sources/${baptism}`)).json.images[0].otherActs).toEqual([{ sourceId: burial, title: "Sépulture (fictif)" }]);
    const media = (await b.request("GET", "/api/media")).json as { source: { id: string }; otherActs: { sourceId: string }[] }[];
    expect(media.find((m) => m.source.id === baptism)!.otherActs.map((a) => a.sourceId)).toEqual([burial]);
  });

  it("refuse une source inconnue", async () => {
    expect((await b.request("POST", "/api/sources/inconnue/images", { data: PNG })).status).toBe(404);
  });

  it("montre les images dans la médiathèque avec la source et les personnes de l'acte", async () => {
    expect((await b.request("GET", "/api/media")).json).toEqual([]);
    const source = await birthSource();
    await b.request("POST", `/api/sources/${source}/images`, { data: PNG, fileName: "IMG_0042.png" });
    const list = (await b.request("GET", "/api/media")).json;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: "act", fileName: "IMG_0042.png", mimeType: "image/png", source: { id: source, kind: "civil", view: "71" } });
    expect(list[0].people).toEqual([expect.objectContaining({ surname: "DUPONT", given: "Jean Pierre" })]);
  });

  it("renomme l'image quand ce que montre la source change, en gardant le nom d'origine", async () => {
    const source = await birthSource();
    const sent = await b.request("POST", `/api/sources/${source}/images`, { data: PNG, fileName: "IMG_0042.png" });
    const old = path.join(t.config.mediaDir, sent.json.path);
    const jean = (await b.request("GET", `/api/sources/${source}`)).json.citations[0].people[0].id;

    await b.request("PATCH", `/api/persons/${jean}`, { given: "Jean Paul" });
    const image = t.store.db.prepare("SELECT path, original_name FROM media WHERE id = ?").get(sent.json.mediaId) as { path: string; original_name: string };
    expect(image.original_name).toBe("IMG_0042.png");
    expect(image.path).toBe("naissances/AD30/AD30_5E1234_0071_naissance_DUPONT_Jean-Paul.png");
    expect(existsSync(path.join(t.config.mediaDir, image.path))).toBe(true);
    expect(existsSync(old)).toBe(false);
  });

  it("accepte le TIFF et le BMP, avec un avertissement", async () => {
    const source = await birthSource();
    const tiff = Buffer.concat([Buffer.from([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0]), Buffer.alloc(16)]).toString("base64");
    const bmp = Buffer.concat([Buffer.from("BM"), Buffer.alloc(40)]).toString("base64");
    const a = await b.request("POST", `/api/sources/${source}/images`, { data: tiff, fileName: "scan.tif" });
    expect(a.status).toBe(200);
    expect(a.json).toMatchObject({ notice: "tiff_no_preview" });
    expect(a.json.path).toMatch(/\.tif$/);
    const c = await b.request("POST", `/api/sources/${source}/images`, { data: bmp, fileName: "scan.bmp" });
    expect(c.json).toMatchObject({ notice: "bmp_convert" });
    expect(c.json.path).toMatch(/\.bmp$/);
    const plain = await b.request("POST", `/api/sources/${source}/images`, { data: PNG, fileName: "scan.png" });
    expect(plain.json.notice).toBeUndefined();
    const served = (await b.request("GET", `/api/media/${a.json.mediaId}/file`)).response;
    expect(served.headers["content-type"]).toContain("image/tiff");
  });

  it("garde les annotations dessinées sur l'image, sans toucher au fichier", async () => {
    const source = await birthSource();
    const mediaId = (await b.request("POST", `/api/sources/${source}/images`, { data: PNG, fileName: "acte.png" })).json.mediaId as string;
    expect((await b.request("GET", `/api/media/${mediaId}/annotations`)).json).toEqual({ strokes: [] });

    const stroke = { tool: "pen", color: "red", width: 0.004, points: [0.1, 0.2, 0.5, 0.123456, 0.25, 0.7] };
    expect((await b.request("PUT", `/api/media/${mediaId}/annotations`, { strokes: [stroke] })).json).toEqual({ ok: true, count: 1 });
    const read = (await b.request("GET", `/api/media/${mediaId}/annotations`)).json.strokes;
    expect(read).toEqual([{ ...stroke, points: [0.1, 0.2, 0.5, 0.1235, 0.25, 0.7] }]);

    // Outil, couleur ou points inconnus : refusés.
    expect((await b.request("PUT", `/api/media/${mediaId}/annotations`, { strokes: [{ ...stroke, tool: "laser" }] })).status).toBe(400);
    expect((await b.request("PUT", `/api/media/${mediaId}/annotations`, { strokes: [{ ...stroke, color: "#123456" }] })).status).toBe(400);
    expect((await b.request("PUT", `/api/media/${mediaId}/annotations`, { strokes: [{ ...stroke, points: [0.1, 0.2] }] })).status).toBe(400);
    expect((await b.request("PUT", `/api/media/${mediaId}/annotations`, { strokes: [{ ...stroke, points: [5, 0.2, 0.5] }] })).status).toBe(400);
    expect((await b.request("PUT", "/api/media/inconnu/annotations", { strokes: [] })).status).toBe(404);

    // Tout effacer.
    await b.request("PUT", `/api/media/${mediaId}/annotations`, { strokes: [] });
    expect((await b.request("GET", `/api/media/${mediaId}/annotations`)).json).toEqual({ strokes: [] });
  });

  it("donne la transcription de la source avec la citation de la fiche", async () => {
    const source = await birthSource();
    await b.request("PATCH", `/api/sources/${source}`, { transcription: "L'an mil huit cent vingt-cinq…" });
    const people = (await b.request("GET", "/api/persons")).json;
    const id = (Array.isArray(people) ? people : people.persons)[0].id;
    const record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(record.events[0].citations[0].transcription).toBe("L'an mil huit cent vingt-cinq…");
  });
});
