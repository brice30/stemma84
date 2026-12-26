// GEDCOM 7.0 : lecture des fichiers de référence de FamilySearch (tests/fixtures/gedcom7)
// et contrôle de notre export contre les tables de la norme. Que des données fictives.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exportGedcom } from "../src/gedcom/export.ts";
import { importGedcom, type Row } from "../src/gedcom/import.ts";
import { parseGedcom, type GedcomNode } from "../src/gedcom/parse.ts";
import { isGedcom7, plainText } from "../src/gedcom/v7-read.ts";
import { V7_CHILDREN, V7_ENUMS, V7_STRUCTURES } from "../src/gedcom/v7-schema.ts";
import { ageTo7, dateTo7, fileTo7 } from "../src/gedcom/v7-write.ts";

const folder = new URL("../../../tests/fixtures/gedcom7/", import.meta.url);
const samples = readdirSync(folder).filter((f) => f.endsWith(".ged"));
const read = (name: string) => readFileSync(new URL(name, folder), "utf8");
const family = readFileSync(new URL("../../../tests/fixtures/famille-fictive.ged", import.meta.url), "utf8");
const now = "2026-12-26T10:00:00.000Z";

const month = "[A-Z]{3,4}";
const simple = `(?:(?:GREGORIAN|JULIAN|FRENCH_R|HEBREW) )?(?:(?:\\d+ )?${month} )?\\d+(?: BCE)?`;
const FORMS: Record<string, RegExp> = {
  none: /^$/,
  yes: /^Y?$/,
  date: new RegExp(`^(?:|${simple}|(?:ABT|CAL|EST|BEF|AFT|FROM|TO) ${simple}|BET ${simple} AND ${simple}|FROM ${simple} TO ${simple})$`),
  day: /^\d+ [A-Z]{3} \d+$/,
  period: new RegExp(`^(?:|TO ${simple}|FROM ${simple}(?: TO ${simple})?)$`),
  age: /^(?:[<>] )?(?:\d+y)?(?: ?\d+m)?(?: ?\d+w)?(?: ?\d+d)?$/,
  integer: /^\d+$/,
  file: /^[^\s\\]+$/,
  media: /^[\w.+-]+\/[\w.+-]+/,
  name: /^(?:[^/\t]+|[^/\t]*\/[^/\t]*\/[^/\t]*)$/,
  latitude: /^[NS]\d{1,2}(\.\d+)?$/,
  longitude: /^[EW]\d{1,3}(\.\d+)?$/,
  language: /^[A-Za-z]{2,8}(-[A-Za-z0-9]+)*$/,
  uri: /^\S+$/,
  time: /^\d?\d:\d\d(:\d\d(\.\d+)?)?Z?$/,
};

/** Écarts entre un fichier et la norme 7.0 : balises, nombre, forme des valeurs, renvois, déclarations. */
function problems(text: string): string[] {
  const out: string[] = [];
  const { records, problems: unreadable } = parseGedcom(text);
  for (const p of unreadable) out.push(`ligne ${p.line} illisible`);
  if (/^\d+ CONC\b/m.test(text)) out.push("CONC");
  const xrefs = new Map(records.map((r) => [r.xref, r.tag]));
  const declared = new Map((records[0]!.children.find((c) => c.tag === "SCHMA")?.children ?? []).map((t) => t.value.split(" ") as [string, string]));
  const visit = (n: GedcomNode, name: string | null) => {
    const uri = declared.get(n.tag);
    const structure = name ?? (uri?.startsWith("https://gedcom.io/terms/v7/") ? uri.slice(27) : null);
    if (!structure) {
      for (const c of n.children) visit(c, c.tag.startsWith("_") ? null : V7_STRUCTURES[c.tag] ? c.tag : (out.push(`${n.tag}.${c.tag} inconnu`), null));
      return;
    }
    const [payload = "", set = "", values = ""] = V7_STRUCTURES[structure]!.split("|");
    const where = `ligne ${n.line} ${structure} « ${n.value} »`;
    if (payload.startsWith("@")) {
      if (n.value !== "@VOID@" && xrefs.get(/^@(.+)@$/.exec(n.value)?.[1]) !== payload.slice(1)) out.push(`${where} : renvoi`);
    } else if (payload.startsWith("enum")) {
      for (const v of n.value.split(", ")) if (!V7_ENUMS[values]!.split(" ").includes(v)) out.push(`${where} : liste`);
    } else if (payload !== "text" && !FORMS[payload]!.test(n.value)) out.push(`${where} : ${payload}`);
    const allowed = new Map((set ? V7_CHILDREN[Number(set)]!.split(" ") : []).map((x) => { const m = /^(\w+)(?::([\w-]+))?(.)$/.exec(x)!; return [m[1]!, { name: m[2] ?? m[1]!, count: m[3]! }]; }));
    for (const c of n.children) {
      if (c.tag.startsWith("_")) visit(c, null);
      else if (!allowed.has(c.tag)) out.push(`${where} : ${c.tag} interdit`);
      else visit(c, allowed.get(c.tag)!.name);
    }
    for (const [tag, { count }] of allowed) {
      const n2 = n.children.filter((c) => c.tag === tag).length;
      if (("?!".includes(count) && n2 > 1) || ("!+".includes(count) && n2 === 0)) out.push(`${where} : ${n2} ${tag}`);
    }
  };
  for (const r of records) visit(r, V7_STRUCTURES[`record-${r.tag}`] ? `record-${r.tag}` : r.tag);
  return out;
}

