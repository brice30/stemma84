// Photo d'une personne : envoi, lecture, refus des fichiers qui ne sont pas des images, retrait. Données fictives.
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
// Une image PNG de 1 pixel.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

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

describe("portrait", () => {
  it("stores the photo under a readable name, serves it, and removes it from the record", async () => {
    const id = (await b.request("POST", "/api/persons", { given: "Jean Pierre", surname: "Lefèvre", sex: "M" })).json.id;

    expect((await b.request("PUT", `/api/persons/${id}/portrait`, { data: Buffer.from("pas une image").toString("base64") })).json.error).toBe("not_image");

    const sent = await b.request("PUT", `/api/persons/${id}/portrait`, { data: `data:image/png;base64,${PNG}`, fileName: "photo.png" });
    expect(sent.status).toBe(200);
    expect(existsSync(path.join(t.config.mediaDir, "portraits", "LEFEVRE_Jean-Pierre.png"))).toBe(true);

    const record = (await b.request("GET", `/api/persons/${id}`)).json;
    expect(record.portraitId).toBe(sent.json.mediaId);
    expect((await b.request("GET", "/api/persons")).json[0].portraitId).toBe(sent.json.mediaId);

    const file = await b.request("GET", `/api/media/${sent.json.mediaId}/file`);
    expect(file.status).toBe(200);
    expect(file.response.headers["content-type"]).toBe("image/png");

    // Changer de photo : l'ancienne n'est plus reliée à la personne.
    const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]).toString("base64");
    const second = await b.request("PUT", `/api/persons/${id}/portrait`, { data: JPEG });
    expect(second.status).toBe(200);
    const links = t.store.db.prepare("SELECT media_id FROM media_links WHERE person_id = ? AND deleted_at IS NULL").all(id);
    expect(links.map((l) => l.media_id)).toEqual([second.json.mediaId]);

    await b.request("DELETE", `/api/persons/${id}/portrait`, {});
    expect((await b.request("GET", `/api/persons/${id}`)).json.portraitId).toBeNull();
  });
});
