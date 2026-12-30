// Image d'un acte téléchargée depuis un site (faux site, sur cette machine). Famille fictive.
import { createServer, type Server } from "node:http";
import { existsSync, readdirSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { allowPrivateAddresses, imageUrl, isPublicAddress } from "../src/media/remote-image.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const jpeg = (n: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, n]);
let t: Awaited<ReturnType<typeof testServer>>;
let b: ReturnType<typeof browser>;
let site: Server;
let base: string;
let birth: string;

beforeEach(async () => {
  allowPrivateAddresses(true);
  site = createServer((req, res) => {
    const send = (status: number, type: string, body: Buffer | string, headers = {}) => res.writeHead(status, { "content-type": type, ...headers }).end(body);
    if (req.url === "/5E1234_0071.jpg") return send(200, "image/jpeg", jpeg(1));
    if (req.url === "/5E1234_0072.jpg") return send(200, "image/jpeg", jpeg(2));
    if (req.url === "/ailleurs") return send(302, "text/plain", "", { location: "/5E1234_0071.jpg" });
    if (req.url === "/boucle") return send(302, "text/plain", "", { location: "/boucle" });
    if (req.url === "/fichier") return send(302, "text/plain", "", { location: "file:///etc/passwd" });
    if (req.url === "/visionneuse") return send(200, "text/html", "<html>");
    if (req.url === "/faux.jpg") return send(200, "image/jpeg", "<html>pas une image");
    if (req.url === "/gros.jpg") return send(200, "image/jpeg", jpeg(3), { "content-length": 40 * 1024 * 1024 });
    if (req.url === "/interdit.jpg") return send(403, "text/html", "non");
    return send(404, "text/html", "absent");
  });
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  t = await testServer();
  b = browser(t.app);
  await b.request("POST", "/api/auth/setup", OWNER);
  const jean = (await b.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id;
  birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" })).json.id;
});
afterEach(async () => {
  allowPrivateAddresses(false);
  site.closeAllConnections();
  await new Promise((r) => site.close(r));
  await t.close();
});

const fetchMedia = (body: object) => b.request("POST", "/api/media/import/fetch", body);
const leftovers = () => {
  const dir = path.join(t.config.importDir, ".telechargements");
  return existsSync(dir) ? readdirSync(dir) : [];
};

describe("télécharger l'image d'un acte", () => {
  it("la donne à la page de saisie sans rien ranger", async () => {
    const get = (url: string) => b.request("POST", "/api/act-entry/fetch", { url });
    expect((await get(`${base}/5E1234_0071.jpg`)).json).toEqual({ fileName: "5E1234_0071.jpg", mimeType: "image/jpeg", data: jpeg(1).toString("base64") });
    expect((await get(`${base}/visionneuse`)).json.error).toBe("fetch_not_image");
    expect((await get(`${base}/interdit.jpg`)).json.error).toBe("fetch_refused");
    allowPrivateAddresses(false);
    expect((await get(`${base}/5E1234_0071.jpg`)).json.error).toBe("fetch_bad_url");
    expect(t.store.realDb.prepare("SELECT COUNT(*) AS n FROM media").get()!.n).toBe(0);
  });

  it("crée la source de l'événement avec ses vues, son lien et son dépôt", async () => {
    const { status, json } = await fetchMedia({
      urls: [`${base}/ailleurs`, `${base}/5E1234_0072.jpg`],
      eventId: birth,
      callNumber: "5 E 1234",
      pageUrl: "https://archives.example.org/acte",
      newRepository: { name: "Archives fictives" },
    });
    expect(status).toBe(200);
    expect(json).toMatchObject({ sourceCreated: true });
    const source = (await b.request("GET", `/api/sources/${json.sourceId}`)).json;
    expect(source).toMatchObject({ callNumber: "5 E 1234", url: "https://archives.example.org/acte" });
    expect(JSON.stringify(source)).toContain("Archives fictives");
    expect(source.images.map((i: { originalName: string }) => i.originalName)).toEqual(["5E1234_0071.jpg", "5E1234_0072.jpg"]);
    expect(leftovers()).toEqual([]);
    // La même page n'est pas rangée deux fois dans l'acte.
    expect((await fetchMedia({ url: `${base}/5E1234_0071.jpg`, sourceId: json.sourceId })).status).toBeGreaterThanOrEqual(400);
    expect(leftovers()).toEqual([]);
  });

  it("explique un refus et n'ajoute rien", async () => {
    const error = async (page: string) => (await fetchMedia({ url: base + page, eventId: birth })).json.error;
    expect(await error("/interdit.jpg")).toBe("fetch_refused");
    expect(await error("/visionneuse")).toBe("fetch_not_image");
    expect(await error("/faux.jpg")).toBe("fetch_not_image");
    expect(await error("/absent.jpg")).toBe("fetch_not_found");
    expect(await error("/gros.jpg")).toBe("too_large");
    expect(await error("/boucle")).toBe("fetch_failed");
    expect(await error("/fichier")).toBe("fetch_bad_url");
    expect((await b.request("GET", "/api/sources")).json).toEqual([]);
    expect(leftovers()).toEqual([]);
  });

  it("refuse les adresses du réseau de la maison", async () => {
    allowPrivateAddresses(false);
    for (const a of ["127.0.0.1", "10.1.2.3", "192.168.1.10", "172.20.0.1", "169.254.169.254", "0.0.0.0", "::1", "::", "fe80::1", "fd00::1", "::ffff:192.168.1.10", "64:ff9b::a00:1", "2002:c0a8:10a::1"])
      expect(isPublicAddress(a), a).toBe(false);
    for (const a of ["8.8.8.8", "172.15.0.1", "2a01:e0a::1"]) expect(isPublicAddress(a), a).toBe(true);
    for (const u of ["file:///etc/passwd", "ftp://example.org/a.jpg", "https://moi:secret@example.org/a.jpg", "http://192.168.1.1/a.jpg", "http://[::1]/a.jpg", "http://2130706433/a.jpg", "", null])
      expect(() => imageUrl(u), String(u)).toThrow();
    const port = new URL(base).port;
    // Un nom qui mène à cette machine est refusé à la connexion.
    expect((await fetchMedia({ url: `http://localhost:${port}/5E1234_0071.jpg`, eventId: birth })).json.error).toBe("fetch_bad_url");
  });

  it("passe par une proposition de l'IA : rien n'est téléchargé avant l'accord", async () => {
    const token = (await b.request("POST", "/api/tokens", { name: "Essai", scope: "propose" })).json.token as string;
    const propose = (body: object) =>
      t.app.inject({
        method: "POST",
        url: "/api/proposals",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        payload: JSON.stringify({ operation: "fetch_media", method: "POST", path: "/api/media/import/fetch", body, summary: "Récupérer l'acte", reason: "Vue 71 (essai)" }),
      });
    expect((await propose({ url: "file:///etc/passwd", eventId: birth })).json().error).toBe("fetch_bad_url");
    expect((await propose({ url: `${base}/5E1234_0071.jpg` })).json().error).toBe("attach_target_required");
    const { id } = (await propose({ url: `${base}/5E1234_0071.jpg`, eventId: birth, view: "71" })).json();
    expect((await b.request("POST", `/api/proposals/${id}/preview`, {})).json.simulated).toBe(false);
    expect((await b.request("GET", "/api/sources")).json).toEqual([]);
    const accepted = await b.request("POST", `/api/proposals/${id}/accept`, {});
    expect(accepted.status).toBe(200);
    expect(accepted.json.result).toMatchObject({ sourceCreated: true });
    // Un jeton ne télécharge pas lui-même.
    const direct = await t.app.inject({ method: "POST", url: "/api/media/import/fetch", headers: { authorization: `Bearer ${token}` }, payload: { url: `${base}/5E1234_0072.jpg`, eventId: birth } });
    expect(direct.statusCode).toBe(403);
  });
});
