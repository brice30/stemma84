// Impression de l'arbre : feuilles, découpe par branche, lisibilité, et données envoyées. Familles fictives.
import { describe, expect, it } from "vitest";
import { fitBlock, knownDepth, OVERLAP, planPrint, READABLE_PT, tilesOf, type PrintData, type PrintOptions, type PrintTexts, type Shape } from "../../web/src/tree/treePrint.ts";
import { browser, testServer } from "./helpers.ts";

/** Arbre complet sur `depth` générations : la personne n a pour parents 2n et 2n + 1. */
function fullTree(depth: number, known: (sosa: number) => boolean = () => true): PrintData {
  const tree: PrintData = { rootId: "1", mainId: null, people: {}, parents: {}, siblings: [], unions: [], descendants: {}, masked: {}, details: {} };
  const add = (n: number, g: number) => {
    tree.people[n] = { id: String(n), surname: `Nom${n}`, given: "Jean", sex: "M", birth: null, death: null, birthYear: null, deathYear: null, portraitId: null, hasParents: false };
    if (g === depth) return;
    const [f, m] = [2 * n, 2 * n + 1].map((x) => (known(x) ? String(x) : null)) as [string | null, string | null];
    if (f || m) tree.parents[n] = { familyId: `f${n}`, fatherId: f, motherId: m, marriage: null };
    if (f) add(2 * n, g + 1);
    if (m) add(2 * n + 1, g + 1);
  };
  add(1, 0);
  return tree;
}
const texts = (tree: PrintData): PrintTexts => ({
  person: (id) => ({ surname: tree.people[id]!.surname.toUpperCase(), given: tree.people[id]!.given, life: ["1800–1870"] }),
  branch: (name, sosa) => `Branche de ${name} (Sosa ${sosa})`,
  from: (n) => `suite ${n}`,
  sheet: (n, total) => `Feuille ${n}/${total}`,
  lineages: ["PP", "MP", "PM", "MM"],
  arrow: "renvois",
  footer: "Stemma84",
  measure: (text, bold) => text.length * (bold ? 0.62 : 0.55),
});
const OPTIONS: PrintOptions = { drawing: "fan", paper: "A3", landscape: true, total: 4, down: 1, split: false, perSheet: 0, span: 240, colours: true, sosa: false, legend: true, title: "Nos ancêtres" };
const plan = (tree: PrintData, o: Partial<PrintOptions>) => planPrint(tree, { ...OPTIONS, ...o }, texts(tree))!;
const roots = (p: ReturnType<typeof plan>) => p.sheets.flatMap((s) => s.roots.map((r) => r.sosa)).sort((a, b) => (a < b ? -1 : 1));
const written = (shapes: Shape[]) => shapes.flatMap((s) => (s.kind === "path" ? [] : [s.text])).join(" | ");