const export7 = (rows: Record<string, Row[]>) => exportGedcom(rows, { gedcom: "7.0", version: "0.0.0", now: new Date(now) }).text;
const key = (rows: Row[], cols: string[]) => rows.map((r) => cols.map((c) => r[c]).join("|")).sort();

describe("GEDCOM 7.0, fichiers de référence", () => {
  it.each(samples)("%s se lit, s'exporte en 7.0 valide et se relit pareil", (name) => {
    const text = read(name);
    expect(isGedcom7(text)).toBe(true);
    const first = importGedcom(text, { now });
    const written = export7(first.rows);
    expect(problems(written)).toEqual([]);
    const again = importGedcom(written, { now });
    for (const table of ["persons", "person_names", "families", "family_children", "events", "event_participants", "sources", "citations", "repositories"] as const) {
      // Un couple sans personne n'est pas écrit (warnings70.ged en a un).
      const rows = table === "families" ? first.rows.families.filter((f) => f.partner1_id || f.partner2_id || first.rows.family_children.some((c) => c.family_id === f.id)) : first.rows[table];
      expect([table, again.rows[table].length]).toEqual([table, rows.length]);
    }
    expect(key(again.rows.events, ["type", "label", "date_gedcom", "age", "place_detail"])).toEqual(key(first.rows.events, ["type", "label", "date_gedcom", "age", "place_detail"]));
    // Le même arbre en 5.5.1 reste lisible.
    const old = exportGedcom(first.rows).text;
    expect(isGedcom7(old)).toBe(false);
    expect(importGedcom(old, { now }).report.counts.persons).toBe(first.report.counts.persons);
  });
});

