// Variantes des noms de famille et recherche dans le texte des actes. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" });
});
afterEach(async () => t.close());

const person = async (given: string, surname: string, sex = "M", more: Record<string, unknown> = {}) => (await owner.request("POST", "/api/persons", { given, surname, sex, ...more })).json.id as string;
const event = async (body: Record<string, unknown>) => (await owner.request("POST", "/api/events", body)).json.id as string;
const names = async () => (await owner.request("GET", "/api/dictionaries/surnames")).json as { surnames: { name: string; persons: number; variants: string[] }[]; suggestions: { a: string; b: string; likeness: string }[] };
const link = (a: string, b: string, same = true) => owner.request("POST", "/api/dictionaries/surnames/link", { a, b, same });
const variantsOf = async (name: string) => (await names()).surnames.find((s) => s.name === name)!.variants.sort();

describe("variantes des noms de famille", () => {
  it("propose les noms qui se ressemblent, une seule fois, et garde la réponse", async () => {
    await person("Jean", "DUPONT");
    await person("Louis", "DUPONT");
    await person("Paul", "DUPOND");
    await person("Anne", "MARTIN", "F");
    expect((await names()).suggestions).toEqual([{ a: "DUPONT", b: "DUPOND", personsA: 2, personsB: 1, likeness: "sound" }]);
    expect((await link("DUPONT", "DUPOND", false)).status).toBe(200);
    expect((await names()).suggestions).toEqual([]);
    // Changer d'avis : le refus s'efface.
    expect((await link("DUPOND", "Dupont")).status).toBe(200);
    expect(await variantsOf("DUPONT")).toEqual(["DUPOND"]);
    // DUPON ressemble aux deux : une seule question. X1 et X2 ne sont pas des noms.
    for (const n of ["DUPON", "INCONNU1", "INCONNU2"]) await person("Luc", n);
    expect((await names()).suggestions).toEqual([expect.objectContaining({ a: "DUPONT", b: "DUPON" })]);
    expect((await link("DUPONT", "dupont")).status).toBe(400);
    expect((await link("DUPONT", "DUPOND", false)).status).toBe(400);
  });

  it("réunit les variantes de proche en proche, en retire une sans séparer les autres, et s'annule", async () => {
    for (const n of ["FABRE", "FAURE", "LEFEBVRE"]) await person("Jean", n);
    await link("FABRE", "FAURE");
    await link("FABRE", "LEFEBVRE");
    expect(await variantsOf("FAURE")).toEqual(["FABRE", "LEFEBVRE"]);
    expect((await owner.request("POST", "/api/dictionaries/surnames/separate", { name: "FABRE" })).status).toBe(200);
    expect(await variantsOf("FABRE")).toEqual([]);
    expect(await variantsOf("FAURE")).toEqual(["LEFEBVRE"]);
    const revision = (await owner.request("GET", "/api/revisions")).json;
    const last = (revision.revisions ?? revision.items ?? revision)[0];
    const undone = await owner.request("POST", `/api/revisions/${last.id}/undo`, {});
    expect(undone.status, JSON.stringify(undone.json)).toBe(200);
    expect(await variantsOf("FABRE")).toEqual(["FAURE", "LEFEBVRE"]);
  });

  it("sert à la liste des personnes et aux doublons", async () => {
    const a = await person("Jean", "FABRE");
    const b = await person("Jean", "FAURE");
    for (const personId of [a, b]) await event({ personId, type: "BIRT", date: "1820" });
    const duplicates = async () => JSON.stringify((await owner.request("GET", "/api/checks")).json).includes("possible_duplicate");
    expect(await duplicates()).toBe(false);
    await link("FABRE", "FAURE");
    expect(await duplicates()).toBe(true);
    expect((await owner.request("GET", "/api/persons")).json.map((p: { variants?: string[] }) => p.variants)).toEqual([["FAURE"], ["FABRE"]]);
  });

  it("signale un témoin du même nom sans lien, dès un seul acte", async () => {
    const jean = await person("Jean", "FABRE");
    const child = (await owner.request("POST", `/api/persons/${jean}/relatives`, { relation: "child", newPerson: { given: "Rose", surname: "FABRE", sex: "F" } })).json.personId;
    const birth = await event({ personId: child, type: "BIRT", date: "1850" });
    const witness = await person("Antoine", "FAURE");
    await owner.request("POST", "/api/participants", { eventId: birth, personId: witness, role: "witness" });
    expect((await owner.request("GET", "/api/entourage")).json.witnesses).toEqual([]);
    await link("FABRE", "FAURE");
    expect((await owner.request("GET", "/api/entourage")).json.witnesses).toEqual([expect.objectContaining({ sameName: true, linked: false, person: expect.objectContaining({ id: witness }) })]);
  });

  it("ne livre pas aux lecteurs le nom d'une personne cachée", async () => {
    const jean = await person("Jean", "FABRE");
    await event({ personId: jean, type: "BIRT", date: "1820" });
    await event({ personId: jean, type: "DEAT", date: "1880" });
    await person("Zoé", "FAURE", "F", { isPrivate: true });
    await link("FABRE", "FAURE");
    const { password } = (await owner.request("POST", "/api/accounts", { username: "cousine", displayName: "Cousine", role: "reader" })).json;
    const reader = browser(t.app);
    expect((await reader.request("POST", "/api/auth/login", { username: "cousine", password })).status).toBe(200);
    expect((await reader.request("POST", "/api/auth/password", { currentPassword: password, newPassword: "tortue violon marmite" })).status).toBe(200);
    const list = await reader.request("GET", "/api/persons");
    expect(list.json).toHaveLength(1);
    expect(JSON.stringify(list.json)).not.toContain("FAURE");
    expect((await reader.request("GET", "/api/dictionaries/surnames")).status).toBe(403);
    expect((await reader.request("POST", "/api/dictionaries/surnames/link", { a: "FABRE", b: "MARTIN", same: true })).status).toBe(403);
  });
});

