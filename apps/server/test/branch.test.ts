// Accès limité à une branche de l'arbre : on n'y voit et n'y modifie que cette
// branche, l'IA du compte comprise. Familles fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { branchMembers } from "../src/privacy/branch.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let f: Awaited<ReturnType<typeof family>>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
  f = await family();
});
afterEach(async () => {
  await t.close();
});

const post = async (url: string, body: object) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};
const relative = async (id: string, relation: string, given: string, surname: string, sex: string, more: object = {}) =>
  (await post(`/api/persons/${id}/relatives`, { relation, newPerson: { given, surname, sex }, ...more })) as { personId: string; familyId: string };

/**
 * Enfant (vivant) : père Paul DEHORS, mère Marie DEDANS.
 * Côté mère : Jean DEDANS et Rose DEDANSE, frère Luc DEDANS marié à Ida ALLIEE (fille d'Hector LOINTAIN), leur fils Tom DEDANS.
 * Côté père : Guy DEHORS.
 */
async function family() {
  const child = (await post("/api/persons", { given: "Enfant", surname: "Dehors", sex: "M" })).id as string;
  const father = await relative(child, "father", "Paul", "Dehors", "M");
  const mother = await relative(child, "mother", "Marie", "Dedans", "F");
  const guy = await relative(father.personId, "father", "Guy", "Dehors", "M");
  const jean = await relative(mother.personId, "father", "Jean", "Dedans", "M");
  const rose = await relative(mother.personId, "mother", "Rose", "Dedanse", "F");
  const luc = await relative(jean.personId, "child", "Luc", "Dedans", "M", { familyId: jean.familyId });
  const ida = await relative(luc.personId, "partner", "Ida", "Alliee", "F", { kind: "married" });
  const hector = await relative(ida.personId, "father", "Hector", "Lointain", "M");
  const tom = await relative(luc.personId, "child", "Tom", "Dedans", "M", { familyId: ida.familyId });
  const birth = async (personId: string, title: string) => {
    const eventId = (await post("/api/events", { personId, type: "BIRT", date: "1850", placeName: `Bourg ${title}` })).id as string;
    const sourceId = (await post("/api/citations", { eventId, newSource: { title, kind: "civil", transcription: `Texte ${title}` } })).sourceId as string;
    const mediaId = (await post(`/api/sources/${sourceId}/images`, { data: PNG, fileName: `${title}.png` })).mediaId as string;
    return { eventId, sourceId, mediaId };
  };
  return {
    child, father: father.personId, mother: mother.personId, couple: mother.familyId, guy: guy.personId, jean: jean.personId, grandparents: jean.familyId, rose: rose.personId,
    luc: luc.personId, ida: ida.personId, lucFamily: ida.familyId, hector: hector.personId, tom: tom.personId,
    inside: await birth(jean.personId, "Dedans"), outside: await birth(guy.personId, "Dehors"),
  };
}

async function account(role: string, more: object) {
  const made = await post("/api/accounts", { username: "aide", displayName: "Aide", role, ...more });
  const b = browser(t.app);
  await b.request("POST", "/api/auth/login", { username: "aide", password: made.password });
  expect((await b.request("POST", "/api/auth/password", { currentPassword: made.password, newPassword: "tortue violon marmite" })).status).toBe(200);
  return Object.assign(b, { id: made.id as string });
}
/** Le côté maternel complet, à partir de la mère. */
const maternal = () => ({ branch: { personId: f.mother, kind: "family" } });
const seenBy = async (b: ReturnType<typeof browser>) => ((await b.request("GET", "/api/persons")).json as { id: string }[]).map((p) => p.id).sort();
const ids = (...list: string[]) => list.sort();

