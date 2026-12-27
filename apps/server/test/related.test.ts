// Couples apparentés, consanguinité, croisements et naissances multiples. Familles fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { coupleKinshipName, dyadicFraction, multipleBirthName } from "@stemma84/core";
import { insertRow, updateRow } from "../src/tree/write.ts";
import { relations } from "../src/persons/related.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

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

const db = () => t.store.db;
const get = async (url: string) => (await b.request("GET", url)).json;
function person(given: string, surname: string, sex = "M", birth?: string, death?: string): string {
  const id = insertRow(db(), "persons", { sex });
  insertRow(db(), "person_names", { person_id: id, position: 0, given, surname, kind: "birth" });
  for (const [type, date] of [["BIRT", birth], ["DEAT", death]] as const)
    if (date) insertRow(db(), "events", { person_id: id, type, date_gedcom: date, date_sort: /\d{4}$/.exec(date)![0] + "-00-00" });
  return id;
}
function family(father: string | null, mother: string | null, children: string[] = [], relation = "biological"): string {
  const id = insertRow(db(), "families", { partner1_id: father, partner2_id: mother, kind: "married" });
  children.forEach((c, position) => insertRow(db(), "family_children", { family_id: id, child_id: c, relation, position }));
  return id;
}
/** Une lignée de n générations sous un couple : renvoie la dernière personne. */
function line(father: string, mother: string, n: number, name: string, lastSex: string): { id: string; first: string } {
  let current = "";
  let first = "";
  for (let i = 1; i <= n; i++) {
    const child = person(`${name}${i}`, "Dupont", i === n ? lastSex : "M");
    if (i === 1) {
      first = child;
      const f = db().prepare("SELECT id FROM families WHERE partner1_id = ? AND partner2_id = ?").get(father, mother);
      if (f) insertRow(db(), "family_children", { family_id: String(f.id), child_id: child, relation: "biological", position: 9 });
      else family(father, mother, [child]);
    } else family(current, null, [child]);
    current = child;
  }
  return { id: current, first };
}
const founders = () => [person("Pierre", "Dupont"), person("Anne", "Exemple", "F")] as const;

