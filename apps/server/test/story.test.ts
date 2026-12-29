// Récit de famille : ce qui est écrit vient de l'arbre, avec ses sources, et
// rien des personnes vivantes n'y paraît sans l'avoir demandé. Famille fictive.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Story } from "../src/story/story.ts";
import { ofName, whenText, type Run } from "../src/story/phrases.ts";
import { browser, testServer } from "./helpers.ts";

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let ids: Awaited<ReturnType<typeof family>>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" });
  ids = await family();
});
afterEach(async () => t.close());

const post = async (url: string, body: object) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};

/**
 * Lucie EXEMPLE (vivante), fille de Paul (1920-1990) et d'Anne DUPONT ; Paul, fils de Guy EXEMPLE,
 * laboureur, et de Rose MARTIN ; Guy et Rose ont aussi eu Zoé, morte à trois mois.
 */
async function family() {
  const event = async (owner: object, type: string, date: string, place: string | null, title: string | null, more: object = {}, source?: string) => {
    const id = (await post("/api/events", { ...owner, type, date, ...(place ? { placeName: place } : {}), ...more })).id as string;
    if (source) await post("/api/citations", { eventId: id, sourceId: source });
    else if (title) await post("/api/citations", { eventId: id, newSource: { title, kind: "civil", callNumber: "3E 1234", view: "12" } });
    return id;
  };
  const sourceOf = async (eventId: string) => t.store.db.prepare("SELECT source_id AS s FROM citations WHERE event_id = ?").get(eventId)!.s as string;
  const relative = async (id: string, relation: string, given: string, surname: string, sex: string, more: object = {}) =>
    (await post(`/api/persons/${id}/relatives`, { relation, newPerson: { given, surname, sex }, ...more })) as { personId: string; familyId: string };
  const lucie = (await post("/api/persons", { given: "Lucie", surname: "Exemple", sex: "F" })).id as string;
  const paul = await relative(lucie, "father", "Paul", "Exemple", "M");
  const anne = await relative(lucie, "mother", "Anne", "Dupont", "F");
  const guy = await relative(paul.personId, "father", "Guy", "Exemple", "M");
  const rose = await relative(paul.personId, "mother", "Rose", "Martin", "F");
  const zoe = await relative(guy.personId, "child", "Zoé", "Exemple", "F", { familyId: guy.familyId });
  await event({ personId: lucie }, "BIRT", "4 mai 1980", "Lyon", "Naissance de Lucie");
  const act = await event({ personId: paul.personId }, "BIRT", "12 mars 1920", "Vienne", "Naissance de Paul");
  await event({ personId: paul.personId }, "DEAT", "1990", "Lyon", null);
  await event({ personId: anne.personId }, "DEAT", "2001", null, null);
  await event({ personId: guy.personId }, "BIRT", "vers 1890", null, null);
  await event({ personId: guy.personId }, "OCCU", "1920", "Vienne", null, { label: "Laboureur" }, await sourceOf(act));
  await event({ personId: guy.personId }, "DEAT", "3 mai 1930", "Vienne", "Décès de Guy", { notes: "Tombé d'une échelle (fictif)." });
  await event({ personId: rose.personId }, "DEAT", "1 février 1950", "Vienne", null);
  await event({ familyId: guy.familyId }, "MARR", "13 juin 1914", "Vienne", "Mariage de Guy et Rose", { wifeAge: "20" });
  await event({ personId: zoe.personId }, "BIRT", "1 janvier 1916", "Vienne", null);
  await event({ personId: zoe.personId }, "DEAT", "2 avril 1916", "Vienne", null);
  return { lucie, paul: paul.personId, anne: anne.personId, guy: guy.personId, rose: rose.personId, zoe: zoe.personId };
}

const anneFamily = () => t.store.db.prepare("SELECT id FROM families WHERE ? IN (partner1_id, partner2_id)").get(ids.anne)!.id as string;

const story = async (query: string, who = owner) => {
  const r = await who.request("GET", `/api/story?${query}`);
  expect(r.status, JSON.stringify(r.json)).toBe(200);
  return r.json as Story;
};
const text = (runs: Run[]) => runs.map((r) => (typeof r === "string" ? r : "person" in r ? r.text : "source" in r ? `[${r.source}]` : "°")).join("");
const of = (s: Story, id: string) => s.chapters.flatMap((c) => c.sections).find((x) => x.personId === id)!.paragraphs.map((p) => text(p.runs).trim()).join("\n");