describe("GEDCOM 7.0, lecture", () => {
  const head = "0 HEAD\n1 GEDC\n2 VERS 7.0\n";
  const full = importGedcom(read("maximal70.ged"), { now });

  it("reconnaît la version dans l'en-tête", () => {
    expect(isGedcom7(family)).toBe(false);
    expect(isGedcom7("0 HEAD\n1 NOTE 2 VERS 7\n1 GEDC\n2 VERS 5.5.1\n0 TRLR")).toBe(false);
  });

  it("lit notes partagées, mise en forme, arobases doublées et phrases de date", () => {
    const { rows } = importGedcom(
      `${head}0 @I1@ INDI\n1 NAME Jeanne /EXEMPLE/\n1 BIRT\n2 DATE FRENCH_R 13 FRIM 2\n3 PHRASE le jour de la Saint-Exemple\n1 SNOTE @N1@\n1 NOTE @@pseudo\n0 @N1@ SNOTE <p>Un <b>gras</b></p><p>A &amp; B</p>\n1 MIME text/html\n0 TRLR`,
      { now },
    );
    expect(rows.events[0]).toMatchObject({ date_gedcom: "@#DFRENCH R@ 13 FRIM 2", date_sort: "1793-12-03", details: "Date dans l'acte : le jour de la Saint-Exemple" });
    expect(rows.notes[0]!.text).toBe("Un gras\nA & B\n\n@pseudo");
    const back = export7(rows);
    expect(back).toContain("2 DATE FRENCH_R 13 FRIM 2\r\n3 PHRASE le jour de la Saint-Exemple");
    expect(back).toContain("2 CONT @@pseudo");
  });

  it("relie témoins, parrains et déclarants à l'événement, et écrit les inconnus en note", () => {
    const { rows } = importGedcom(
      `${head}0 @I1@ INDI\n1 NAME A /X/\n1 BAPM\n2 ASSO @I2@\n3 ROLE GODP\n2 ASSO @I3@\n3 ROLE WITN\n2 ASSO @I3@\n3 ROLE OTHER\n4 PHRASE Déclarant\n2 ASSO @VOID@\n3 PHRASE Paul Exemple\n3 ROLE WITN\n0 @I2@ INDI\n1 NAME B /X/\n1 SEX F\n0 @I3@ INDI\n1 NAME C /X/\n0 TRLR`,
      { now },
    );
    expect(rows.event_participants.map((p) => p.role)).toEqual(["godmother", "witness", "declarant"]);
    expect(rows.events[0]!.notes).toBe("Témoin : Paul Exemple");
    expect(importGedcom(export7(rows), { now }).rows.event_participants.map((p) => p.role)).toEqual(["godmother", "witness", "declarant"]);
    expect(importGedcom(exportGedcom(rows).text, { now }).rows.event_participants.map((p) => p.role)).toEqual(["godmother", "witness", "declarant"]);
    // Un témoin qu'on n'écrit pas (vivant, privé) ne laisse pas de trace.
    const hidden = new Set([String(rows.persons[2]!.id)]);
    expect(exportGedcom(rows, { gedcom: "7.0", hiddenPersons: hidden }).text.match(/2 ASSO/g)).toHaveLength(1);
  });

  it("garde les renvois justes dans ce qui est conservé tel quel", () => {
    // I1 et I2 changent de numéro quand une personne d'avant n'est plus écrite.
    const { rows } = importGedcom(`${head}0 @A@ INDI\n1 NAME A /X/\n0 @B@ INDI\n1 NAME B /X/\n1 ALIA @C@\n0 @C@ INDI\n1 NAME C /X/\n0 TRLR`, { now });
    const text = exportGedcom(rows, { gedcom: "7.0", hiddenPersons: new Set([String(rows.persons[0]!.id)]) }).text;
    expect(text).toContain("1 ALIA @I2@");
    expect(exportGedcom(rows, { gedcom: "7.0", hiddenPersons: new Set([String(rows.persons[2]!.id)]) }).text).not.toContain("ALIA");
  });

  it("donne les images venues avec le fichier à leur source, ou en portrait", () => {
    const text = `${head}0 @O1@ OBJE\n1 FILE media/Acte%20n%C2%B01.jpg\n2 FORM image/jpeg\n0 @O2@ OBJE\n1 FILE media/visage.png\n2 FORM image/png\n0 @O3@ OBJE\n1 FILE media/absente.png\n2 FORM image/png\n0 @I1@ INDI\n1 NAME A /X/\n1 OBJE @O2@\n1 OBJE @O3@\n1 DEAT\n2 OBJE @O1@\n3 TITL Acte de décès\n0 TRLR`;
    const { rows, media, report } = importGedcom(text, { now, hasFile: (p) => !p.includes("absente") });
    expect(media).toEqual([
      { path: "media/Acte n°1.jpg", title: "Acte de décès", source_id: rows.sources[0]!.id, person_id: null },
      { path: "media/visage.png", title: null, source_id: null, person_id: rows.persons[0]!.id },
    ]);
    expect(rows.citations[0]).toMatchObject({ event_id: rows.events[0]!.id, source_id: rows.sources[0]!.id });
    expect(report.missingMedia).toBe(1);
    // Sans les fichiers, les images restent gardées telles quelles, puis repartent à l'export.
    const kept = export7(importGedcom(text, { now }).rows);
    expect(problems(kept)).toEqual([]);
    expect(kept).toContain("1 FILE media/Acte%20n%C2%B01.jpg");
  });

  it("lit le fichier complet de la norme sans rien d'illisible", () => {
    // Restent signalés : trois personnes que ce fichier laisse sans nom, et ses fiches d'essai hors norme.
    const notices = full.report.notices.filter((n) => n.code !== "unreadable_date");
    expect(new Set(notices.map((n) => n.values.tag ?? n.code))).toEqual(new Set(["no_name", "_RECORD", "_PARTY", "_LOC"]));
  });
});

