// Ordre des images d'un acte : rangement à l'ajout, remise en ordre, déplacement, contrôle. Données fictives.
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
/** Un JPEG minimal, différent pour chaque numéro (deux images ne sont jamais le même fichier). */
const jpeg = (n: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, n]).toString("base64");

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

async function marriageSource(callNumber = "2 E 45") {
  const repo = (await b.request("POST", "/api/repositories", { name: "Archives départementales (fictives) du Gard", kind: "AD", departmentCode: "30" })).json.id;
  const paul = (await b.request("POST", "/api/persons", { given: "Paul", surname: "Exemple", sex: "M" })).json.id;
  const death = (await b.request("POST", "/api/events", { personId: paul, type: "DEAT", date: "3 mai 1890" })).json.id;
  return (await b.request("POST", "/api/citations", { eventId: death, newSource: { title: "Acte de décès", kind: "civil", repositoryId: repo, callNumber } })).json.sourceId as string;
}
const add = async (source: string, n: number, fileName: string) => (await b.request("POST", `/api/sources/${source}/images`, { data: jpeg(n), fileName })).json;
const detail = async (source: string) => (await b.request("GET", `/api/sources/${source}`)).json;
const names = async (source: string) => (await detail(source)).images.map((i: { originalName: string }) => i.originalName);