describe("couples apparentés", () => {
  it.each([
    [3, 6, "1/64", "cousins issus de germains"],
    [5, 10, "1/1024", "cousins éloignés"],
    [2, 4, "1/16", "cousins germains"],
  ])("compte les degrés et le coefficient à %i générations", async (n, civil, fraction, name) => {
    const [p, m] = founders();
    const a = line(p, m, n, "Jean", "M");
    const c = line(p, m, n, "Louise", "F");
    const f = family(a.id, c.id, [person("Hugo", "Dupont")]);
    const { couples, people } = await get("/api/related/couples");
    expect(couples).toHaveLength(1);
    expect(couples[0]).toMatchObject({ familyId: f, up: n, down: n, civil, canonical: n, canonicalOther: null, coefficientText: fraction, kinship: name, half: false, children: 1 });
    expect(couples[0].links).toHaveLength(1);
    expect(couples[0].links[0].ancestors).toEqual([p, m]);
    expect(couples[0].links[0].pathA[0]).toBe(a.first);
    expect(people[p].given).toBe("Pierre");
    // Mariés ou non, la parenté par le sang reste ce que donne get_kinship.
    expect(await get(`/api/tree/kinship?a=${a.id}&b=${c.id}`)).toMatchObject({ up: n, down: n });
    expect((await get(`/api/related/couples/${f}`)).couple.civil).toBe(civil);
    const marks = await get("/api/related/marks");
    expect(marks.couples).toEqual({ [f]: civil });
    expect(marks.relatedSpouses.sort()).toEqual([a.id, c.id].sort());
    expect(marks.fromRelated).toHaveLength(1);
  });

  it("précise l'autre branche quand elles sont inégales", async () => {
    const [p, m] = founders();
    const a = line(p, m, 2, "Jean", "M");
    const c = line(p, m, 3, "Louise", "F");
    family(a.id, c.id);
    const { couples } = await get("/api/related/couples");
    expect(couples[0]).toMatchObject({ civil: 5, canonical: 3, canonicalOther: 2, coefficientText: "1/32", kinship: "oncle et nièce à la mode de Bretagne" });
  });

  it("garde tous les chemins indépendants, sans recompter les ancêtres des ancêtres communs", async () => {
    // Doubles cousins germains : deux frères ont épousé deux sœurs.
    const [p1, m1] = founders();
    const [p2, m2] = [person("Paul", "Fictif"), person("Rose", "Martin", "F")];
    // Les parents de Pierre sont connus : ils ne doivent rien ajouter.
    family(person("Ancien", "Dupont"), person("Ancienne", "Martin", "F"), [p1]);
    const [x1, x2] = [person("Jean", "Dupont"), person("Louis", "Dupont")];
    const [y1, y2] = [person("Marie", "Fictif", "F"), person("Jeanne", "Fictif", "F")];
    family(p1, m1, [x1, x2]);
    family(p2, m2, [y1, y2]);
    const [a, c] = [person("Marc", "Dupont"), person("Claire", "Dupont", "F")];
    family(x1, y1, [a]);
    family(x2, y2, [c]);
    family(a, c);
    const { couples } = await get("/api/related/couples");
    expect(couples).toHaveLength(1);
    expect(couples[0].links).toHaveLength(2);
    expect(couples[0].coefficientText).toBe("1/8");
    // La somme des chemins est égale au calcul par récurrence.
    expect(couples[0].links.reduce((s: number, l: { share: number }) => s + l.share, 0)).toBeCloseTo(couples[0].coefficient, 12);
  });

  it("tient compte de la consanguinité de l'ancêtre commun", async () => {
    // L'ancêtre commun, Hugo, est lui-même né de cousins germains (F = 1/16).
    const [p, m] = founders();
    const [a, c] = [line(p, m, 2, "Jean", "M"), line(p, m, 2, "Louise", "F")];
    const hugo = person("Hugo", "Dupont");
    family(a.id, c.id, [hugo]);
    const [d, e] = [person("Demi", "Dupont"), person("Autre", "Dupont", "F")];
    family(hugo, person("Une", "Martin", "F"), [d]);
    family(hugo, person("Deux", "Martin", "F"), [e]);
    const f = family(d, e);
    const { couple } = await get(`/api/related/couples/${f}`);
    expect(couple).toMatchObject({ half: true, civil: 2, kinship: "demi-frère et demi-sœur" });
    expect(couple.coefficient).toBeCloseTo((1 / 8) * (1 + 1 / 16), 12);
  });

  it("ne signale ni un même nom sans lien connu, ni un lien d'adoption", async () => {
    family(person("Pierre", "Fictif"), person("Madeleine", "Fictif", "F"));
    const [p, m] = founders();
    const [a, c] = [person("Jean", "Dupont"), person("Louise", "Dupont", "F")];
    const f = family(p, m, [a]);
    insertRow(db(), "family_children", { family_id: f, child_id: c, relation: "adopted", position: 1 });
    family(a, c);
    expect((await get("/api/related/couples")).couples).toEqual([]);
  });

  it("résiste à une boucle de filiation", async () => {
    const [a, c, d] = [person("Jean", "Dupont"), person("Louis", "Dupont"), person("Marc", "Dupont")];
    family(a, null, [c]);
    family(c, null, [d]);
    family(d, null, [a]);
    family(a, person("Rose", "Martin", "F"));
    expect((await b.request("GET", "/api/related/couples")).status).toBe(200);
    expect((await b.request("GET", "/api/related/marks")).status).toBe(200);
    expect(relations(db()).graph.loops).toHaveLength(1);
  });

  it("ne recalcule que ce qu'une modification touche, comme un calcul neuf", async () => {
    const [p, m] = founders();
    const a = line(p, m, 3, "Jean", "M");
    const c = line(p, m, 2, "Louise", "F");
    family(a.id, c.id);
    for (let i = 0; i < 10; i++) family(person(`X${i}`, "Exemple"), person(`Y${i}`, "Martin", "F"));
    const rel = relations(db());
    expect(relations(db())).toBe(rel);
    expect(rel.recomputed).toBeGreaterThan(10);
    // Un prénom : rien à refaire.
    updateRow(db(), "person_names", String(db().prepare("SELECT id FROM person_names WHERE person_id = ?").get(p)!.id), { given: "Pierrot" });
    expect(relations(db()).recomputed).toBe(0);
    // Des parents pour Pierre, déjà ancêtre commun : le coefficient ne change pas, mais ses descendants sont revus.
    const parents = family(person("Vieux", "Dupont"), person("Vieille", "Martin", "F"), [p]);
    expect(relations(db()).recomputed).toBeLessThan(8);
    expect([...relations(db()).couples.values()][0]!.coefficient).toBe(1 / 32);
    // Les grands-parents se révèlent frère et sœur de sang : tout suit.
    insertRow(db(), "family_children", { family_id: parents, child_id: m, relation: "biological", position: 1 });
    const updated = [...relations(db()).couples.values()].map((x) => [x.familyId, x.coefficient]).sort();
    const { Relations } = await import("../src/persons/related.ts");
    expect([...new Relations(db()).couples.values()].map((x) => [x.familyId, x.coefficient]).sort()).toEqual(updated);
    expect(updated).toHaveLength(2);
  });
});

