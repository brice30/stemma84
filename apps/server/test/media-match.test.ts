// Rattachement d'un dossier d'images : lecture des noms de fichiers et propositions. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readMediaFileName } from "@stemma84/core";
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

describe("lecture des noms de fichiers", () => {
  it("lit les noms de Stemma84 et ceux des archives complétés à la main", () => {
    expect(readMediaFileName("naissances/30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg")).toMatchObject({
      departmentCode: "30",
      view: "71",
      eventTypes: ["BIRT", "BAPM", "CHR"],
      surname: "DUPONT",
      given: "Jean Pierre",
    });
    expect(readMediaFileName("FRAD030_5E_12345_0012_mariage DUPONT MARTIN.jpg")).toMatchObject({ departmentCode: "30", view: "12", surname: "DUPONT MARTIN", given: null });
    // Le dossier dit le type quand le nom ne le dit pas ; une année n'est pas prise pour une vue s'il y a mieux.
    expect(readMediaFileName("deces/Registre 1851_0003.jpg")).toMatchObject({ view: "3", eventTypes: ["DEAT", "BURI"], surname: null });
  });
});

describe("propositions de rattachement", () => {
  it("trouve la source par la cote, par la personne, crée une source ou fait choisir", async () => {
    const repo = (await b.request("POST", "/api/repositories", { name: "Archives départementales (fictives) du Gard", kind: "AD", departmentCode: "30" })).json.id;
    const jean = (await b.request("POST", "/api/persons", { given: "Jean Pierre", surname: "Dupont", sex: "M" })).json.id;
    const birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "1825" })).json.id;
    const death = (await b.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "1890" })).json.id;
    const birthSource = (await b.request("POST", "/api/citations", { eventId: birth, newSource: { title: "Acte de naissance", kind: "civil", repositoryId: repo, callNumber: "5 E 1234", view: "71" } })).json.sourceId;
    // Deux sources pour le décès : il faudra choisir.
    await b.request("POST", "/api/citations", { eventId: death, newSource: { title: "Acte de décès", kind: "civil" } });
    await b.request("POST", "/api/citations", { eventId: death, newSource: { title: "Table décennale", kind: "civil" } });
    // Un mariage sans source, désigné par les deux noms.
    const rose = (await b.request("POST", "/api/persons", { given: "Rose", surname: "Martin", sex: "F" })).json.id;
    const couple = (await b.request("POST", `/api/persons/${jean}/relatives`, { relation: "partner", personId: rose, kind: "married" })).json.familyId;
    const marriage = (await b.request("POST", "/api/events", { familyId: couple, type: "MARR", date: "1850" })).json.id;

    const files = [
      { path: "FRAD030_5E1234_0071_naissance DUPONT Jean Pierre.jpg", size: 10 }, // cote et personne
      { path: "AD30/AD30_5E1234_0071.jpg", size: 11 }, // la cote seule
      { path: "deces/deces DUPONT Jean Pierre.jpg", size: 12 }, // deux sources
      { path: "mariage DUPONT MARTIN.jpg", size: 13 }, // le couple, sans source
      { path: "vacances.jpg", size: 14 }, // rien
    ];
    const r = await b.request("POST", "/api/media/match", { files });
    expect(r.status).toBe(200);
    const [a, c, d, m, none] = r.json.results;
    expect(a).toMatchObject({ status: "source", sourceId: birthSource, view: "71" });
    expect(c).toMatchObject({ status: "source", sourceId: birthSource });
    expect(d.status).toBe("ambiguous");
    expect(d.candidates).toHaveLength(2);
    expect(m).toMatchObject({ status: "event", eventId: marriage, eventType: "MARR", newSourceKind: "civil" });
    expect(m.newSourceTitle).toContain("Acte de mariage - ");
    expect(none.status).toBe("none");

    // Une fois l'image envoyée, le même fichier est reconnu.
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4b40000000049454e44ae426082", "hex");
    await b.request("POST", `/api/sources/${birthSource}/images`, { data: png.toString("base64"), fileName: "AD30_5E1234_0071.png" });
    const again = await b.request("POST", "/api/media/match", { files: [{ path: "AD30/AD30_5E1234_0071.png", size: png.length }] });
    expect(again.json.results[0].status).toBe("known");

    // Cote écrite avec des zéros ; microfilm et recensement sans cote : à choisir, jamais décidés seuls.
    const saone = (await b.request("POST", "/api/repositories", { name: "AD71", kind: "AD", departmentCode: "71" })).json.id;
    const census = async (documentDate: string, callNumber: string | null, view: string) =>
      (await b.request("POST", "/api/sources", { title: "Recensement", kind: "census", repositoryId: saone, documentDate, callNumber, view })).json.id;
    const reel = await census("1836", "6 MI 7", "9");
    const y1921 = await census("1921", null, "14");
    const padded = await census("1886", "6 M 193", "32");
    const r71 = (await b.request("POST", "/api/media/match", { files: ["6MI007_0210_D.JPG", "AD071_39_1921_0149.JPG", "FRAD071_6M_00193_0032.JPG", "6MI018_0009_D.JPG"].map((path) => ({ path, size: 9 })) })).json.results;
    expect(r71.map((x: { status: string }) => x.status)).toEqual(["ambiguous", "ambiguous", "source", "none"]);
    expect(r71[0].candidates.map((c: { sourceId: string }) => c.sourceId)).toEqual([reel]);
    expect(r71[1].candidates.map((c: { sourceId: string }) => c.sourceId)).toEqual([y1921]);
    expect(r71[2].sourceId).toBe(padded);

    expect((await b.request("POST", "/api/media/match", { files: [] })).status).toBe(400);
    expect((await b.request("POST", "/api/media/match", { files: [{ path: 3 }] })).status).toBe(400);
  });

  it("demande confirmation quand l'acte est peut-être déjà dans l'arbre", async () => {
    const jean = (await b.request("POST", "/api/persons", { given: "Jean Pierre", surname: "Dupont", sex: "M" })).json.id;
    const marie = (await b.request("POST", "/api/persons", { given: "Marie", surname: "Martin", sex: "F" })).json.id;
    const baptism = (await b.request("POST", "/api/events", { personId: jean, type: "BAPM", date: "1750" })).json.id;
    const other = (await b.request("POST", "/api/events", { personId: marie, type: "BAPM", date: "1750" })).json.id;
    const make = async (body: object) => (await b.request("POST", "/api/sources", { kind: "parish", ...body })).json.id as string;
    const match = async (path: string) => (await b.request("POST", "/api/media/match", { files: [{ path, size: 10 }] })).json.results[0];
    const file = "AD30_GG1234_0012_bapteme_DUPONT_Jean-Pierre.jpg";

    // L'acte d'une autre personne sur la même page n'est pas un doublon, ni un acte d'un autre type, ni une autre vue.
    const page = { callNumber: "GG 1234", view: "12" };
    await b.request("POST", "/api/citations", { eventId: other, sourceId: await make({ title: "Acte de baptême", ...page }) });
    await make({ title: "Acte de sépulture - DUPONT Jean Pierre", ...page });
    await make({ title: "Acte de baptême - DUPONT Jean Pierre", callNumber: "GG 1234", view: "13" });
    expect(await match(file)).toMatchObject({ status: "event", eventId: baptism, candidates: [] });

    // Même page, citée nulle part ; et un acte sans cote, reconnu à son titre.
    const samePage = await make({ title: "Acte de baptême", ...page });
    const byTitle = await make({ title: "Acte de baptême - DUPONT Jean" });
    const asked = await match(file);
    expect(asked).toMatchObject({ status: "confirm", eventId: baptism, sourceId: null });
    expect(asked.newSourceTitle).toContain("Acte de baptême - ");
    expect(asked.candidates).toEqual([
      expect.objectContaining({ sourceId: samePage, callNumber: "GG 1234", view: "12", images: 0, cited: false }),
      expect.objectContaining({ sourceId: byTitle }),
    ]);

    // Une fois l'acte cité sur l'événement, il n'y a plus rien à demander.
    await b.request("POST", "/api/citations", { eventId: baptism, sourceId: samePage });
    expect(await match(file)).toMatchObject({ status: "source", sourceId: samePage });
  });
});