it("calcule les trois sortes de branches", () => {
  const db = t.store.db;
  const of = (personId: string, kind: "ancestors" | "descendants" | "family") => [...branchMembers(db, { personId, kind })].sort();
  expect(of(f.mother, "ancestors")).toEqual(ids(f.mother, f.jean, f.rose, f.luc));
  expect(of(f.jean, "descendants")).toEqual(ids(f.jean, f.rose, f.mother, f.luc, f.ida, f.tom, f.father, f.child));
  expect(of(f.mother, "family")).toEqual(ids(f.jean, f.rose, f.mother, f.luc, f.ida, f.tom, f.father, f.child));
  expect(of("inconnu", "family")).toEqual([]);
});

describe("ce qu'on voit", () => {
  it("un éditeur limité voit sa branche entière, vivants compris, et rien du reste", async () => {
    const b = await account("editor", maternal());
    expect(await seenBy(b)).toEqual(ids(f.jean, f.rose, f.mother, f.luc, f.ida, f.tom, f.father, f.child));
    expect((await b.request("GET", `/api/persons/${f.guy}`)).status).toBe(404);
    expect((await b.request("GET", `/api/sources/${f.inside.sourceId}`)).status).toBe(200);
    expect((await b.request("GET", `/api/sources/${f.outside.sourceId}`)).status).toBe(404);
    expect((await b.request("GET", `/api/media/${f.outside.mediaId}/file`)).status).toBe(404);
  });

  it("aucune lecture ne laisse échapper le reste de l'arbre", async () => {
    const b = await account("editor", { branch: { personId: f.mother, kind: "ancestors" }, ai: true });
    const urls = [
      "/api/persons", "/api/sources", "/api/media", "/api/places/index", "/api/places/map", "/api/research", "/api/research/leads", "/api/corrections", "/api/corrections/missing",
      "/api/checks", "/api/dashboard", "/api/dashboard/given-names", "/api/dashboard/generations", "/api/tree", "/api/tree/compact", "/api/tree/full", "/api/tree/details", "/api/timeline",
      "/api/related/couples", "/api/related/crossings", "/api/related/births", "/api/related/marks", "/api/dictionaries", "/api/dictionaries/given-names",
      "/api/dictionaries/occupations", "/api/proposals", "/api/preferences", "/api/media/order-check", "/api/repositories", "/api/trees",
      `/api/persons/${f.mother}`, `/api/persons/${f.luc}`, `/api/tree?id=${f.mother}`, `/api/tree/kinship?a=${f.mother}&b=${f.guy}`, `/api/sources/${f.inside.sourceId}`,
    ];
    for (const url of urls) {
      const r = await b.request("GET", url);
      expect(r.response.body, url).not.toMatch(/dehors|lointain|alliee/i);
      expect([200, 400, 404], url).toContain(r.status);
    }
    for (const url of ["/api/revisions", "/api/revisions/users", "/api/cleanup", "/api/media/import", "/api/media/refile", "/api/sync/devices", "/api/sync/conflicts", "/api/gedcom/export", "/api/backups", "/api/accounts", "/api/search-log"]) {
      expect((await b.request("GET", url)).status, url).toBe(403);
    }
  });

  it("un acte commun ne livre pas le nom des personnes cachées, ni par son titre ni par ses fichiers", async () => {
    const census = async (personId: string) => (await post("/api/events", { personId, type: "CENS", date: "1861" })).id as string;
    // Titre automatique au nom de Guy (hors branche), titre écrit à la main, et image à son nom.
    const { sourceId } = await post("/api/citations", { eventId: await census(f.guy), newSource: { title: "Recensement", kind: "census" } });
    const { mediaId } = await post(`/api/sources/${sourceId}/images`, { data: PNG, fileName: "guy-dehors.png" });
    await post("/api/citations", { eventId: await census(f.jean), sourceId });
    const manual = (await post("/api/citations", { eventId: await census(f.guy), newSource: { title: "Liste de Guy", titleAuto: false, kind: "census" } })).sourceId;
    await post("/api/citations", { eventId: await census(f.jean), sourceId: manual });
    await post("/api/participants", { eventId: f.inside.eventId, personId: f.guy, role: "witness" });
    const titleOf = (id: string) => t.store.realDb.prepare("SELECT title FROM sources WHERE id = ?").get(id)!.title;
    const real = titleOf(sourceId);
    expect(real).toMatch(/dehors/i);

    for (const [kind, personId] of [["ancestors", f.mother], ["descendants", f.jean], ["family", f.mother]] as const) {
      for (const all of [false, true]) {
        const link = await post("/api/accounts/links", { label: "Lien", days: 7, shows: { living: all, privatePeople: all, privateActs: all }, branch: { personId, kind } });
        const b = browser(t.app);
        await b.request("POST", "/api/auth/link", { token: link.token });
        const idsOf = (table: string) => (t.store.realDb.prepare(`SELECT id FROM ${table}`).all() as { id: string }[]).map((r) => r.id);
        const urls = [
          "/api/persons", "/api/sources", "/api/media", "/api/census", "/api/timeline", "/api/tree/full", "/api/tree/details", "/api/tree/compact", "/api/dashboard", "/api/research", "/api/research/leads",
          "/api/corrections", "/api/places/index", "/api/places/map", "/api/related/births", "/api/related/marks", "/api/related/couples", "/api/media/order-check", "/api/preferences",
          ...idsOf("persons").flatMap((p) => [`/api/persons/${p}`, `/api/tree?id=${p}`, `/api/tree/kinship?a=${f.jean}&b=${p}`, `/api/tree/timeline?id=${p}`, `/api/timeline?person=${p}`, `/api/story?id=${p}`, `/api/entourage?personId=${p}`, `/api/census?personId=${p}`, `/api/places/journey?id=${p}`]),
          ...idsOf("sources").flatMap((id) => [`/api/sources/${id}`, `/api/sources/${id}/named`]),
          ...idsOf("places").map((id) => `/api/places/${id}/events`),
        ];
        for (const url of urls) expect((await b.request("GET", url)).response.body, `${kind} ${all} ${url}`).not.toMatch(/guy|lointain/i);
        const shown = (await b.request("GET", "/api/sources")).json as { id: string; title: string }[];
        expect(shown.find((s) => s.id === sourceId)?.title).toBe("Recensement - DEDANS Jean");
        // Sous un autre nom, l'image s'ouvre toujours.
        expect((await b.request("GET", `/api/media/${mediaId}/file`)).status).toBe(200);
      }
    }
    // Un éditeur limité qui enregistre l'acte avec le titre qu'il voit ne change pas celui de l'arbre.
    const b = await account("editor", maternal());
    const seen = (await b.request("GET", `/api/sources/${manual}`)).json.title;
    expect(seen).not.toMatch(/guy/i);
    expect((await b.request("PATCH", `/api/sources/${manual}`, { title: seen, titleAuto: false, transcription: "Relu" })).status).toBe(200);
    expect(titleOf(manual)).toBe("Liste de Guy");
    expect((await b.request("PATCH", `/api/sources/${sourceId}`, { title: "Recensement - DEDANS Jean", titleAuto: true, transcription: "Relu" })).status).toBe(200);
    expect(titleOf(sourceId)).toBe(real);
  }, 30_000);

  it("un lecteur et un lien de partage gardent en plus leurs réglages", async () => {
    const link = await post("/api/accounts/links", { label: "Cousins", days: 7, shows: { living: false }, ...maternal() });
    const b = browser(t.app);
    expect((await b.request("POST", "/api/auth/link", { token: link.token })).status).toBe(200);
    const seen = await seenBy(b);
    expect(seen).toContain(f.jean);
    expect(seen).not.toContain(f.guy);
    expect((await b.request("PATCH", `/api/persons/${f.jean}`, { occupation: "x" })).status).toBe(403);
  });

  it("personne de départ supprimée : plus rien n'est montré ; fusionnée : la branche suit", async () => {
    const b = await account("editor", { branch: { personId: f.tom, kind: "ancestors" } });
    const twin = await relative(f.luc, "child", "Thomas", "Dedans", "M", { familyId: f.lucFamily });
    const merged = await owner.request("POST", `/api/persons/${twin.personId}/merge/${f.tom}`, { confirm: true, choices: { "name:given": "a", "name": "a" } });
    expect(merged.json).toMatchObject({ kept: twin.personId });
    expect(await seenBy(b)).toContain(twin.personId);
    expect((await owner.request("DELETE", `/api/persons/${twin.personId}`)).status).toBe(200);
    expect(await seenBy(b)).toEqual([]);
    expect((await owner.request("GET", "/api/accounts")).json.find((a: { id: string }) => a.id === b.id).branch.personName).toBeNull();
    expect((await b.request("POST", "/api/events", { personId: f.jean, type: "OCCU", label: "x" })).status).toBe(403);
  });
});