describe("croisements entre les branches de l'individu principal", () => {
  it("signale un oncle paternel marié à une cousine de la branche maternelle", async () => {
    // Côté père : Pierre et Anne ont Jean (le père) et Max (l'oncle).
    const [p, m] = founders();
    const [father, uncle] = [person("Jean", "Dupont"), person("Marc", "Dupont")];
    family(p, m, [father, uncle]);
    // Côté mère : la grand-mère, Rose, a une cousine germaine, Lise.
    const [g1, g2] = [person("Aîné", "Fictif"), person("Aînée", "Martin", "F")];
    const [h1, h2] = [person("Paul", "Fictif"), person("Luc", "Fictif")];
    family(g1, g2, [h1, h2]);
    const [rose, lise] = [person("Rose", "Fictif", "F"), person("Lise", "Fictif", "F")];
    family(h1, null, [rose]);
    family(h2, null, [lise]);
    const mother = person("Claire", "Exemple", "F");
    family(person("Yves", "Exemple"), rose, [mother]);
    const me = person("Hugo", "Dupont");
    family(father, mother, [me]);
    const union = family(uncle, lise, [person("Enfant", "Dupont")]);
    const { crossings, people } = await get(`/api/related/crossings?root=${me}`);
    expect(crossings).toHaveLength(1);
    expect(crossings[0]).toMatchObject({
      familyId: union,
      kinA: { up: 2, down: 1, branch: "father", kinship: "oncle" },
      kinB: { up: 4, down: 2, branch: "mother", via: rose, peer: rose, kinship: "cousine germaine de la grand-mère" },
    });
    expect(people[rose].given).toBe("Rose");
    // Pas un couple apparenté ; et vu d'une personne sans lien, aucun croisement.
    expect((await get("/api/related/couples")).couples).toEqual([]);
    expect((await get(`/api/related/crossings?root=${lise}`)).crossings).toEqual([]);
  });
});

