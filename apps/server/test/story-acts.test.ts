// Récit de famille : presse, foyers recensés, actes notariés, témoins sans fiche, heure, jumeaux. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { timeText, type Run } from "../src/story/phrases.ts";
import type { Story } from "../src/story/story.ts";
import { browser, testServer } from "./helpers.ts";

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let ids: Record<"louis" | "marie" | "jules" | "anne", string>;
let familyId: string;
const post = async (url: string, body: object) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};
const PLACE = { placeName: "Villeneuve-Exemple", placeDepartment: "30" };
const event = async (owned: object, type: string, date: string, more: object = {}) => (await post("/api/events", { ...owned, type, date, ...PLACE, ...more })).id as string;
const story = async (query: string) => {
  const r = await owner.request("GET", `/api/story?${query}`);
  expect(r.status, JSON.stringify(r.json)).toBe(200);
  return r.json as Story;
};
const text = (runs: Run[]) => runs.map((r) => (typeof r === "string" ? r : "person" in r ? r.text : "source" in r ? `[${r.source}]` : "°")).join("");
const of = (s: Story, id: string) => s.chapters.flatMap((c) => c.sections).find((x) => x.personId === id)!.paragraphs.map((p) => text(p.runs).trim()).join("\n");
const couple = (more = "") => story(`personId=${ids.louis}&scope=descendants&generations=2${more}`);

beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await post("/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" });
  const louis = (await post("/api/persons", { given: "Louis", surname: "Dupont", sex: "M" })).id as string;
  const wife = await post(`/api/persons/${louis}/relatives`, { relation: "partner", newPerson: { given: "Marie", surname: "Lefèvre", sex: "F" } });
  familyId = t.store.db.prepare("SELECT id FROM families WHERE ? IN (partner1_id, partner2_id)").get(louis)!.id as string;
  const child = async (given: string, sex: string) => (await post(`/api/persons/${louis}/relatives`, { relation: "child", newPerson: { given, surname: "Dupont", sex }, familyId })).personId as string;
  ids = { louis, marie: wife.personId, jules: await child("Jules", "M"), anne: await child("Anne", "F") };
  await event({ personId: louis }, "BIRT", "1851");
  await event({ personId: ids.marie }, "BIRT", "1856");
  await event({ personId: ids.jules }, "BIRT", "3 mai 1880", { time: "04:30", notes: "Témoin : Jacques MARTIN, 45 ans, laboureur\nNé avant terme." });
  await event({ personId: ids.anne }, "BIRT", "3 mai 1880");
  await event({ personId: louis }, "DEAT", "2 mars 1899", { time: "12:00" });
});
afterEach(async () => t.close());

const household = async (date = "1891") => {
  const entry = {
    date,
    place: { ...PLACE, placeDetail: "Le Mas" },
    source: { new: { callNumber: "10 M 12", view: "4" } },
    members: [
      { key: "a", personId: ids.louis, given: "Louis", surname: "Dupont", sex: "M", relation: "chef", age: "40 ans" },
      { key: "b", personId: ids.marie, given: "Marie", surname: "Lefèvre", sex: "F", relation: "sa femme", age: "35 ans" },
      { key: "c", personId: ids.jules, given: "Jules", surname: "Dupont", sex: "M", relation: "leur fils", age: "11 ans" },
      { key: "d", given: "Rose", surname: "Martin", sex: "F", relation: "domestique", age: "18 ans" },
    ],
  };
  const { fingerprint } = await post("/api/census/preview", entry);
  await post("/api/census", { ...entry, fingerprint });
};
const article = async (personId: string, note: string | null) => {
  const r = await post("/api/citations", { personId, note, newSource: { title: "Avis de décès - Le Petit Exemple", kind: "press", document: "Le Petit Exemple", documentDate: "4 mars 1899", page: "3", articleGenre: "death", transcription: "On annonce la mort de M. Dupont." } });
  return r.sourceId as string;
};