describe("ordre des images d'un acte", () => {
  it("reprend la vue du nom du fichier, image par image, quand elle n'est pas donnée", async () => {
    const source = await marriageSource();
    expect((await add(source, 1, "AD30_2E45_0071.jpg")).path).toBe("deces/AD30/AD30_2E45_0071_deces_EXEMPLE_Paul.jpg");
    expect((await add(source, 2, "IMG_2041.jpg")).path).toBe("deces/AD30/AD30_2E45_deces_EXEMPLE_Paul.jpg");
    // Dossier d'import, plusieurs fichiers : chacun sa vue, même si une vue commune est donnée.
    const { writeFileSync } = await import("node:fs");
    writeFileSync(path.join(t.config.importDir, "AD30_2E45_0072.jpg"), Buffer.from(jpeg(3), "base64"));
    writeFileSync(path.join(t.config.importDir, "AD30_2E45_0073.jpg"), Buffer.from(jpeg(4), "base64"));
    await b.request("POST", "/api/media/import/attach", { files: ["AD30_2E45_0072.jpg", "AD30_2E45_0073.jpg"], sourceId: source, view: "72" });
    const files = (await detail(source)).images.map((i: { fileName: string }) => i.fileName);
    expect(files).toEqual(expect.arrayContaining(["AD30_2E45_0072_deces_EXEMPLE_Paul.jpg", "AD30_2E45_0073_deces_EXEMPLE_Paul.jpg"]));
  });

  it("range une image ajoutée à sa place d'après son nom, et nomme les fichiers dans l'ordre", async () => {
    const source = await marriageSource();
    // Envoyées dans le désordre (le verso d'abord, comme un import peut le faire).
    await add(source, 1, "deces_verso.jpg");
    await add(source, 2, "deces_recto.jpg");
    expect(await names(source)).toEqual(["deces_recto.jpg", "deces_verso.jpg"]);
    const files = (await detail(source)).images.map((i: { fileName: string }) => i.fileName);
    expect(files).toEqual(["AD30_2E45_deces_EXEMPLE_Paul.jpg", "AD30_2E45_deces_EXEMPLE_Paul_2.jpg"]);
    expect((await detail(source)).imageOrder).toBeNull();
  });

  it("signale un ordre contraire aux noms, le remet en ordre et échange les noms des fichiers", async () => {
    const source = await marriageSource();
    const a = await add(source, 1, "acte_recto.jpg");
    const c = await add(source, 2, "acte_verso.jpg");
    // À la main : le verso avant le recto (un ordre choisi est ensuite respecté).
    expect((await b.request("POST", `/api/sources/${source}/images/order`, { mediaIds: [c.mediaId, a.mediaId] })).status).toBe(200);
    let s = await detail(source);
    expect(s.images.map((i: { id: string }) => i.id)).toEqual([c.mediaId, a.mediaId]);
    expect(s.imageOrder).toEqual([a.mediaId, c.mediaId]);
    // Les noms des fichiers suivent l'ordre : la première image n'a pas de suffixe.
    expect(s.images[0].fileName).toBe("AD30_2E45_deces_EXEMPLE_Paul.jpg");
    expect(existsSync(path.join(t.config.mediaDir, "deces/AD30", s.images[1].fileName))).toBe(true);

    const check = (await b.request("GET", "/api/media/order-check")).json;
    expect(check).toEqual([expect.objectContaining({ sourceId: source, expected: [a.mediaId, c.mediaId], expectedNames: ["acte_recto.jpg", "acte_verso.jpg"] })]);

    // Un ordre incomplet ou inconnu est refusé.
    expect((await b.request("POST", `/api/sources/${source}/images/order`, { mediaIds: [a.mediaId] })).status).toBe(400);
    expect((await b.request("POST", `/api/sources/${source}/images/order`, { mediaIds: [a.mediaId, "autre"] })).status).toBe(400);

    await b.request("POST", `/api/sources/${source}/images/order`, { mediaIds: [a.mediaId, c.mediaId] });
    s = await detail(source);
    expect(s.imageOrder).toBeNull();
    expect(s.images.map((i: { fileName: string }) => i.fileName)).toEqual(["AD30_2E45_deces_EXEMPLE_Paul.jpg", "AD30_2E45_deces_EXEMPLE_Paul_2.jpg"]);
    for (const i of s.images) expect(existsSync(path.join(t.config.mediaDir, "deces/AD30", i.fileName))).toBe(true);
    expect((await b.request("GET", "/api/media/order-check")).json).toEqual([]);
  });

  it("déplace une image vers une autre source, ou à une autre place", async () => {
    const first = await marriageSource();
    const other = await marriageSource("2 E 46");
    const a = await add(first, 1, "page1.jpg");
    const c = await add(first, 2, "page2.jpg");
    const d = await add(other, 3, "autre.jpg");

    // Avant « autre.jpg » dans l'autre acte.
    expect((await b.request("POST", `/api/media/${c.mediaId}/place`, { sourceId: other, before: d.mediaId })).json).toEqual({ ok: true, from: first });
    expect(await names(first)).toEqual(["page1.jpg"]);
    expect(await names(other)).toEqual(["page2.jpg", "autre.jpg"]);
    // Le fichier a pris le nom de sa nouvelle source.
    expect((await detail(other)).images[0].fileName).toBe("AD30_2E46_deces_EXEMPLE_Paul.jpg");
    expect((await detail(first)).images[0].fileName).toBe("AD30_2E45_deces_EXEMPLE_Paul.jpg");

    // À la fin de sa propre source.
    await b.request("POST", `/api/media/${c.mediaId}/place`, {});
    expect(await names(other)).toEqual(["autre.jpg", "page2.jpg"]);

    // Refus : source inconnue, « before » hors de la source, image déjà dans la source visée.
    expect((await b.request("POST", `/api/media/${a.mediaId}/place`, { sourceId: "inconnue" })).status).toBe(404);
    expect((await b.request("POST", `/api/media/${a.mediaId}/place`, { sourceId: other, before: a.mediaId })).status).toBe(400);
    await b.request("POST", `/api/sources/${first}/images`, { data: jpeg(3), fileName: "copie.jpg" });
    expect((await b.request("POST", `/api/media/${d.mediaId}/place`, { sourceId: first })).json.error).toBe("already_attached");
    expect((await b.request("POST", "/api/media/inconnue/place", {})).status).toBe(404);
  });

  it("relève les sources dont le lien donne une autre cote ou une vue absente", async () => {
    const ok = (await b.request("POST", "/api/sources", { title: "Acte juste", callNumber: "5 E 1234", view: "71", url: "https://archives.example.org/v/FRAD030_5E1234_0071.jpg" })).json.id;
    const off = (await b.request("POST", "/api/sources", { title: "Acte sans vue", callNumber: "5 E 1234", url: "https://archives.example.org/v/FRAD030_5E1234_0072.jpg" })).json.id;
    const leads = (await b.request("GET", "/api/research/leads")).json.corrections.linkClues;
    expect(leads.items.map((l: { sourceId: string }) => l.sourceId)).toEqual([off]);
    expect(leads.items[0].fromLink).toEqual({ callNumber: null, view: "72" });
    expect(ok).toBeTruthy();
  });
});