describe("récit de famille", () => {
  it("raconte les ancêtres, chaque fait avec sa source ou sa marque", async () => {
    const s = await story(`personId=${ids.lucie}&scope=ancestors&generations=4&questions=1`);
    if (process.env.SHOW) console.log(JSON.stringify(s, null, 1), [ids.paul, ids.anne, ids.guy, ids.rose].map((i) => of(s, i)).join("\n\n"));
    // Lucie est tenue pour vivante : ni son nom, ni sa naissance, nulle part.
    expect(s.title).toBe("Histoire familiale");
    expect(JSON.stringify(s)).not.toContain("Lucie");
    expect(s.chapters.map((c) => c.title)).toEqual(["Les parents", "Les grands-parents"]);
    expect(s.chapters.flatMap((c) => c.sections.map((x) => x.number))).toEqual(["2", "3", "4", "5"]);
    const paul = of(s, ids.paul);
    expect(paul).toContain("Paul EXEMPLE naît le 12 mars 1920 à Vienne, fils de Guy EXEMPLE et de Rose MARTIN[1].");
    expect(paul).toContain("Il est le dernier d'une fratrie de deux enfants connus.");
    expect(paul).toContain("Il a 10 ans quand meurt son père le 3 mai 1930.");
    expect(paul).toContain("Paul EXEMPLE meurt en 1990 à Lyon, à 69 ou 70 ans°.");
    // L'enfant masqué ne devient pas « aucun enfant », et n'est pas compté.
    expect(paul).not.toContain("enfants connus naissent");
    const guy = of(s, ids.guy);
    expect(guy).toContain("Guy EXEMPLE naît vers 1890°.");
    expect(guy).toContain("Il est laboureur (en 1920 à Vienne)[1].");
    expect(guy).toContain("Il épouse Rose MARTIN le 13 juin 1914 à Vienne");
    expect(guy).toContain("Deux enfants connus naissent de cette union :");
    expect(guy).toContain("Zoé EXEMPLE (1916 – 1916), morte à 3 mois");
    expect(guy.indexOf("Zoé")).toBeLessThan(guy.indexOf("Paul EXEMPLE ("));
    expect(guy).not.toContain("échelle");
    expect(of(s, ids.anne)).toContain("naissance d'Anne DUPONT");
    // Le mariage n'est raconté en entier qu'une fois.
    expect(of(s, ids.rose)).toContain("Leur union et leurs enfants sont racontés avec Guy.");
    expect(s.sources[0]).toMatchObject({ number: 1, text: "Acte de naissance - EXEMPLE Paul, 3E 1234, vue 12" });
    expect(s.places.map((p) => p.name)).toEqual(["Lyon", "Vienne"]);
    expect(s.people.find((p) => p.name === "EXEMPLE Zoé")!.sections.map((x) => x.number)).toEqual(["4"]);
    expect(s.questions.find((q) => q.personId === ids.rose)!.items).toEqual(["Sa naissance : quand et où ?", "Qui sont ses parents ?", "Son acte de décès est à trouver."]);
  });

  it("suit la partie de l'arbre choisie", async () => {
    const people = async (q: string) => (await story(q)).chapters.flatMap((c) => c.sections.map((x) => `${x.number} ${x.name}`));
    expect(await people(`personId=${ids.lucie}&scope=ancestors&generations=2&living=1`)).toEqual(["1 Lucie EXEMPLE", "2 Paul EXEMPLE", "3 Anne DUPONT"]);
    expect(await people(`personId=${ids.lucie}&scope=paternal&generations=9&living=1`)).toEqual(["1 Lucie EXEMPLE", "2 Paul EXEMPLE", "4 Guy EXEMPLE", "5 Rose MARTIN"]);
    expect(await people(`personId=${ids.lucie}&scope=maternal&generations=9&living=1`)).toEqual(["1 Lucie EXEMPLE", "3 Anne DUPONT"]);
    const down = await people(`personId=${ids.guy}&scope=descendants&generations=9&living=1`);
    expect(down).toHaveLength(4);
    expect(down.at(-1)).toMatch(/^1\.\d\.1 Lucie EXEMPLE$/);
    const alone = await story(`personId=${ids.guy}&scope=person&notes=1`);
    expect(alone.title).toBe("La vie de Guy EXEMPLE");
    expect(of(alone, ids.guy)).toContain("Tombé d'une échelle (fictif).");
    const zoe = of(await story(`personId=${ids.zoe}&scope=person`), ids.zoe);
    expect(zoe).toContain("fille de Guy EXEMPLE et de Rose MARTIN");
    // Les parents du conjoint suivent son nom, pas le lieu du mariage.
    await post("/api/events", { familyId: anneFamily(), type: "MARR", date: "2 mai 1945", placeName: "Lyon" });
    expect(of(await story(`personId=${ids.anne}&scope=person`), ids.anne)).toContain("Elle épouse Paul EXEMPLE, fils de Guy EXEMPLE et de Rose MARTIN, le 2 mai 1945 à Lyon°.");
    expect(alone.questions).toEqual([]);
  });

  it("raconte les parents, la fratrie et leurs enfants", async () => {
    // Un demi-frère de Paul, côté père : il n'est pas de la fratrie.
    const luc = await post(`/api/persons/${ids.guy}/relatives`, { relation: "child", newPerson: { given: "Luc", surname: "Exemple", sex: "M" } });
    expect(luc.familyId).not.toBe(undefined);
    const s = await story(`personId=${ids.paul}&scope=siblings&living=1&questions=1`);
    expect(s.title).toBe("La famille de Paul EXEMPLE");
    expect(s.chapters.map((c) => [c.title, ...c.sections.map((x) => `${x.number} ${x.name}`)])).toEqual([
      ["Les parents", "I Guy EXEMPLE", "II Rose MARTIN"],
      ["La fratrie", "1 Zoé EXEMPLE", "2 Paul EXEMPLE"],
      ["Leurs enfants", "2.1 Lucie EXEMPLE"],
    ]);
    // Le demi-frère est nommé avec le père.
    expect(of(s, ids.guy)).toContain("Luc EXEMPLE");
    // Sans la case, la nièce vivante disparaît, et son nom avec elle.
    expect(JSON.stringify(await story(`personId=${ids.zoe}&scope=siblings`))).not.toContain("Lucie");
    // Personne sans parents connus : elle et ses enfants.
    expect((await story(`personId=${ids.anne}&scope=siblings&living=1`)).chapters.flatMap((c) => c.sections.map((x) => x.number))).toEqual(["1", "1.1"]);
  });

  it("s'écrit en anglais", async () => {
    const s = await story(`personId=${ids.paul}&scope=ancestors&generations=2&lang=en`);
    expect(s.title).toBe("The ancestors of Paul EXEMPLE");
    expect(of(s, ids.paul)).toContain("Paul EXEMPLE is born on 12 March 1920 in Vienne, son of Guy EXEMPLE and Rose MARTIN[1].");
    expect(of(s, ids.guy)).toContain("He marries Rose MARTIN on 13 June 1914 in Vienne[2].");
  });

  it("ne donne à un lecteur que ce qu'il voit déjà, même s'il demande plus", async () => {
    const made = await post("/api/accounts", { username: "lecteur", displayName: "Lecteur", role: "reader" });
    const reader = browser(t.app);
    await reader.request("POST", "/api/auth/login", { username: "lecteur", password: made.password });
    await reader.request("POST", "/api/auth/password", { currentPassword: made.password, newPassword: "tortue violon marmite" });
    expect((await reader.request("GET", `/api/story?personId=${ids.lucie}&living=1&private=1`)).status).toBe(404);
    const s = await story(`personId=${ids.paul}&scope=descendants&living=1&private=1`, reader);
    expect(JSON.stringify(s)).not.toContain("Lucie");
    expect((await owner.request("GET", `/api/story?personId=${ids.paul}&scope=tout`)).status).toBe(400);
  });

  it("écrit les dates et les noms comme dans une phrase", () => {
    const fr = (d: string) => whenText("fr", d);
    expect(["12 MAR 1825", "MAR 1825", "1825", "ABT 1825", "CAL 1825", "BEF 3 MAY 1850", "BET 1 JAN 1850 AND 3 MAY 1850", "FROM 3 MAY 1850 TO 5 JUN 1851"].map(fr)).toEqual([
      "le 12 mars 1825", "en mars 1825", "en 1825", "vers 1825", "vers 1825", "avant le 3 mai 1850", "entre le 1er janvier 1850 et le 3 mai 1850", "du 3 mai 1850 au 5 juin 1851",
    ]);
    expect(fr("@#DFRENCH R@ 13 FRIM 2")).toBe("le 13 frimaire an II (3 décembre 1793)");
    expect(whenText("en", "EST 1825")).toBe("about 1825");
    expect([ofName("Anne"), ofName("Jean")]).toEqual(["d'", "de "]);
  });
});