describe("récit : les actes en plus des événements", () => {
  it("dit l'heure, les jumeaux et les témoins sans fiche", async () => {
    const s = await couple();
    const jules = of(s, ids.jules);
    expect(jules).toContain("Jules DUPONT naît le 3 mai 1880, à 4 h 30, à Villeneuve-Exemple (30), fils de Louis DUPONT");
    expect(jules).toContain("L'acte cite encore Jacques MARTIN, témoin, 45 ans, laboureur.");
    expect(jules).toContain("Il naît en même temps qu'Anne DUPONT.");
    expect(jules).not.toContain("avant terme");
    // Avec les notes, le témoin n'est pas répété.
    const noted = of(await couple("&notes=1"), ids.jules);
    expect(noted).toContain("Né avant terme.");
    expect(noted.match(/Jacques/g)).toHaveLength(1);
    expect(of(s, ids.louis)).toContain("le 2 mars 1899, à midi, à Villeneuve-Exemple");
    expect(["00:00", "16:05", "9:00", "", "x"].map((x) => timeText("fr", x))).toEqual(["à minuit", "à 16 h 05", "à 9 h", "", ""]);
    expect(timeText("en", "16:05")).toBe("at 16:05");
  });

  it("tait les témoins d'un acte récent, sauf si l'on demande les vivants", async () => {
    await event({ personId: ids.anne }, "DEAT", "5 juin 1965", { notes: "Déclarant : Paul NOUVEAU, 40 ans" });
    expect(JSON.stringify(await couple())).not.toContain("NOUVEAU");
    expect(of(await couple("&living=1"), ids.anne)).toContain("L'acte cite encore Paul NOUVEAU, déclarant, 40 ans.");
  });

  it("raconte le foyer recensé une fois, puis y renvoie", async () => {
    await household();
    const s = await couple();
    expect(of(s, ids.louis)).toMatch(/Le recensement le montre en 1891 à Villeneuve-Exemple \(30\) \(Le Mas\) avec Marie LEFÈVRE \(sa femme, 35 ans\), Jules DUPONT \(leur fils, 11 ans\) et Rose MARTIN \(domestique, 18 ans\)\[\d\]\./);
    expect(of(s, ids.jules)).toMatch(/Le recensement le montre en 1891 à Villeneuve-Exemple \(30\) \(Le Mas\), dans le foyer présenté avec Louis\[\d\]\./);
    // « sa femme », « leur fils » sont écrits par rapport au chef : jamais à côté d'un autre.
    const alone = of(await story(`personId=${ids.jules}&scope=person`), ids.jules);
    expect(alone).toContain("avec Louis DUPONT (chef de ménage, 40 ans), Marie LEFÈVRE (35 ans) et Rose MARTIN (domestique, 18 ans)");
    expect(of(await story(`personId=${ids.louis}&scope=person&lang=en`), ids.louis)).toContain("The census shows him in 1891 in Villeneuve-Exemple");
  });

  it("ne nomme pas une personne privée du foyer, mais dit qu'il manque quelqu'un", async () => {
    await household();
    await owner.request("PATCH", `/api/persons/${ids.jules}`, { isPrivate: true });
    const s = await couple();
    expect(JSON.stringify(s)).not.toContain("Jules");
    expect(of(s, ids.louis)).toContain("D'autres personnes de ce foyer ne sont pas présentées ici.");
  });

  it("ne réunit pas des inconnus d'une même page saisis fiche par fiche", async () => {
    const other = (await post("/api/persons", { given: "Zoé", surname: "Inconnue", sex: "F" })).id as string;
    await event({ personId: other }, "BIRT", "1850");
    const first = await event({ personId: ids.louis }, "CENS", "1886");
    const { sourceId } = await post("/api/citations", { eventId: first, newSource: { title: "Recensement 1886, page 4", kind: "census" } });
    for (const personId of [ids.marie, other]) await post("/api/citations", { eventId: await event({ personId }, "CENS", "1886"), sourceId });
    const louis = of(await couple(), ids.louis);
    expect(louis).toContain("en 1886 à Villeneuve-Exemple (30) avec Marie LEFÈVRE[");
    expect(louis).not.toContain("Zoé");
  });

  it("cite la presse, et ne reprend le texte de l'article qu'avec les notes", async () => {
    const sourceId = await article(ids.louis, "le défunt");
    await post("/api/citations", { personId: ids.marie, sourceId, note: "sa veuve" });
    const s = await couple();
    expect(of(s, ids.louis)).toMatch(/La presse le cite le 4 mars 1899 : avis de décès, Le Petit Exemple, page 3 \(« le défunt »\)\[\d\]\./);
    expect(JSON.stringify(s)).not.toContain("On annonce");
    expect(of(await couple("&notes=1"), ids.louis)).toContain("« On annonce la mort de M. Dupont. »");
    expect(of(await story(`personId=${ids.marie}&scope=person`), ids.marie)).toContain("La presse la cite");
    await owner.request("PATCH", `/api/sources/${sourceId}`, { isPrivate: true });
    expect(JSON.stringify(await couple())).not.toContain("Petit Exemple");
  });

  it("raconte un acte notarié : rôles, biens, total, une seule fois", async () => {
    const id = await event({ familyId }, "MARC", "1 juin 1878");
    const { sourceId } = await post("/api/citations", { eventId: id, newSource: { title: "Inventaire Dupont", kind: "notarial", documentDate: "10 avril 1899" } });
    await post(`/api/deeds/${sourceId}`, {
      type: "inventory",
      notary: "Me Modèle",
      notaryPlace: "Fablac",
      people: [
        { personId: ids.louis, name: "Louis Dupont", role: "deceased" },
        { personId: ids.jules, name: "Jules Dupont", role: "heir", relation: "fils", share: "la moitié" },
        { name: "Luc Voisin", role: "witness" },
      ],
      assets: [
        { kind: "land", description: "Un pré", location: "Les Combes", amount: "1 200 francs" },
        { kind: "debt", description: "Dû au meunier", amount: "200 francs" },
      ],
    });
    const s = await couple();
    const louis = of(s, ids.louis);
    expect(louis).toMatch(/Il figure le 10 avril 1899 dans un inventaire après décès, comme défunt \(notaire : Me Modèle, Fablac\)\[\d\]\./);
    expect(louis).toContain("L'acte nomme aussi Jules DUPONT (héritier ; fils ; part : la moitié) et Luc Voisin (témoin).");
    expect(louis).toContain("Biens et dettes que l'acte énumère : Un pré, Les Combes (1 200 francs) ; dette – Dû au meunier (200 francs). Total, dettes déduites : 1\u00a0000 francs.");
    expect(louis.indexOf("Louis DUPONT meurt")).toBeLessThan(louis.indexOf("Il figure"));
    expect(of(s, ids.jules)).toContain("comme héritier (fils ; part : la moitié)");
    expect(of(s, ids.jules)).toContain("Cet acte est détaillé avec Louis.");
  });
});
