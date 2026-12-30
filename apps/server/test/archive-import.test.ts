// Import d'une archive téléchargée, puis restauration ; jetons d'accès pour l'IA.
// Arbre fictif.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

let a: Awaited<ReturnType<typeof testServer>>;
let b: Awaited<ReturnType<typeof testServer>>;
beforeEach(async () => {
  a = await testServer();
  b = await testServer();
});
afterEach(async () => {
  await a.close();
  await b.close();
});

/** Serveur A : un arbre avec une image, puis l'archive téléchargée (chiffrée ou non). */
async function archiveFromA(password: string) {
  const owner = browser(a.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
  const id = (await owner.request("POST", "/api/persons", { given: "Jeanne", surname: "Archivée", sex: "F" })).json.id as string;
  const source = (await owner.request("POST", "/api/sources", { title: "Acte fictif", kind: "civil" })).json.id as string;
  expect((await owner.request("POST", `/api/sources/${source}/images`, { data: PNG, fileName: "acte.png" })).status).toBe(200);
  const prepared = (await owner.request("POST", "/api/backups/archive", { password })).json as { downloadUrl: string };
  const download = await owner.request("GET", prepared.downloadUrl);
  return { personId: id, archive: download.response.rawPayload };
}

async function ownerOfB() {
  const owner = browser(b.app);
  await owner.request("POST", "/api/auth/setup", { ...OWNER, username: "autre", displayName: "Autre" });
  await owner.request("POST", "/api/persons", { given: "Paul", surname: "Remplacé", sex: "M" });
  return owner;
}

describe("importer une archive", () => {
  it("une archive non chiffrée devient une sauvegarde, que l'on restaure", async () => {
    const { personId, archive } = await archiveFromA("");
    const owner = await ownerOfB();
    const sent = await owner.upload("/api/backups/upload", archive);
    expect(sent.json).toMatchObject({ encrypted: false, size: archive.length });
    const imported = await owner.request("POST", `/api/backups/upload/${sent.json.uploadId}/import`, {});
    expect(imported.status).toBe(200);
    expect(imported.json.imported).toMatchObject({ kind: "imported", counts: { persons: 1, sources: 1, media: 1 }, warnings: [] });
    // Rien n'a encore changé dans l'arbre de B.
    expect(((await owner.request("GET", "/api/persons")).json as { surname: string }[]).map((p) => p.surname)).toEqual(["REMPLACÉ"]);
    // L'envoi est consommé.
    expect((await owner.request("POST", `/api/backups/upload/${sent.json.uploadId}/import`, {})).status).toBe(404);

    const restored = await owner.request("POST", `/api/backups/${imported.json.imported.id}/restore`, {});
    expect(restored.status).toBe(200);
    // Les comptes sont ceux de l'archive : la session de B ne vaut plus, on se connecte avec le compte de A.
    expect((await owner.request("GET", "/api/persons")).status).toBe(401);
    const again = browser(b.app);
    expect((await again.request("POST", "/api/auth/login", OWNER)).status).toBe(200);
    const person = (await again.request("GET", `/api/persons/${personId}`)).json;
    expect(JSON.stringify(person)).toContain("ARCHIVÉE");
    const media = (await again.request("GET", "/api/media")).json as { id: string }[] | { items: { id: string }[] };
    const items = Array.isArray(media) ? media : media.items;
    expect((await again.request("GET", `/api/media/${items[0]!.id}/file`)).status).toBe(200);
  });

  it("une archive chiffrée demande le bon mot de passe", async () => {
    const { archive } = await archiveFromA("phrase secrète fictive");
    const owner = await ownerOfB();
    const sent = await owner.upload("/api/backups/upload", archive);
    expect(sent.json.encrypted).toBe(true);
    const url = `/api/backups/upload/${sent.json.uploadId}/import`;
    expect((await owner.request("POST", url, {})).json.error).toBe("archive_password_required");
    expect((await owner.request("POST", url, { password: "mauvaise phrase fictive" })).json.error).toBe("archive_wrong_password");
    const ok = await owner.request("POST", url, { password: "phrase secrète fictive" });
    expect(ok.status).toBe(200);
    expect(ok.json.imported.counts.persons).toBe(1);
  });

  it("refuse ce qui n'est pas une archive, une archive abîmée, et les non-propriétaires", async () => {
    const { archive } = await archiveFromA("");
    const owner = await ownerOfB();
    const junk = await owner.upload("/api/backups/upload", randomBytes(4096));
    expect((await owner.request("POST", `/api/backups/upload/${junk.json.uploadId}/import`, {})).json.error).toBe("not_backup_archive");
    // Un octet changé au milieu de la base : l'empreinte ne correspond plus.
    const damaged = Buffer.from(archive);
    const at = damaged.indexOf(Buffer.from("SQLite format 3"));
    damaged[at + 5000] = damaged[at + 5000]! ^ 0xff;
    const sent = await owner.upload("/api/backups/upload", damaged);
    expect((await owner.request("POST", `/api/backups/upload/${sent.json.uploadId}/import`, {})).json.error).toBe("archive_damaged");
    expect((await browser(b.app).upload("/api/backups/upload", archive)).status).toBe(401);
  });

  it("accepte une grosse archive (au-delà de la limite des requêtes ordinaires)", async () => {
    const owner = await ownerOfB();
    const sent = await owner.upload("/api/backups/upload", Buffer.alloc(3 * 1024 * 1024, 1));
    expect(sent.status).toBe(200);
    expect(sent.json.size).toBe(3 * 1024 * 1024);
    expect((await owner.request("DELETE", `/api/backups/upload/${sent.json.uploadId}`)).status).toBe(200);
  });
});

describe("jetons d'accès pour l'IA", () => {
  it("lisent l'arbre, rien d'autre, et cessent de marcher une fois retirés", async () => {
    const owner = browser(a.app);
    await owner.request("POST", "/api/auth/setup", OWNER);
    await owner.request("POST", "/api/persons", { given: "Jeanne", surname: "Fictive", sex: "F" });
    expect((await owner.request("POST", "/api/tokens", { name: "" })).status).toBe(400);
    const created = (await owner.request("POST", "/api/tokens", { name: "Claude sur mon PC" })).json as { id: string; token: string };
    expect(created.token).toMatch(/^stemma84_/);
    const list = (await owner.request("GET", "/api/tokens")).json as { name: string; token?: string }[];
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(created.token);

    const call = (method: "GET" | "POST" | "DELETE", url: string, payload?: unknown) =>
      a.app.inject({ method, url, headers: { authorization: `Bearer ${created.token}`, ...(payload ? { "content-type": "application/json" } : {}) }, payload: payload ? JSON.stringify(payload) : undefined });
    expect((await call("GET", "/api/persons")).statusCode).toBe(200);
    expect((await call("POST", "/api/persons", { given: "X", surname: "Y" })).statusCode).toBe(403);
    for (const url of ["/api/tokens", "/api/accounts", "/api/backups", "/api/auth/activity", "/api/auth/sessions", "/api/gedcom/export", "/api/revisions", "/api/sync/devices", "/api/sync/conflicts", "/api/preferences", "/api/cleanup"]) {
      expect((await call("GET", url)).statusCode, url).toBe(403);
    }
    expect((await call("GET", "/api/tokens")).json().error).toBe("token_not_allowed");
    expect(((await owner.request("GET", "/api/tokens")).json as { lastUsedAt: string | null }[])[0]!.lastUsedAt).not.toBeNull();

    expect((await owner.request("DELETE", `/api/tokens/${created.id}`)).status).toBe(200);
    expect((await call("GET", "/api/persons")).statusCode).toBe(401);
    expect(((await owner.request("GET", "/api/tokens")).json as { revokedAt: string | null }[])[0]!.revokedAt).not.toBeNull();
  });
});