describe("naissances multiples", () => {
  const births = async () => (await get("/api/related/births")).births as { status: string; members: string[]; name: string; detected: boolean }[];

  it("détecte des jumeaux d'après des dates complètes, à un jour près", async () => {
    const parents = [person("Pierre", "Dupont"), person("Anne", "Exemple", "F")] as const;
    const twins = [person("Marie Françoise", "Dupont", "F", "2 MAR 1823"), person("François", "Dupont", "M", "2 MAR 1823")];
    const night = [person("Rose", "Dupont", "F", "31 DEC 1825", "1 JAN 1826"), person("Lise", "Dupont", "F", "1 JAN 1826", "3 MAY 1890")];
    family(...parents, [
      ...twins,
      ...night,
      // Approximatif, année seule, doublon probable, deux jours d'écart : ignorés.
      person("Jean", "Dupont", "M", "ABT 1830"), person("Paul", "Dupont", "M", "ABT 1830"),
      person("Luc", "Dupont", "M", "1831"), person("Marc", "Dupont", "M", "1831"),
      person("Louis", "Dupont", "M", "4 MAY 1833"), person("louis", "Dupont", "M", "4 MAY 1833"),
      person("Yves", "Dupont", "M", "1 MAY 1835"), person("Hugo", "Dupont", "M", "3 MAY 1835"),
    ]);
    // Mêmes dates, autres parents.
    family(person("Autre", "Martin"), null, [person("Rémi", "Martin", "M", "2 MAR 1823")]);
    const list = await births();
    expect(list.map((x) => [...x.members].sort())).toEqual([[...twins].sort(), [...night].sort()]);
    expect(list.map((x) => x.name)).toEqual(["jumeaux", "jumelles"]);
    const { stats } = await get("/api/related/births");
    expect(stats).toMatchObject({ births: 2, deliveries: 11, sexes: { boys: 0, girls: 1, mixed: 1, unknown: 0 }, survival: { known: 2, survived: 1, children: 4 }, families: [{ count: 2 }] });
    expect(stats.periods).toEqual([{ from: 1800, multiple: 2, deliveries: 11 }]);
  });

  it("se confirme, s'écarte, se saisit à la main et se remet à la détection", async () => {
    const twins = [person("Jean", "Dupont", "M", "2 MAR 1823"), person("Paul", "Dupont", "M", "3 MAR 1823")].sort();
    const undated = [person("Lise", "Dupont", "F", "1830"), person("Rose", "Dupont", "F"), person("Anne", "Dupont", "F")].sort();
    family(person("Pierre", "Dupont"), null, [...twins, ...undated]);
    const set = (members: string[], status: string) => b.request("POST", "/api/related/births", { members, status });
    expect((await set(twins, "dismissed")).status).toBe(200);
    expect(await births()).toMatchObject([{ status: "dismissed" }]);
    expect((await get("/api/related/marks")).births).toEqual([]);
    expect((await get("/api/related/births")).stats.births).toBe(0);
    await set(twins, "confirmed");
    expect(await births()).toMatchObject([{ status: "confirmed", detected: true }]);
    await set(twins, "detected");
    expect(await births()).toMatchObject([{ status: "detected" }]);
    await set(undated, "confirmed");
    expect((await births()).find((x) => x.members.length === 3)).toMatchObject({ status: "confirmed", detected: false, name: "triplées" });
    // L'historique garde la trace, et l'annulation la retire.
    const { revisions } = await get("/api/revisions");
    expect(revisions[0].subjects[0]).toMatchObject({ table: "multiple_births" });
    expect((await b.request("POST", `/api/revisions/${revisions[0].id}/undo`, {})).status).toBe(200);
    expect(await births()).toHaveLength(1);
    // Refusés : un seul enfant, ou des enfants d'autres parents.
    expect((await set([twins[0]!], "confirmed")).json.error).toBe("birth_members");
    expect((await set([twins[0]!, person("Autre", "Martin")], "confirmed")).json.error).toBe("birth_parents");
  });

  it("ne montre pas un jumeau caché à un lecteur", async () => {
    const recent = new Date().getFullYear() - 20;
    const [x, y, z] = [person("Jean", "Dupont", "M", `2 MAR ${recent}`), person("Paul", "Dupont", "M", `2 MAR ${recent}`), person("Luc", "Dupont", "M", `2 MAR ${recent}`, `9 MAR ${recent}`)];
    family(person("Pierre", "Dupont", "M", undefined, "2020"), null, [x, y, z]);
    await b.request("POST", "/api/related/births", { members: [x, y, z], status: "confirmed" });
    const { readerDatabase } = await import("../src/privacy/reader-view.ts");
    const { multipleBirths } = await import("../src/persons/births.ts");
    expect(multipleBirths(readerDatabase(db()))).toEqual([]);
    expect(multipleBirths(db())).toHaveLength(1);
  });
});

describe("tableau de bord et noms", () => {
  it("donne le taux d'implexe, au total et par génération", async () => {
    const [p, m] = founders();
    const [a, c] = [line(p, m, 2, "Jean", "M"), line(p, m, 2, "Louise", "F")];
    const me = person("Hugo", "Dupont");
    family(a.id, c.id, [me]);
    await b.request("PUT", "/api/preferences", { general: { rootPersonId: me } });
    const d = await get("/api/dashboard");
    // 2 parents, 2 grands-parents, 4 places pour 2 arrière-grands-parents.
    expect(d.ancestors.implex).toEqual({ found: 8, distinct: 6, rate: 0.25 });
    expect(d.ancestors.generations.map((g: { implex: number }) => g.implex)).toEqual([0, 0, 0.5]);
    expect(d.related).toMatchObject({ couples: 1, byCivilDegree: [{ degree: 4, count: 1 }], crossings: 0, multipleBirths: { births: 0 } });
    expect((await get("/api/related/marks")).repeats).toEqual({ [p]: 2, [m]: 2 });
  });

  it("nomme les liens en français et en anglais", () => {
    expect(coupleKinshipName(1, 2, false, "M")).toBe("oncle et nièce");
    expect(coupleKinshipName(2, 1, false, "F")).toBe("tante et neveu");
    expect(coupleKinshipName(4, 6, false, "M")).toBe("cousins éloignés, à 2 générations d'écart");
    expect(coupleKinshipName(3, 3, false, "M", "en")).toBe("second cousins");
    expect(coupleKinshipName(3, 4, false, "M", "en")).toBe("second cousins once removed");
    expect(dyadicFraction(3 / 64)).toBe("3/64");
    expect(multipleBirthName(["M", "F", "F"])).toBe("triplés");
    expect(multipleBirthName(["F", "F"], "en")).toBe("twins");
  });
});