describe("recherche dans le texte des actes", () => {
  const source = async (title: string, transcription: string | null, more: Record<string, unknown> = {}) => (await owner.request("POST", "/api/sources", { title, kind: "civil", transcription, ...more })).json.id as string;
  const search = async (q: string, near = false) => (await owner.request("GET", `/api/sources/search?q=${encodeURIComponent(q)}${near ? "&near=1" : ""}`)).json as { id: string; snippets: string[]; words: string[] }[];

  it("trouve mots, débuts de mots et suites de mots, sans accents, avec un extrait", async () => {
    const long = `${"Texte sans rapport. ".repeat(20)}Est comparu Élie DUPOND, laboureur, demeurant au Mas-Fictif. ${"Suite du texte. ".repeat(20)}`;
    const a = await source("Naissance fictive", long);
    const b = await source("Mariage fictif", null, { notes: "Le laboureur Dupont signe." });
    await source("Laboureur sans texte", null);
    const found = await search("elie");
    expect(found.map((h) => h.id)).toEqual([a]);
    expect(found[0]!.words).toEqual(["elie"]);
    expect(found[0]!.snippets).toHaveLength(1);
    expect(found[0]!.snippets[0]).toMatch(/^… .*Élie DUPOND, laboureur.* …$/);
    expect(found[0]!.snippets[0]!.length).toBeLessThan(180);
    expect((await search("labour")).map((h) => h.id)).toEqual([b, a]);
    expect(await search("pond")).toEqual([]);
    expect((await search('"demeurant au mas"')).map((h) => h.id)).toEqual([a]);
    expect(await search('"mas demeurant"')).toEqual([]);
    // Un mot peut être dans le titre, pourvu qu'un autre soit dans le texte.
    expect((await search("mariage laboureur")).map((h) => h.id)).toEqual([b]);
    expect(await search("mariage")).toEqual([]);
    expect(await search("  ")).toEqual([]);
  });

  it("accepte les orthographes proches sur demande, et toujours les variantes confirmées", async () => {
    const a = await source("Acte A", "Jean DUPONT");
    const b = await source("Acte B", "Jean DUPON");
    const c = await source("Acte C", "Jean LEFEBVRE");
    expect((await search("dupont")).map((h) => h.id)).toEqual([a]);
    expect((await search("dupont", true)).map((h) => h.id)).toEqual([a, b]);
    await link("FABRE", "LEFEBVRE");
    expect((await search("fabre")).map((h) => h.id)).toEqual([c]);
    // Un nom en plusieurs mots, sans guillemets ; les autres mots comptent toujours.
    const d = await source("Acte D", "Anne LEFEBURE, fileuse");
    await link("LE FEVRE", "LEFEBURE");
    for (const q of ["Le Fèvre", '"le fevre"', "anne le fevre", "le fevre fileuse"]) expect((await search(q)).map((h) => h.id), q).toEqual([d]);
    expect(await search("le fevre meunier")).toEqual([]);
  });
});
