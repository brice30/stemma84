// Lecteurs et liens de partage : les personnes vivantes et les données privées
// ne quittent jamais le serveur. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { livingPersonIds } from "../src/privacy/living.ts";
import { memoryCopy, sanitize } from "../src/privacy/reader-view.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => {
  await t.close();
});

const person = async (given: string, surname: string, sex: string, extra: object = {}) =>
  (await owner.request("POST", "/api/persons", { given, surname, sex, ...extra })).json.id as string;
const relative = async (id: string, body: unknown) => (await owner.request("POST", `/api/persons/${id}/relatives`, body)).json;
const event = async (body: object) => (await owner.request("POST", "/api/events", body)).json.id as string;

/**
 * Pierre (1820-1890) épouse Anne (1825-1895) : décédés. Leur fils Louis, né en 1850, sans décès mais
 * né il y a plus de 100 ans : décédé. Louis épouse en 1990 Zoé VIVANTE (née 1965), vivante ; leur fille
 * Léa VIVANTE (née 1992), vivante. Une personne privée, Paul SECRET (1800-1870).
 * Les naissances de Zoé et de Pierre ont chacune leur source, avec une image.
 */
async function family() {
  const pierre = await person("Pierre", "Ancien", "M");
  await event({ personId: pierre, type: "BIRT", date: "1820" });
  await event({ personId: pierre, type: "DEAT", date: "1890" });
  const anne = (await relative(pierre, { relation: "partner", newPerson: { given: "Anne", surname: "Aieule", sex: "F" }, kind: "married" }));
  await event({ personId: anne.personId, type: "BIRT", date: "1825" });
  await event({ personId: anne.personId, type: "DEAT", date: "1895" });
  const louis = (await relative(pierre, { relation: "child", familyId: anne.familyId, newPerson: { given: "Louis", surname: "Ancien", sex: "M" } })).personId;
  await event({ personId: louis, type: "BIRT", date: "1850" });
  const zoe = (await relative(louis, { relation: "partner", newPerson: { given: "Zoé", surname: "Vivante", sex: "F" }, kind: "married" }));
  const marriage = await event({ familyId: zoe.familyId, type: "MARR", date: "1990", placeName: "Bourg-Secret" });
  const zoeBirth = await event({ personId: zoe.personId, type: "BIRT", date: "1965" });
  const lea = (await relative(louis, { relation: "child", familyId: zoe.familyId, newPerson: { given: "Léa", surname: "Vivante", sex: "F" } })).personId;
  await event({ personId: lea, type: "BIRT", date: "1992" });
  const paul = await person("Paul", "Secret", "M");
  expect((await owner.request("PATCH", `/api/persons/${paul}`, { isPrivate: true })).status).toBe(200);
  await event({ personId: paul, type: "BIRT", date: "1800" });
  await event({ personId: paul, type: "DEAT", date: "1870" });

  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
  const zoeSource = (await owner.request("POST", "/api/citations", { eventId: zoeBirth, newSource: { title: "Acte", kind: "civil" } })).json.sourceId as string;
  const upload = await owner.request("POST", `/api/sources/${zoeSource}/images`, { data: png, fileName: "zoe.png" });
  expect(upload.status).toBe(200);
  const zoeImage = upload.json.mediaId as string;
  const pierreBirth = (await owner.request("GET", `/api/persons/${pierre}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
  const pierreSource = (await owner.request("POST", "/api/citations", { eventId: pierreBirth, newSource: { title: "Acte", kind: "civil" } })).json.sourceId as string;
  return { pierre, anne: anne.personId, louis, zoe: zoe.personId, lea, paul, marriage, zoeSource, zoeImage, pierreSource, couple: zoe.familyId };
}

/** Crée un compte lecteur, s'y connecte et change le mot de passe provisoire. */
async function readerSession() {
  const created = await owner.request("POST", "/api/accounts", { username: "cousine", displayName: "Une cousine", role: "reader" });
  expect(created.status).toBe(200);
  const reader = browser(t.app);
  const login = await reader.request("POST", "/api/auth/login", { username: "cousine", password: created.json.password });
  expect(login.json.obligation).toBe("change_password");
  expect((await reader.request("GET", "/api/persons")).json.error).toBe("change_password");
  await reader.request("POST", "/api/auth/password", { currentPassword: created.json.password, newPassword: "trombone lampe sapin" });
  return { reader, id: created.json.id as string };
}

describe("qui est vivant", () => {
  it("se fie au décès, à la naissance, aux mariages et aux enfants", async () => {
    const f = await family();
    const living = livingPersonIds(t.store.db, new Date("2026-06-01"));
    expect([...living].sort()).toEqual([f.zoe, f.lea].sort());
    // Sans aucune date ni décès : vivant, par prudence.
    const sans = await person("Sans", "Date", "U");
    expect(livingPersonIds(t.store.db).has(sans)).toBe(true);
  });
});

describe("lecteurs", () => {
  it("ne reçoivent ni les vivants, ni le privé, ni ce qui ne servait qu'à eux", async () => {
    const f = await family();
    const { reader } = await readerSession();

    const list = (await reader.request("GET", "/api/persons")).json as { id: string }[];
    expect(list.map((p) => p.id).sort()).toEqual([f.pierre, f.anne, f.louis].sort());
    expect((await reader.request("GET", `/api/persons/${f.zoe}`)).status).toBe(404);
    expect((await reader.request("GET", `/api/persons/${f.paul}`)).status).toBe(404);
    // Louis reste, mais son mariage avec une vivante n'a plus ni date ni lieu.
    const louis = (await reader.request("GET", `/api/persons/${f.louis}`)).json;
    expect(JSON.stringify(louis)).not.toContain("Vivante");
    expect(JSON.stringify(louis)).not.toContain("1990");
    // La source de la naissance de Zoé et son image disparaissent ; celle de Pierre reste.
    const sources = (await reader.request("GET", "/api/sources")).json as { id: string }[];
    expect(sources.map((s) => s.id)).toEqual([f.pierreSource]);
    expect((await reader.request("GET", `/api/sources/${f.zoeSource}`)).status).toBe(404);
    const media = JSON.stringify((await reader.request("GET", "/api/media")).json);
    expect(media).not.toContain(f.zoeImage);
    // Arbre, tableau de bord, lieux : rien des vivants.
    for (const url of ["/api/tree", `/api/tree/compact?ref=${f.louis}`, "/api/dashboard", "/api/places/map", "/api/research", "/api/corrections"]) {
      const text = JSON.stringify((await reader.request("GET", url)).json);
      expect(text, url).not.toContain("Vivante");
      expect(text, url).not.toContain("Secret");
    }
    // Rien ne se modifie.
    expect((await reader.request("PATCH", `/api/persons/${f.louis}`, { sex: "F" })).status).toBe(403);
    expect((await reader.request("POST", "/api/persons", { given: "X", surname: "Y" })).status).toBe(403);

    // Le propriétaire, lui, voit toujours tout, et ses modifications arrivent chez le lecteur.
    expect(((await owner.request("GET", "/api/persons")).json as unknown[]).length).toBe(6);
    await owner.request("POST", "/api/events", { personId: f.zoe, type: "DEAT", date: "2025" });
    const after = (await reader.request("GET", "/api/persons")).json as { id: string }[];
    expect(after.map((p) => p.id)).toContain(f.zoe);
  });

  it("la copie ne garde aucune trace d'une personne cachée", async () => {
    const f = await family();
    const copy = memoryCopy(t.store.db);
    sanitize(copy, new Date("2026-06-01"));
    const tables = (copy.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    const dump = tables.map((name) => JSON.stringify(copy.prepare(`SELECT * FROM "${name}"`).all())).join("\n");
    for (const secret of [f.zoe, f.lea, f.paul, f.marriage, f.zoeSource, f.zoeImage, "Vivante", "Secret", "Bourg-Secret", "proprietaire"]) {
      expect(dump, secret).not.toContain(secret);
    }
    for (const visible of [f.pierre, f.anne, f.louis, f.pierreSource]) expect(dump).toContain(visible);
    copy.close();
  });
});

describe("comptes et liens de partage", () => {
  it("le propriétaire crée, change et coupe des comptes", async () => {
    const { reader, id } = await readerSession();
    const accounts = (await owner.request("GET", "/api/accounts")).json as { id: string; role: string; kind: string }[];
    expect(accounts.map((a) => a.role).sort()).toEqual(["owner", "reader"]);
    expect((await reader.request("GET", "/api/accounts")).status).toBe(403);
    // Passé éditeur : il voit tout et peut modifier.
    await owner.request("PATCH", `/api/accounts/${id}`, { role: "editor" });
    expect((await reader.request("POST", "/api/persons", { given: "Zoé", surname: "Vivante" })).status).toBe(200);
    // Désactivé : la session est coupée.
    await owner.request("PATCH", `/api/accounts/${id}`, { disabled: true });
    expect((await reader.request("GET", "/api/persons")).status).toBe(401);
    // Le propriétaire ne peut pas être changé.
    const me = accounts.find((a) => a.role === "owner")!;
    expect((await owner.request("PATCH", `/api/accounts/${me.id}`, { disabled: true })).status).toBe(400);
    expect((await owner.request("POST", "/api/accounts", { username: "x!", role: "reader" })).status).toBe(400);
    expect((await owner.request("POST", "/api/accounts", { username: "autre", role: "owner" })).status).toBe(400);
  });

  it("un lien ouvre une lecture sans mot de passe, jusqu'à ce qu'on le retire", async () => {
    const f = await family();
    const link = (await owner.request("POST", "/api/accounts/links", { label: "Pour la famille", days: 30 })).json as { id: string; token: string };
    const visitor = browser(t.app);
    expect((await visitor.request("POST", "/api/auth/link", { token: "faux-jeton-faux-jeton-faux" })).status).toBe(401);
    const opened = await visitor.request("POST", "/api/auth/link", { token: link.token });
    expect(opened.status).toBe(200);
    expect(opened.json.user).toMatchObject({ role: "reader", kind: "link" });
    const list = (await visitor.request("GET", "/api/persons")).json as { id: string }[];
    expect(list.map((p) => p.id)).not.toContain(f.zoe);
    // Pas de connexion par mot de passe sous le nom du lien.
    const accounts = (await owner.request("GET", "/api/accounts")).json as { id: string; username: string; kind: string }[];
    const linkAccount = accounts.find((a) => a.kind === "link")!;
    expect((await browser(t.app).request("POST", "/api/auth/login", { username: linkAccount.username, password: "" })).status).toBe(401);
    // Expiré : plus d'accès.
    t.store.db.prepare("UPDATE users SET link_expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(link.id);
    expect((await visitor.request("GET", "/api/persons")).status).toBe(401);
    expect((await browser(t.app).request("POST", "/api/auth/link", { token: link.token })).status).toBe(401);
    // Supprimé.
    expect((await owner.request("DELETE", `/api/accounts/${link.id}`)).status).toBe(200);
    expect(((await owner.request("GET", "/api/accounts")).json as unknown[]).length).toBe(1);
  });
});

describe("lecteurs et fichiers", () => {
  it("un lecteur ne peut pas exporter l'arbre, ni ouvrir l'image d'une source cachée", async () => {
    const f = await family();
    const { reader } = await readerSession();
    expect((await reader.request("GET", "/api/gedcom/export")).status).toBe(403);
    expect((await reader.request("GET", "/api/backups")).status).toBe(403);
    expect((await owner.request("GET", `/api/media/${f.zoeImage}/file`)).status).toBe(200);
    expect((await reader.request("GET", `/api/media/${f.zoeImage}/file`)).status).toBe(404);
  });
});
