// Images d'un lieu : cadastre, carte ancienne, carte postale… Données fictives.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { guessPlaceImage, placeImageKindLabel, storedPlaceImageKind } from "@stemma84/core";
import { readerDatabase } from "../src/privacy/reader-view.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const jpeg = (n: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, n]).toString("base64");
const pdf = Buffer.from("%PDF-1.4 fictif").toString("base64");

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

const ok = async (method: "GET" | "POST" | "DELETE" | "PATCH", url: string, body?: unknown) => {
  const r = await b.request(method, url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};
const place = async (name: string) => (await ok("POST", "/api/places", { name, departmentCode: "30", departmentName: "Gard", postalCode: "30999" })).id as string;
const add = (placeId: string, n: number, more: object = {}) => ok("POST", `/api/places/${placeId}/images`, { data: jpeg(n), fileName: `${n}.jpg`, ...more });
const imagesOf = async (placeId: string) => (await ok("GET", `/api/places/${placeId}/events`)).images as Record<string, unknown>[];
const media = async () => (await ok("GET", "/api/media")) as { id: string; kind: string; places: { id: string; kind: string | null }[] }[];
const bornAt = async (placeId: string, date: string, given = "Jean") => {
  const id = (await ok("POST", "/api/persons", { given, surname: "Fictif", sex: "M" })).id as string;
  const eventId = (await ok("POST", "/api/events", { personId: id, type: "BIRT", date, placeId })).id as string;
  return { id, eventId };
};
const reader = async (access: object = {}) => {
  const password = (await ok("POST", "/api/accounts", { username: "cousine", displayName: "Cousine", role: "reader", ...access })).password;
  const r = browser(t.app);
  await r.request("POST", "/api/auth/login", { username: "cousine", password });
  await r.request("POST", "/api/auth/password", { currentPassword: password, newPassword: "trombone lampe sapin" });
  return r;
};

describe("images d'un lieu", () => {
  it("ajoute, classe par date, modifie et retire, avec annulation", async () => {
    const id = await place("Valfictif");
    await add(id, 1, { kind: "postcard", title: "La place", date: "1908", provenance: "Collection fictive" });
    await add(id, 2, { kind: "Monument aux morts" });
    await ok("POST", `/api/places/${id}/images`, { data: pdf, fileName: "plan.pdf", kind: "Cadastre", date: "1832", placeDetail: "Le Mas" });
    const list = await imagesOf(id);
    // Un genre de la liste est gardé sous son nom français, un autre tel quel.
    expect(list.map((i) => i.kind)).toEqual(["Cadastre", "Carte postale", "Monument aux morts"]);
    expect(list[0]).toMatchObject({ mimeType: "application/pdf", date: "1832", placeDetail: "Le Mas", isPrivate: false });
    expect(existsSync(path.join(t.config.mediaDir, "lieux/30/Valfictif_Carte-postale_1908_La-place.jpg"))).toBe(true);
    expect(await ok("GET", "/api/places/image-kinds")).toEqual(["Cadastre", "Carte postale", "Monument aux morts"]);

    expect((await b.request("POST", `/api/places/${id}/images`, { data: jpeg(1), fileName: "x.jpg" })).json.error).toBe("already_in_place");
    expect((await b.request("PATCH", `/api/places/images/${list[2]!.id}`, { date: "n'importe quoi" })).json.error).toBe("date_unreadable");
    await ok("PATCH", `/api/places/images/${list[2]!.id}`, { kind: "", title: "Le monument", date: "1922", isPrivate: true });
    expect((await imagesOf(id))[2]).toMatchObject({ kind: null, title: "Le monument", date: "1922", isPrivate: true });

    await ok("DELETE", `/api/places/images/${list[1]!.id}`);
    expect(await imagesOf(id)).toHaveLength(2);
    expect(await media()).toHaveLength(2);
    const last = (await ok("GET", "/api/revisions")).revisions[0].id;
    await ok("POST", `/api/revisions/${last}/undo`, {});
    expect((await imagesOf(id))[1]).toMatchObject({ title: "La place", kind: "Carte postale" });
    expect(await media()).toHaveLength(3);
    expect((await b.request("POST", "/api/places/inconnu/images", { data: jpeg(9) })).status).toBe(404);
  });

  it("une image d'acte montrée par un lieu n'est pas copiée et reste dans son acte", async () => {
    const id = await place("Valfictif");
    const { eventId } = await bornAt(id, "1850");
    const { sourceId } = await ok("POST", "/api/citations", { eventId, newSource: { title: "Acte de naissance", kind: "civil" } });
    const { mediaId } = await ok("POST", `/api/sources/${sourceId}/images`, { data: jpeg(1), fileName: "acte.jpg" });
    await ok("POST", `/api/places/${id}/images/reuse`, { mediaId, kind: "Plan" });
    expect((await b.request("POST", `/api/places/${id}/images/reuse`, { mediaId })).json.error).toBe("already_in_place");
    expect(await media()).toMatchObject([{ id: mediaId, kind: "act", places: [{ id, kind: "Plan" }] }]);
    await ok("DELETE", `/api/places/images/${(await imagesOf(id))[0]!.id}`);
    expect((await ok("GET", `/api/sources/${sourceId}`)).images).toHaveLength(1);

    // Retirée de l'acte, elle reste au lieu.
    await ok("POST", `/api/places/${id}/images/reuse`, { mediaId });
    await ok("POST", `/api/media/${mediaId}/remove`, {});
    expect(await imagesOf(id)).toHaveLength(1);
    expect(await media()).toMatchObject([{ id: mediaId, kind: "place" }]);
  });

  it("le Ménage laisse les images de lieu, même avec l'acte inutile qui les portait", async () => {
    const id = await place("Valfictif");
    await add(id, 1);
    const sourceId = (await ok("POST", "/api/sources", { title: "Acte inutile", kind: "civil" })).id;
    const { mediaId } = await ok("POST", `/api/sources/${sourceId}/images`, { data: jpeg(2), fileName: "acte.jpg" });
    await ok("POST", `/api/places/${id}/images/reuse`, { mediaId });
    const found = await ok("GET", "/api/cleanup");
    expect(found.media).toEqual([]);
    expect(found.files).toEqual([]);
    await ok("POST", "/api/cleanup/delete", { sourceIds: [sourceId], eraseFiles: true });
    expect(await imagesOf(id)).toHaveLength(2);
    expect((await ok("GET", "/api/dashboard")).media).toEqual({ total: 2, used: 2 });
    // Supprimée depuis Médias, elle quitte aussi le lieu.
    await ok("POST", "/api/media/delete", { ids: [mediaId], eraseFiles: true });
    expect(await imagesOf(id)).toHaveLength(1);
  });

  it("« Remplacer par » emporte les images sans doubler, et un lieu qui en a n'est pas inutilisé", async () => {
    const [a, c, empty] = [await place("Valfictif"), await place("Montexemple"), await place("Videville")];
    await add(a, 1);
    await add(a, 2);
    await add(c, 1);
    expect((await b.request("DELETE", `/api/places/${a}`)).json.error).toBe("place_has_images");
    expect((await ok("POST", "/api/places/remove-unused", {})).removed).toBe(1);
    expect((await b.request("GET", `/api/places/${empty}/events`)).status).toBe(404);
    expect((await ok("GET", "/api/places/index")).map((p: { images: number }) => p.images).sort()).toEqual([1, 2]);
    await ok("POST", `/api/places/${a}/replace`, { by: c });
    expect(await imagesOf(c)).toHaveLength(2);
    expect(await media()).toHaveLength(2);
  });

  it("une image d'un lieu-dit suit son nouveau nom, et celles d'une variante se montrent avec le lieu", async () => {
    const id = await place("Valfictif");
    const { eventId } = await bornAt(id, "1850");
    await ok("PATCH", `/api/events/${eventId}`, { placeDetail: "Le Mas" });
    await add(id, 1, { placeDetail: "le mas" });
    await ok("POST", `/api/places/${id}/subdivisions/update`, { from: "Le Mas", name: "Le Mas Neuf" });
    expect((await imagesOf(id))[0]!.placeDetail).toBe("Le Mas Neuf");
    const old = (await ok("POST", "/api/places", { name: "Val-le-Vieux", variantOf: id })).id;
    await add(old, 2);
    expect(await imagesOf(id)).toHaveLength(2);
  });

  it("un lecteur voit les images des lieux qu'il voit, sans les privées ni celles d'un vivant", async () => {
    const [seen, hiddenPlace] = [await place("Valfictif"), await place("Montexemple")];
    await bornAt(seen, "1800");
    const living = await bornAt(hiddenPlace, "2010", "Zoé");
    const open = await add(seen, 1, { kind: "Plan" });
    const secret = await add(seen, 2, { isPrivate: true });
    const away = await add(hiddenPlace, 3);
    const { sourceId } = await ok("POST", "/api/citations", { eventId: living.eventId, newSource: { title: "Acte de naissance", kind: "civil" } });
    const act = await ok("POST", `/api/sources/${sourceId}/images`, { data: jpeg(4), fileName: "zoe.jpg" });
    await ok("POST", `/api/places/${seen}/images/reuse`, { mediaId: act.mediaId });
    expect(await imagesOf(seen)).toHaveLength(3);

    const r = await reader();
    expect((await r.request("GET", `/api/places/${seen}/events`)).json.images.map((i: { mediaId: string }) => i.mediaId)).toEqual(open.mediaIds);
    expect((await r.request("GET", "/api/media")).json.map((m: { id: string }) => m.id)).toEqual(open.mediaIds);
    expect((await r.request("GET", `/api/media/${open.mediaIds[0]}/file`)).status).toBe(200);
    for (const id of [secret.mediaIds[0], away.mediaIds[0], act.mediaId]) expect((await r.request("GET", `/api/media/${id}/file`)).status).toBe(404);
    expect((await r.request("POST", `/api/places/${seen}/images`, { data: jpeg(5) })).status).toBe(403);
    expect((await r.request("DELETE", `/api/places/images/${open.id}`)).status).toBe(403);
    // Les actes privés montrés : l'image privée aussi.
    const shown = readerDatabase(t.store.realDb, { living: true, privatePeople: true, privateActs: true });
    expect(shown.prepare("SELECT COUNT(*) AS n FROM media_links").get()!.n).toBe(4);
  });

  it("un éditeur limité à une branche ajoute une image, sans changer celles qui y sont", async () => {
    const [mine, other] = [await place("Valfictif"), await place("Montexemple")];
    const jean = await bornAt(mine, "1800");
    await bornAt(other, "1800", "Louis");
    const first = await add(mine, 1);
    const far = await add(other, 2);
    const r = await reader({ role: "editor", branch: { kind: "ancestors", personId: jean.id } });
    expect((await r.request("GET", "/api/media")).json.map((m: { id: string }) => m.id)).toEqual(first.mediaIds);
    expect((await r.request("POST", `/api/places/${mine}/images`, { data: jpeg(3), kind: "Photo" })).status).toBe(200);
    expect((await r.request("POST", `/api/places/${mine}/images/reuse`, { mediaId: far.mediaIds[0] })).status).toBe(403);
    expect((await r.request("PATCH", `/api/places/images/${first.id}`, { title: "x" })).status).toBe(403);
    expect((await r.request("DELETE", `/api/places/images/${first.id}`)).status).toBe(403);
    expect(await imagesOf(mine)).toHaveLength(2);
  });

  for (const version of ["5.5.1", "7"])
    it(`l'archive GEDCOM ${version} garde les images des lieux et se relit`, async () => {
      const id = await place("Valfictif");
      await bornAt(id, "1850");
      await add(id, 1, { kind: "Carte postale", title: "La place", date: "13 frimaire an II", provenance: "AD fictives, 3 P 12", placeDetail: "Le Mas" });
      await add(id, 2, { isPrivate: true });
      const before = (await imagesOf(id)).map(({ id: _, mediaId: __, ...rest }) => rest);
      const file = await b.request("GET", `/api/gedcom/export?version=${version}&media=zip`);
      const text = (await b.request("GET", `/api/gedcom/export?version=${version}`)).response.payload;
      expect(text).toContain("_LOC");
      const withoutPrivate = (await b.request("GET", `/api/gedcom/export?version=${version}&private=without`)).response.payload;
      expect(withoutPrivate.match(/^2 FILE|^1 FILE/gm)).toHaveLength(1);

      const { uploadId } = (await b.upload("/api/gedcom/upload", file.response.rawPayload)).json;
      await ok("POST", "/api/gedcom/import", { uploadId, fileName: "a.zip", replace: true });
      let step;
      do step = await ok("POST", `/api/gedcom/upload/${uploadId}/media`, {});
      while (!step.finished);
      expect(step).toMatchObject({ stored: 2, skipped: [] });
      const places = await ok("GET", "/api/places/index");
      expect(places).toHaveLength(1);
      const after = (await imagesOf(places[0].id)).map(({ id: _, mediaId: __, ...rest }) => rest);
      expect(after.map(({ fileName: _, ...x }) => x)).toEqual(before.map(({ fileName: _, ...x }) => x));
      expect(readdirSync(path.join(t.config.mediaDir, "lieux"), { recursive: true }).filter((f) => String(f).endsWith(".jpg")).length).toBeGreaterThanOrEqual(2);
    });
});

describe("genres des images de lieu", () => {
  it("propose d'après le nom du fichier, sans rien imposer", () => {
    expect(guessPlaceImage("cadastre_1832_section_B.jpg")).toEqual({ kind: "Cadastre", year: "1832" });
    expect(guessPlaceImage("carte-postale-église.jpg")).toEqual({ kind: "Carte postale", year: "" });
    expect(guessPlaceImage("IMG_0042.jpg")).toEqual({ kind: "", year: "" });
    expect(guessPlaceImage("plan 1810 et 1850.png")).toEqual({ kind: "Plan", year: "" });
    expect(guessPlaceImage("monument_aux_morts_1922.jpg", ["Monument aux morts"])).toEqual({ kind: "Monument aux morts", year: "1922" });
    expect(storedPlaceImageKind("postcard")).toBe("Carte postale");
    expect(storedPlaceImageKind(" Lavoir ")).toBe("Lavoir");
    expect(placeImageKindLabel("Carte postale", "en")).toBe("Postcard");
  });
});