describe("feuilles à imprimer", () => {
  it.each(["fan", "cards", "hourglass"] as const)("dessine tout le monde sur la feuille (%s)", (drawing) => {
    const tree = fullTree(4);
    for (const landscape of [true, false]) {
      const p = plan(tree, { drawing, landscape });
      expect(p.sheets).toHaveLength(1);
      const sheet = p.sheets[0]!;
      expect(sheet.people).toBe(31);
      expect([sheet.width, sheet.height]).toEqual(landscape ? [420, 297] : [297, 420]);
      for (let n = 1; n < 32; n++) expect(written(sheet.shapes)).toMatch(new RegExp(`NOM${n}\\b`));
      for (const s of sheet.shapes)
        if (s.kind === "text") {
          expect(s.x).toBeGreaterThanOrEqual(0);
          expect(s.x).toBeLessThanOrEqual(sheet.width);
          expect(s.y).toBeGreaterThanOrEqual(0);
          expect(s.y).toBeLessThanOrEqual(sheet.height);
        }
    }
  });

  it("écrit plus grand sur un papier plus grand", () => {
    const tree = fullTree(6);
    expect(plan(tree, { total: 6, paper: "A0" }).minPt).toBeGreaterThan(plan(tree, { total: 6, paper: "A4" }).minPt * 3);
  });

  it("place les descendants et leurs conjoints dans le sablier", () => {
    const tree = fullTree(2);
    for (const id of ["conjoint", "enfant", "petit"]) tree.people[id] = { ...tree.people[1]!, id, surname: id };
    tree.unions = [{ familyId: "u", partnerId: "conjoint", marriage: null, children: ["enfant"] }];
    tree.descendants = { enfant: [{ familyId: "v", partnerId: null, marriage: null, children: ["petit"] }] };
    const text = (down: number) => written(plan(tree, { drawing: "hourglass", total: 2, down }).sheets[0]!.shapes);
    expect(text(2)).toMatch(/× CONJOINT.*ENFANT.*PETIT/);
    expect(text(1)).not.toContain("PETIT");
  });

  it.each(["cards", "hourglass"] as const)("ne superpose jamais deux cases (%s)", (drawing) => {
    // Arbre irrégulier : certaines branches s'arrêtent tôt.
    const sheet = plan(fullTree(7, (n) => n < 8 || n % 5 !== 0), { drawing, total: 7 }).sheets[0]!;
    const boxes = sheet.shapes.flatMap((s) => {
      const m = s.kind === "path" ? /^M(\S+) (\S+)h(\S+)v(\S+)h-\S+Z$/.exec(s.d) : null;
      return m ? [m.slice(1).map(Number) as [number, number, number, number]] : [];
    });
    expect(boxes.length).toBeGreaterThan(60);
    const people = boxes.slice(0, sheet.people);
    people.forEach(([x, y, w, h], i) => {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(sheet.width);
      for (const [x2, y2, w2, h2] of people.slice(i + 1)) expect(x < x2 + w2 && x2 < x + w && y < y2 + h2 && y2 < y + h).toBe(false);
    });
  });

  it("met un nom long sur deux lignes quand cela l'écrit plus grand", () => {
    const lines = fitBlock({ surname: "19 · DE LA TOUR-EXEMPLE", given: "Jeanne", life: [] }, 20, 20, 6, (s) => s.length * 0.6);
    expect(lines.map((l) => l.text)).toEqual(["19 · DE LA", "TOUR-EXEMPLE", "Jeanne"]);
  });

  it("ne coupe jamais un nom", () => {
    const lines = fitBlock({ surname: "DE LA TOUR-EXEMPLE", given: "Marie Antoinette", life: ["° 12 mars 1801, Villeneuve-Exemple (05)"] }, 20, 12, 6, (s) => s.length * 0.6);
    expect(lines.filter((l) => !l.muted).map((l) => l.text).join(" ").replace("- ", "-")).toBe("DE LA TOUR-EXEMPLE Marie Antoinette");
    for (const l of lines) expect(l.text.length * 0.6 * l.size).toBeLessThanOrEqual(20.001);
  });
});