describe("GEDCOM 7.0, écriture", () => {
  it("écrit la famille fictive en 7.0 valide, et la relit à l'identique", () => {
    const first = importGedcom(family, { now });
    const text = export7(first.rows);
    expect(problems(text)).toEqual([]);
    expect(text).toContain("2 VERS 7.0");
    expect(text).not.toContain("CHAR UTF-8");
    expect(text).toContain("1 _WWW https://archives.example.org/");
    expect(text).toContain("2 TAG _WWW https://gedcom.io/terms/v7/WWW");
    const again = importGedcom(text, { now });
    expect(again.report.warnings).toEqual([]);
    const same = (table: "events" | "sources" | "citations" | "places" | "notes" | "family_children" | "person_names", cols: string[]) =>
      expect(key(again.rows[table], cols)).toEqual(key(first.rows[table], cols));
    same("person_names", ["given", "surname", "nickname", "kind"]);
    same("events", ["type", "label", "date_gedcom", "date_sort", "details", "research_state", "notes", "is_private", "age"]);
    same("sources", ["title", "kind", "call_number", "document_date_gedcom", "url", "transcription", "certainty", "is_private", "view"]);
    same("citations", ["quality", "evidence", "note"]);
    same("places", ["name", "postal_code", "department_name", "country", "latitude"]);
    same("notes", ["kind", "text"]);
    same("family_children", ["relation", "position"]);
    // Chaque fiche garde son identifiant d'un aller-retour à l'autre.
    const uids = (t: string) => (t.match(/^1 UID .*$/gm) ?? []).sort();
    expect(uids(export7(again.rows))).toEqual(uids(text));
    expect(uids(text).length).toBeGreaterThan(6);
  });

  it("rend le service militaire à Stemma84, dans les deux versions", () => {
    const { rows } = importGedcom(family, { now });
    rows.events[0]!.type = "MILI";
    rows.events[0]!.label = null;
    rows.events[0]!.details = "Classe 1845";
    for (const text of [export7(rows), exportGedcom(rows).text]) {
      expect(text).toContain("1 EVEN Classe 1845\r\n2 TYPE Service militaire");
      expect(importGedcom(text, { now }).rows.events.filter((e) => e.type === "MILI")).toMatchObject([{ label: null, details: "Classe 1845" }]);
    }
    // Écrit « 1 MILI » par les versions d'avant 0.28.
    expect(importGedcom("0 HEAD\n0 @I1@ INDI\n1 NAME A /X/\n1 MILI\n2 DATE 1845\n0 TRLR", { now }).rows.events).toMatchObject([{ type: "MILI", date_gedcom: "1845" }]);
  });

  it("résiste à des données mal formées", () => {
    const { rows } = importGedcom(family, { now });
    const id = rows.persons[0]!.id;
    rows.person_names[0]!.surname = "A/B";
    rows.events[0]!.time = "vers midi";
    rows.events[0]!.age = "majeur";
    rows.events[0]!.date_gedcom = "un dimanche";
    rows.places[0]!.latitude = 123;
    rows.gedcom_extras.push({ id: "x", owner_table: "persons", owner_id: id!, gedcom: "1 AFN 123\n1 NCHI trois\n1 ASSO @I99@\n2 RELA Cousin\n1 _DATE x\n1 OBJE\n2 FORM jpg\n2 FILE C:\\Mes images\\a b.jpg\n1 SOUR Un livre\n2 PAGE 3\n1 NOTE @N9@\n1 REFN 5\n1 CHAN\n2 DATE hier", deleted_at: null });
    const text = export7(rows);
    expect(problems(text)).toEqual([]);
    expect(text).toContain("1 FILE file:///C:/Mes%20images/a%20b.jpg");
    expect(text).toContain("1 _ORIG_AFN 123");
    expect(text).toContain("2 PAGE Un livre, 3");
  });

  it.each([
    ["12 MAR 1825", "12 MAR 1825", undefined],
    ["ABT @#DFRENCH R@ 13 FRIM 2", "ABT FRENCH_R 13 FRIM 2", undefined],
    ["@#DFRENCH R@ BEF FRIM 2", "BEF FRENCH_R FRIM 2", undefined],
    ["BET @#DFRENCH R@ 2 AND 3", "BET FRENCH_R 2 AND FRENCH_R 3", undefined],
    ["FROM 1820 TO 1830", "FROM 1820 TO 1830", undefined],
    ["11 FEB 1699/00", "11 FEB 1699", "11 FEB 1699/00"],
    ["INT 1890 (vers la fin)", "1890", "vers la fin"],
    ["(inconnue)", "", "inconnue"],
    ["44 B.C.", "44 BCE", undefined],
    ["vers 1850", "", "vers 1850"],
    ["31 BRU 1800", "", "31 BRU 1800"],
  ])("date %s", (input, value, phrase) => {
    expect(dateTo7(input)).toEqual(phrase === undefined ? { value } : { value, phrase });
  });

  it("âges, chemins et notes mises en forme", () => {
    expect(ageTo7("35y 3m")).toEqual({ value: "35y 3m" });
    expect(ageTo7("<1y")).toEqual({ value: "< 1y" });
    expect(ageTo7("STILLBORN")).toEqual({ value: "0y", phrase: "STILLBORN" });
    expect(ageTo7("majeur")).toEqual({ value: "", phrase: "majeur" });
    expect(fileTo7("actes/30/Acte n°1.jpg")).toBe("actes/30/Acte%20n%C2%B01.jpg");
    expect(fileTo7("https://exemple.test/a.jpg?b=1")).toBe("https://exemple.test/a.jpg?b=1");
    expect(plainText("Un<br>deux&#33; 3 < 4")).toBe("Un\ndeux! 3 < 4");
  });
});