describe("ce qu'on modifie", () => {
  it("dans la branche : fiches, événements, enfants, sources et images", async () => {
    const b = await account("editor", maternal());
    const ok = async (method: "POST" | "PATCH" | "DELETE" | "PUT", url: string, body?: object) => {
      const r = await b.request(method, url, body);
      expect(r.status, `${method} ${url} ${JSON.stringify(r.json)}`).toBe(200);
      return r.json;
    };
    await ok("PATCH", `/api/persons/${f.jean}`, { given: "Jean Baptiste", occupation: "Tonnelier" });
    const death = await ok("POST", "/api/events", { personId: f.jean, type: "DEAT", date: "1901", placeName: "Village Nouveau" });
    const cited = await ok("POST", "/api/citations", { eventId: death.id, newSource: { title: "Acte", kind: "civil", newRepository: { name: "Archives fictives" } } });
    const image = await ok("POST", `/api/sources/${cited.sourceId}/images`, { data: PNG, fileName: "a.png" });
    await ok("POST", `/api/media/${image.mediaId}/remove`, {});
    const child = await ok("POST", `/api/persons/${f.luc}/relatives`, { relation: "child", familyId: f.lucFamily, newPerson: { given: "Lise", surname: "Dedans", sex: "F" } });
    expect(await seenBy(b)).toContain(child.personId);
    await ok("POST", `/api/persons/${child.personId}/relatives`, { relation: "partner", newPerson: { given: "Max", surname: "Nouveau", sex: "M" } });
    await ok("POST", `/api/persons/${f.rose}/relatives`, { relation: "father", newPerson: { given: "Ange", surname: "Dedanse", sex: "M" } });
    await ok("POST", "/api/notes", { personId: f.tom, text: "Une note" });
    const task = await ok("POST", "/api/research", { personId: f.tom, whereToSearch: "Registre" });
    await ok("DELETE", `/api/research/${task.id}`, {});
    await ok("PUT", `/api/persons/${f.jean}/portrait`, { data: PNG, fileName: "p.png" });
    await ok("DELETE", `/api/persons/${f.tom}`, {});
    // Le propriétaire voit qui a fait quoi.
    const history = (await owner.request("GET", "/api/revisions?user=aide")).json.revisions as unknown[];
    expect(history.length).toBeGreaterThan(8);
  });

  it("rien hors de la branche, même en connaissant les identifiants", async () => {
    const b = await account("editor", maternal());
    const before = JSON.stringify((await owner.request("GET", "/api/persons")).json);
    const refused = async (method: "POST" | "PATCH" | "DELETE", url: string, body: object = {}) => {
      const r = await b.request(method, url, body);
      expect(r.status, `${method} ${url} ${JSON.stringify(r.json)}`).toBe(403);
    };
    await refused("PATCH", `/api/persons/${f.guy}`, { occupation: "x" });
    await refused("DELETE", `/api/persons/${f.guy}`);
    await refused("POST", "/api/events", { personId: f.guy, type: "OCCU", label: "x" });
    await refused("PATCH", `/api/events/${f.outside.eventId}`, { date: "1900" });
    await refused("PATCH", `/api/sources/${f.outside.sourceId}`, { title: "x" });
    await refused("POST", "/api/citations", { eventId: f.inside.eventId, sourceId: f.outside.sourceId });
    await refused("POST", `/api/sources/${f.inside.sourceId}/images/reuse`, { mediaId: f.outside.mediaId });
    await refused("POST", "/api/participants", { eventId: f.inside.eventId, personId: f.guy, role: "witness" });
    await refused("POST", `/api/persons/${f.jean}/relatives`, { relation: "father", personId: f.guy });
    // Le conjoint Paul est dans la branche, ses parents non : son couple parental n'est pas à toucher.
    await refused("POST", `/api/persons/${f.father}/relatives`, { relation: "mother", newPerson: { given: "Eve", surname: "X", sex: "F" } });
    await refused("POST", `/api/persons/${f.father}/relatives`, { relation: "sibling", newPerson: { given: "Eve", surname: "X", sex: "F" } });
    expect(JSON.stringify((await owner.request("GET", "/api/persons")).json)).toBe(before);
  });

  it("la branche ne s'ouvre pas en reliant deux personnes, et ne perd personne", async () => {
    const b = await account("editor", maternal());
    // Paul deviendrait un parent de Rose : ses propres parents entreraient dans la branche.
    const opened = await b.request("POST", `/api/persons/${f.rose}/relatives`, { relation: "mother", personId: f.father });
    expect(opened.status).toBe(403);
    expect(opened.json.error).toBe("branch_link");
    expect((await b.request("POST", `/api/families/${f.lucFamily}/unlink`, { personId: f.tom })).json.error).toBe("branch_link");
    expect((await b.request("DELETE", `/api/persons/${f.mother}`, {})).status).toBe(403);
    expect(await seenBy(b)).not.toContain(f.guy);
  });

  it("un acte qui sert aussi ailleurs peut se compléter, pas se supprimer", async () => {
    await post("/api/citations", { eventId: f.outside.eventId, sourceId: f.inside.sourceId });
    const b = await account("editor", maternal());
    expect((await b.request("PATCH", `/api/sources/${f.inside.sourceId}`, { transcription: "Relu" })).status).toBe(200);
    expect((await b.request("DELETE", `/api/sources/${f.inside.sourceId}`, {})).json.error).toBe("outside_branch");
    expect((await owner.request("GET", `/api/sources/${f.inside.sourceId}`)).status).toBe(200);
  });

  it("ni import, ni historique, ni lieux communs, ni réglages", async () => {
    const b = await account("editor", maternal());
    const place = (await owner.request("GET", "/api/places/index")).json;
    const placeId = (Array.isArray(place) ? place : place.places)[0].id as string;
    for (const [method, url] of [
      ["POST", "/api/gedcom/analyse"], ["POST", "/api/gedcom/import"], ["POST", "/api/persons"], ["PATCH", `/api/places/${placeId}`], ["DELETE", `/api/places/${placeId}`],
      ["POST", "/api/places/remove-unused"], ["POST", "/api/media/import/attach"], ["POST", "/api/media/delete"], ["POST", "/api/cleanup/delete"], ["POST", "/api/dictionaries/occupations/rename"],
      ["POST", "/api/research/purge"], ["POST", "/api/research/generate"], ["POST", "/api/sync/push"], ["POST", "/api/census"], ["POST", "/api/census/preview"], ["POST", "/api/census/suggest"], ["PUT", "/api/preferences"], ["POST", "/api/revisions/x/undo"], ["POST", `/api/persons/${f.jean}/merge/${f.luc}`],
    ] as const) {
      expect((await b.request(method, url, {})).status, url).toBe(403);
    }
  });
});