describe("découpe par branche", () => {
  it("met chaque personne quelque part, avec son vrai numéro et le renvoi", () => {
    const tree = fullTree(6);
    const p = plan(tree, { total: 6, split: true, perSheet: 3, sosa: true });
    // La personne de départ, puis une branche par ancêtre de la troisième génération.
    expect(roots(p)).toEqual([1n, 8n, 9n, 10n, 11n, 12n, 13n, 14n, 15n]);
    expect(written(p.sheets[0]!.shapes)).toContain("→2");
    const second = written(p.sheets[1]!.shapes);
    expect(second).toContain("Branche de NOM8 Jean (Sosa 8), suite 1");
    expect(second).toContain(`Feuille 2/${p.sheets.length}`);
    // Chaque renvoi mène à la feuille où la branche se trouve.
    for (const [, sosa, n] of written(p.sheets[0]!.shapes).matchAll(/(\d+) · NOM\d+ \| Jean →(\d+)/g)) expect(p.sheets[Number(n) - 1]!.roots.map((r) => String(r.sosa))).toContain(sosa);
    const all = p.sheets.map((s) => written(s.shapes)).join(" | ");
    for (let n = 1; n < 128; n++) expect(all).toMatch(new RegExp(`${n} · NOM${n}\\b`));
  });

  it("saute les branches qui s'arrêtent et remonte sans limite", () => {
    // Seule la ligne paternelle directe est connue, sur 30 générations.
    const tree = fullTree(30, (n) => Number.isInteger(Math.log2(n)));
    expect(knownDepth(tree, "1")).toBe(30);
    const p = plan(tree, { total: 30, split: true, perSheet: 10 });
    expect(roots(p)).toEqual([1n, 1024n, 1048576n]);
  });

  it("respecte le nombre de générations demandé", () => {
    const p = plan(fullTree(6), { total: 4, split: true, perSheet: 3 });
    expect(roots(p)).toHaveLength(9);
    // 15 personnes, puis 8 branches de 3 ; elles se partagent les feuilles.
    expect(p.sheets.reduce((n, s) => n + s.people, 0)).toBe(15 + 8 * 3);
    expect(p.sheets).toHaveLength(3);
    expect(p.minPt).toBeGreaterThanOrEqual(READABLE_PT);
  });

  it("ne dessine qu'une fois un ancêtre présent deux fois", () => {
    const tree = fullTree(6);
    tree.parents["3"] = { ...tree.parents["2"]!, familyId: "f3" };
    const p = plan(tree, { total: 6, split: true, perSheet: 3 });
    expect(roots(p)).toHaveLength(5);
  });

  it("choisit seule un nombre de générations lisible", () => {
    const tree = fullTree(9);
    expect(plan(tree, { total: 9 }).minPt).toBeLessThan(READABLE_PT);
    const p = plan(tree, { total: 9, split: true });
    expect(p.minPt).toBeGreaterThanOrEqual(READABLE_PT);
    expect(p.sheets.length).toBeGreaterThan(1);
    // Une ligne étroite tient sur une seule feuille, aussi longue soit-elle dans la limite du lisible.
    const narrow = fullTree(9, (n) => Number.isInteger(Math.log2(n)));
    expect(plan(narrow, { total: 9, split: true, drawing: "cards", paper: "A2" }).sheets).toHaveLength(1);
  });

  it("renonce à une feuille impossible à dessiner", () => {
    expect(planPrint(fullTree(13), { ...OPTIONS, total: 13 }, texts(fullTree(13)))).toBeNull();
  });
});

describe("feuilles A4 à coller", () => {
  it.each([[420, 297], [594, 420], [1189, 841], [841, 1189]])("couvre toute la feuille de %i sur %i", (w, h) => {
    const cut = tilesOf(w, h);
    expect(cut.tiles).toHaveLength(cut.cols * cut.rows);
    const last = cut.tiles.at(-1)!;
    expect(last.x + cut.w).toBeGreaterThanOrEqual(w);
    expect(last.y + cut.h).toBeGreaterThanOrEqual(h);
    expect(cut.tiles[1]!.x + OVERLAP).toBe(cut.w);
  });
});

describe("données de l'impression", () => {
  it("donne dates, lieux, et qui est vivant ou privé", async () => {
    const t = await testServer();
    try {
      const b = browser(t.app);
      await b.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" });
      const jean = (await b.request("POST", "/api/persons", { given: "Jean", surname: "Exemple", sex: "M" })).json.id as string;
      await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1995" });
      const father = (await b.request("POST", `/api/persons/${jean}/relatives`, { relation: "father", newPerson: { given: "Pierre", surname: "Exemple" } })).json.personId as string;
      await b.request("POST", "/api/events", { personId: father, type: "BIRT", date: "1801", placeName: "Villeneuve-Exemple" });
      await b.request("POST", "/api/events", { personId: father, type: "DEAT", date: "1870" });
      t.store.db.prepare("UPDATE persons SET is_private = 1 WHERE id = ?").run(father);
      // Ni lui ni son père n'ont de date : l'année de naissance de Pierre suffit pour toute la lignée au-dessus.
      const up = async (id: string, given: string) => (await b.request("POST", `/api/persons/${id}/relatives`, { relation: "father", newPerson: { given, surname: "Exemple" } })).json.personId as string;
      await up(await up(father, "Louis"), "Henri");
      const { json, status } = await b.request("GET", `/api/tree/print?id=${jean}`);
      expect(status).toBe(200);
      expect(json.masked).toEqual({ [jean]: "living", [father]: "private" });
      expect(json.details[father]).toEqual({ birth: { date: "1801", place: "Villeneuve-Exemple" }, death: { date: "1870", place: null } });
      expect((await b.request("GET", "/api/tree/print?id=inconnu")).status).toBe(404);
      expect((await browser(t.app).request("GET", `/api/tree/print?id=${jean}`)).status).toBe(401);
    } finally {
      await t.close();
    }
  });
});
