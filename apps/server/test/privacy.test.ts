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

describe("corrections", () => {
  it("rattachées à personne, restent cachées aux lecteurs, sauf à qui voit tout", async () => {
    const f = await family();
    const loose = await owner.request("POST", "/api/corrections", { personId: f.pierre, problem: "Zoé Vivante : adresse à revoir" });
    expect(loose.status).toBe(200);
    // Comme une correction proposée par l'IA sur une source que rien ne cite.
    t.store.db.prepare("UPDATE corrections SET person_id = NULL WHERE id = ?").run(loose.json.id);
    expect((await owner.request("POST", "/api/corrections", { personId: f.pierre, problem: "Prénom à relire" })).status).toBe(200);
    const { reader, id } = await readerSession();
    const seen = async () => JSON.stringify((await reader.request("GET", "/api/corrections")).json);
    expect(await seen()).toContain("Prénom à relire");
    expect(await seen()).not.toContain("Zoé Vivante");
    await owner.request("PATCH", `/api/accounts/${id}`, { shows: { living: true, privatePeople: true, privateActs: true } });
    expect(await seen()).toContain("Zoé Vivante");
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

describe("lien ouvert par un compte déjà connecté", () => {
  it("un lien faux ne déconnecte pas ; un bon lien ferme la session remplacée", async () => {
    const link = (await owner.request("POST", "/api/accounts/links", { label: "Famille", days: 30 })).json as { token: string };
    const sessions = () => Number(t.store.db.prepare("SELECT count(*) AS n FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.role = 'owner'").get()!.n);
    const before = sessions();
    expect((await owner.request("POST", "/api/auth/link", { token: "faux-jeton-faux-jeton-faux" })).status).toBe(401);
    expect((await owner.request("GET", "/api/auth/status")).json.user).toMatchObject({ role: "owner" });
    expect((await owner.request("POST", "/api/auth/link", { token: link.token })).status).toBe(200);
    expect((await owner.request("GET", "/api/auth/status")).json.user).toMatchObject({ kind: "link" });
    expect(sessions()).toBe(before - 1);
  });
});

describe("choix de ce qui est montré", () => {
  const PLACE_NOTE = "note de lieu discrète";
  /** La famille, avec un événement privé et une note privée sur Pierre. */
  async function familyWithPrivateActs() {
    const f = await family();
    const occupation = await event({ personId: f.pierre, type: "OCCU", details: "Contrebandier" });
    expect((await owner.request("PATCH", `/api/events/${occupation}`, { isPrivate: true })).status).toBe(200);
    t.store.db.prepare("UPDATE sources SET is_private = 1 WHERE id = ?").run(f.pierreSource);
    t.store.db.prepare("UPDATE places SET notes = ?, notes_private = 1").run(PLACE_NOTE);
    return f;
  }
  const openLink = async (shows?: object) => {
    const link = (await owner.request("POST", "/api/accounts/links", { label: "Famille", shows })).json as { id: string; token: string };
    const visitor = browser(t.app);
    expect((await visitor.request("POST", "/api/auth/link", { token: link.token })).status).toBe(200);
    return { visitor, id: link.id };
  };
  const ids = async (visitor: ReturnType<typeof browser>) => ((await visitor.request("GET", "/api/persons")).json as { id: string }[]).map((p) => p.id).sort();

  it("tout, sauf les actes et notes privés", async () => {
    const f = await familyWithPrivateActs();
    const { visitor } = await openLink({ living: true, privatePeople: true });
    expect(await ids(visitor)).toEqual([f.pierre, f.anne, f.louis, f.zoe, f.lea, f.paul].sort());
    expect(JSON.stringify((await visitor.request("GET", `/api/persons/${f.louis}`)).json)).toContain("1990");
    expect((await visitor.request("GET", `/api/media/${f.zoeImage}/file`)).status).toBe(200);
    expect(JSON.stringify((await visitor.request("GET", `/api/persons/${f.pierre}`)).json)).not.toContain("Contrebandier");
    expect((await visitor.request("GET", `/api/sources/${f.pierreSource}`)).status).toBe(404);
    const dashboard = (await visitor.request("GET", "/api/dashboard")).json;
    expect(dashboard.people.living).toBe(2);
    // Toujours en lecture seule, sans export ni comptes.
    expect((await visitor.request("PATCH", `/api/persons/${f.louis}`, { sex: "F" })).status).toBe(403);
    expect((await visitor.request("GET", "/api/gedcom/export")).status).toBe(403);
    expect((await visitor.request("GET", "/api/accounts")).status).toBe(403);
  });

  it("chaque choix est séparé, et change sans refaire le lien", async () => {
    const f = await familyWithPrivateActs();
    const { visitor, id } = await openLink();
    const other = await openLink({ living: true });
    const dead = [f.pierre, f.anne, f.louis];
    expect(await ids(visitor)).toEqual([...dead].sort());
    expect(await ids(other.visitor)).toEqual([...dead, f.zoe, f.lea].sort());
    const change = (shows: unknown) => owner.request("PATCH", `/api/accounts/${id}`, { shows });

    expect((await change({ privatePeople: true })).status).toBe(200);
    expect(await ids(visitor)).toEqual([...dead, f.paul].sort());
    // Un choix partiel garde les autres.
    expect((await change({ privateActs: true })).status).toBe(200);
    expect(await ids(visitor)).toEqual([...dead, f.paul].sort());
    expect(JSON.stringify((await visitor.request("GET", `/api/persons/${f.pierre}`)).json)).toContain("Contrebandier");
    expect((await visitor.request("GET", `/api/sources/${f.pierreSource}`)).status).toBe(200);
    // L'autre lien n'a pas bougé ; remasquer marche aussi.
    expect(await ids(other.visitor)).toEqual([...dead, f.zoe, f.lea].sort());
    await change({ privatePeople: false, privateActs: false });
    expect(await ids(visitor)).toEqual([...dead].sort());

    expect((await change({ living: "oui" })).status).toBe(400);
    expect((await visitor.request("PATCH", `/api/accounts/${id}`, { shows: { living: true } })).status).toBe(403);
    const accounts = (await owner.request("GET", "/api/accounts")).json as { id: string; shows: object }[];
    expect(accounts.find((a) => a.id === id)!.shows).toEqual({ living: false, privatePeople: false, privateActs: false });
  });

  it("la note privée d'un lieu suit le choix des actes et notes", async () => {
    await familyWithPrivateActs();
    for (const privateActs of [false, true]) {
      const copy = memoryCopy(t.store.db);
      sanitize(copy, new Date("2026-06-01"), { living: true, privatePeople: true, privateActs });
      const notes = JSON.stringify(copy.prepare("SELECT notes FROM places").all());
      copy.close();
      expect(notes.includes(PLACE_NOTE)).toBe(privateActs);
    }
  });
});

describe("règles de confidentialité", () => {
  const rules = async (privacy: object) => {
    const current = (await owner.request("GET", "/api/preferences")).json;
    return owner.request("PUT", "/api/preferences", { ...current, privacy: { ...current.privacy, ...privacy } });
  };

  it("les durées et les personnes sans date se règlent", async () => {
    const f = await family();
    const sans = await person("Sans", "Date", "U");
    const at = new Date("2026-06-01");
    const now = () => [...livingPersonIds(t.store.db, at)].sort();
    expect(now()).toEqual([f.zoe, f.lea, sans].sort());
    expect((await rules({ undatedIsLiving: false })).status).toBe(200);
    expect(now()).toEqual([f.zoe, f.lea].sort());
    // Un parent sans date dont l'enfant est récent n'est pas « sans aucune date ».
    const pere = (await relative(f.lea, { relation: "child", newPerson: { given: "Tom", surname: "Vivante", sex: "M" } })).personId;
    await event({ personId: pere, type: "BIRT", date: "2020" });
    const autre = await person("Autre", "Parent", "U");
    const enfant = (await relative(autre, { relation: "child", newPerson: { given: "Max", surname: "Vivante", sex: "M" } })).personId;
    await event({ personId: enfant, type: "BIRT", date: "2015" });
    expect(now()).toEqual([f.zoe, f.lea, pere, autre, enfant].sort());
    // Née en 1926 : 100 ans en 2026, mais encore vivante avec un seuil de 110 ans.
    const agee = await person("Agée", "Ancienne", "F");
    await event({ personId: agee, type: "BIRT", date: "1926" });
    expect(now()).not.toContain(agee);
    await rules({ livingYears: 110 });
    expect(now()).toContain(agee);
    expect((await owner.request("GET", "/api/accounts/living")).json.count).toBe(livingPersonIds(t.store.db).size);
    // Une durée trop courte est ramenée au minimum permis ; le changement est au journal.
    expect((await rules({ livingYears: 5, parentYears: 1 })).json.privacy).toMatchObject({ livingYears: 75, parentYears: 50 });
    const logged = t.store.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'privacy_changed'").get() as { n: number };
    expect(logged.n).toBe(3);
  });

  it("un nouvel accès prend les cases cochées d'avance, un lecteur suit les nouvelles règles", async () => {
    const f = await family();
    const { reader, id } = await readerSession();
    expect((await reader.request("GET", "/api/accounts/living")).status).toBe(403);
    expect((await reader.request("PUT", "/api/preferences", {})).status).toBe(403);
    const sans = await person("Sans", "Date", "U");
    const seen = async () => ((await reader.request("GET", "/api/persons")).json as { id: string }[]).map((p) => p.id);
    expect(await seen()).not.toContain(sans);
    await rules({ undatedIsLiving: false, shows: { living: true, privatePeople: false, privateActs: false } });
    expect(await seen()).toContain(sans);
    expect(await seen()).not.toContain(f.zoe);
    const link = (await owner.request("POST", "/api/accounts/links", { label: "Nouveau" })).json.id as string;
    const accounts = (await owner.request("GET", "/api/accounts")).json as { id: string; shows: { living: boolean } }[];
    expect(accounts.find((a) => a.id === link)!.shows.living).toBe(true);
    expect(accounts.find((a) => a.id === id)!.shows.living).toBe(false);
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

describe("dates imprécises, sources orphelines, horloge en avance", () => {
  it("ne tient pas pour morte une personne née « après 1920 » ou « entre 1920 et 1960 »", async () => {
    const now = new Date("2026-06-01");
    const born = async (date: string) => {
      const id = await person("Essai", "Fictif", "U");
      await event({ personId: id, type: "BIRT", date });
      return livingPersonIds(t.store.db, now).has(id);
    };
    expect(await born("AFT 1920")).toBe(true);
    expect(await born("BET 1920 AND 1960")).toBe(true);
    expect(await born("ABT 1925")).toBe(true);
    expect(await born("BET 1880 AND 1900")).toBe(false);
    expect(await born("BEF 1900")).toBe(false);
    expect(await born("1920")).toBe(false);
  });

  it("cache l'acte d'une personne vivante une fois la personne supprimée", async () => {
    const f = await family();
    const { reader } = await readerSession();
    expect((await owner.request("DELETE", `/api/persons/${f.zoe}`)).status).toBe(200);
    expect((await reader.request("GET", `/api/sources/${f.zoeSource}`)).status).toBe(404);
    expect((await reader.request("GET", `/api/media/${f.zoeImage}/file`)).status).toBe(404);
    expect((await reader.request("GET", `/api/sources/${f.pierreSource}`)).status).toBe(200);
    expect((await owner.request("GET", `/api/sources/${f.zoeSource}`)).status).toBe(200);
  });

  it("cache aussitôt une fiche rendue privée, même si un portable a l'heure en avance", async () => {
    const f = await family();
    const { reader } = await readerSession();
    t.store.realDb.prepare("UPDATE persons SET updated_at = '2099-01-01T00:00:00.000Z' WHERE id = ?").run(f.anne);
    expect((await reader.request("GET", `/api/persons/${f.pierre}`)).status).toBe(200);
    await owner.request("PATCH", `/api/persons/${f.pierre}`, { isPrivate: true });
    expect((await reader.request("GET", `/api/persons/${f.pierre}`)).status).toBe(404);
  });
});