describe("l'IA d'un compte limité", () => {
  const withToken = (token: string) => async (method: "GET" | "POST", url: string, body?: object) => {
    const r = await t.app.inject({ method, url, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, payload: body ? JSON.stringify(body) : undefined });
    return { status: r.statusCode, json: r.json() };
  };
  const proposal = (path: string, body: object, more: object = {}) => ({ operation: "update_person", method: "PATCH", path, body, summary: "Résumé", reason: "Raison", ...more });

  it("demande l'accord du propriétaire, et s'arrête dès qu'il le retire", async () => {
    const b = await account("editor", maternal());
    expect((await b.request("POST", "/api/tokens", { name: "Claude", scope: "propose" })).status).toBe(403);
    expect((await owner.request("PATCH", `/api/accounts/${b.id}`, { ai: true })).status).toBe(200);
    const { token } = (await b.request("POST", "/api/tokens", { name: "Claude", scope: "propose" })).json;
    const ai = withToken(token);
    expect(((await ai("GET", "/api/persons")).json as { id: string }[]).map((p) => p.id)).not.toContain(f.guy);
    await owner.request("PATCH", `/api/accounts/${b.id}`, { ai: false });
    expect((await ai("GET", "/api/persons")).status).toBe(401);
  });

  it("ne lit et ne propose que dans la branche ; chacun décide de ses propositions", async () => {
    const b = await account("editor", { ...maternal(), ai: true });
    const ai = withToken((await b.request("POST", "/api/tokens", { name: "Claude", scope: "propose" })).json.token);
    const ownerAi = withToken((await owner.request("POST", "/api/tokens", { name: "Claude", scope: "propose" })).json.token);
    expect((await ai("POST", "/api/proposals", proposal(`/api/persons/${f.guy}`, { occupation: "x" }))).json.error).toBe("outside_branch");
    const mine = (await ai("POST", "/api/proposals", proposal(`/api/persons/${f.jean}`, { given: "Jeannot" }))).json.id as string;
    const theirs = (await ownerAi("POST", "/api/proposals", proposal(`/api/persons/${f.guy}`, { occupation: "Meunier" }))).json.id as string;

    expect(((await b.request("GET", "/api/proposals")).json as { id: string }[]).map((p) => p.id)).toEqual([mine]);
    expect(((await ai("GET", "/api/proposals")).json as { id: string }[]).map((p) => p.id)).toEqual([mine]);
    for (const action of ["accept", "reject", "preview"]) expect((await b.request("POST", `/api/proposals/${theirs}/${action}`, {})).status).toBe(404);

    const list = (await owner.request("GET", "/api/proposals")).json as { id: string; author: string | null }[];
    expect(list.find((p) => p.id === mine)!.author).toBe("Aide");
    expect(list.find((p) => p.id === theirs)!.author).toBeNull();

    const preview = await b.request("POST", `/api/proposals/${mine}/preview`, {});
    expect(preview.json).toMatchObject({ simulated: true, ok: true });
    expect((await b.request("POST", `/api/proposals/${mine}/accept`, {})).status).toBe(200);
    expect((await owner.request("GET", `/api/persons/${f.jean}`)).response.body).toContain("Jeannot");
  });
});

it("la limite se change et se retire ; elle se vérifie à l'enregistrement", async () => {
  const b = await account("editor", {});
  expect(await seenBy(b)).toContain(f.guy);
  const patch = (branch: unknown) => owner.request("PATCH", `/api/accounts/${b.id}`, { branch });
  expect((await patch({ personId: "inconnu", kind: "family" })).status).toBe(400);
  expect((await patch({ personId: f.mother, kind: "tout" })).status).toBe(400);
  expect((await patch({ personId: f.mother, kind: "ancestors" })).status).toBe(200);
  expect(await seenBy(b)).not.toContain(f.guy);
  expect((await patch(null)).status).toBe(200);
  expect(await seenBy(b)).toContain(f.guy);
});
