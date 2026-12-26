// Uses the fictional file tests/fixtures/famille-fictive.ged only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exportGedcom } from "../src/gedcom/export.ts";
import { importGedcom } from "../src/gedcom/import.ts";
import { parseGedcom, toGedcomText } from "../src/gedcom/parse.ts";

const fixture = readFileSync(new URL("../../../tests/fixtures/famille-fictive.ged", import.meta.url), "utf8");

describe("GEDCOM reader", () => {
  it("builds the tree and joins CONT / CONC lines", () => {
    const { records, problems } = parseGedcom("\uFEFF0 HEAD\r\n1 NOTE Ligne un\r\n2 CONT Ligne deux\r\n2 CONC  suite\r\n0 TRLR\r\n");
    expect(problems).toEqual([]);
    expect(records[0]!.children[0]!.value).toBe("Ligne un\nLigne deux suite");
  });

  it("reports unreadable lines and writes nodes back", () => {
    const { records, problems } = parseGedcom("0 @I1@ INDI\n1 NAME Jean /EXEMPLE/\n???\n3 BAD\n");
    expect(problems.map((p) => p.line)).toEqual([3, 4]);
    expect(toGedcomText(records[0]!)).toBe("0 @I1@ INDI\n1 NAME Jean /EXEMPLE/");
  });
});

describe("GEDCOM import", () => {
  const { rows, report } = importGedcom(fixture, { now: "2026-01-01T00:00:00.000Z" });

  it("counts what was read", () => {
    expect(report.sourceSoftware).toBe("Heredis PC");
    expect(report.counts).toMatchObject({ persons: 6, families: 2, family_children: 3, sources: 2, repositories: 1 });
    expect(report.unreadableDates).toBe(0);
  });

  it("reads names, sex, occupation and privacy", () => {
    const jean = rows.person_names.find((n) => n.given === "Jean Pierre")!;
    const person = rows.persons.find((p) => p.id === jean.person_id)!;
    expect(person).toMatchObject({ sex: "M", created_at: "2026-01-03T18:42:00.000Z" });
    // La profession est un événement, même sans date.
    expect(rows.events.filter((e) => e.person_id === person.id && e.type === "OCCU").map((e) => e.label)).toEqual(["Laboureur"]);
    const claire = rows.person_names.find((n) => n.given === "Claire")!;
    expect(rows.persons.find((p) => p.id === claire.person_id)!.is_private).toBe(1);
  });

  it("reads events with dates, places, research state and republican dates", () => {
    const birth = rows.events.find((e) => e.date_gedcom === "12 MAR 1825")!;
    expect(birth).toMatchObject({ type: "BIRT", date_sort: "1825-03-12" });
    const placeRow = rows.places.find((p) => p.id === birth.place_id)!;
    expect(placeRow).toMatchObject({ name: "Villeneuve-Exemple", postal_code: "30999", department_name: "Gard", country: "France", latitude: 43.9, longitude: 4.3 });
    expect(rows.places).toHaveLength(2); // same place written several times: one record
    expect(rows.events.find((e) => e.date_gedcom === "ABT 1890")!.research_state).toBe("to_do");
    expect(rows.events.find((e) => e.date_gedcom === "@#DFRENCH R@ 13 FRIM 2")!.date_sort).toBe("1793-12-03");
    expect(rows.events.find((e) => e.details === "Cause : Fièvre")).toBeDefined();
  });

  it("links citations, sources and repositories", () => {
    const cite = rows.citations.find((c) => c.note === "Vue 71, acte n° 18")!;
    const source = rows.sources.find((s) => s.id === cite.source_id)!;
    expect(source).toMatchObject({ call_number: "5 E 1234", url: "https://archives.example.org/registre/5E1234/vue/71" });
    expect(rows.repositories[0]).toMatchObject({ kind: "AD" });
    expect(rows.citations).toHaveLength(2);
  });

  it("keeps research notes and unknown tags", () => {
    // Les recherches notées dans Heredis restent des notes : jamais des tâches.
    expect(rows.research_tasks).toEqual([]);
    const note = rows.notes.find((n) => String(n.text).includes("tables décennales"))!;
    expect(note).toMatchObject({ kind: "research", title: null });
    expect(note.person_id).toBeTruthy();
    expect(report.keptAsFound).toMatchObject({ "REPO.ADDR": 1 }); // address of the archives, kept for export
    const families = rows.families.map((f) => f.kind);
    expect(families).toEqual(["married", "married"]);
  });

  it("refuses a file that is not GEDCOM", () => {
    expect(() => importGedcom("Bonjour")).toThrow(/pas un fichier GEDCOM/);
  });
});

describe("GEDCOM export", () => {
  // Fichier fictif ; l'aller-retour import -> export -> import ne doit rien perdre.

  it("writes a file that imports back to the same tree", () => {
    const first = importGedcom(fixture, { now: "2026-12-19T10:00:00.000Z" });
    const exported = exportGedcom(first.rows, { version: "0.0.0", now: new Date("2026-12-19T10:00:00Z") });
    expect(exported.text.startsWith("0 HEAD\r\n")).toBe(true);
    expect(exported.text.trimEnd().endsWith("0 TRLR")).toBe(true);
    expect(exported.text).toContain("1 CHAR UTF-8");
    expect(exported.counts.persons).toBe(first.report.counts.persons);

    const again = importGedcom(exported.text, { now: "2026-12-19T10:00:00.000Z" });
    expect(again.report.warnings).toEqual([]);
    for (const table of ["persons", "person_names", "families", "family_children", "events", "citations", "sources", "repositories", "places", "notes", "research_tasks"] as const) {
      expect([table, again.rows[table].length]).toEqual([table, first.rows[table].length]);
    }
    const key = (rows: Record<string, unknown>[], cols: string[]) => rows.map((r) => cols.map((c) => r[c]).join("|")).sort();
    expect(key(again.rows.person_names, ["given", "surname", "kind"])).toEqual(key(first.rows.person_names, ["given", "surname", "kind"]));
    expect(key(again.rows.events, ["type", "label", "date_gedcom", "details", "research_state", "notes"])).toEqual(
      key(first.rows.events, ["type", "label", "date_gedcom", "details", "research_state", "notes"]),
    );
    expect(key(again.rows.family_children, ["relation", "position"])).toEqual(key(first.rows.family_children, ["relation", "position"]));
    expect(key(again.rows.citations, ["quality", "evidence", "note"])).toEqual(key(first.rows.citations, ["quality", "evidence", "note"]));
    expect(key(again.rows.places, ["name", "postal_code", "department_name", "country", "latitude", "longitude"])).toEqual(
      key(first.rows.places, ["name", "postal_code", "department_name", "country", "latitude", "longitude"]),
    );
    expect(key(again.rows.notes, ["kind", "text"])).toEqual(key(first.rows.notes, ["kind", "text"]));
    // Les renvois gardent l'identifiant de la base, nouveau à chaque import.
    const extras = (rows: Record<string, unknown>[]) => key(rows, ["owner_table", "gedcom"]).map((x) => x.replace(/@[0-9a-f-]{36}@/g, "@…@"));
    expect(extras(again.rows.gedcom_extras)).toEqual(extras(first.rows.gedcom_extras));
  });

  it("brings Stemma84's research tasks back as tasks, and research notes back as notes", () => {
    const { rows } = importGedcom(fixture, { now: "2026-12-19T10:00:00.000Z" });
    const personId = rows.persons[0]!.id;
    rows.research_tasks.push({ id: "t1", priority: 3, person_id: personId, family_id: null, event_type: null, expected_date: "vers 1850", where_to_search: "Exempleville", url: null, notes: "Chercher le décès", status: "todo", deleted_at: null } as never);
    const back = importGedcom(exportGedcom(rows).text).rows;
    expect(back.research_tasks).toHaveLength(1);
    expect(back.research_tasks[0]).toMatchObject({ expected_date: "vers 1850", where_to_search: "Exempleville", notes: "Chercher le décès" });
    expect(back.notes.filter((n) => n.kind === "research")).toHaveLength(rows.notes.filter((n) => n.kind === "research").length);
  });

  it("keeps what GEDCOM has no tag for, and can leave out private data", () => {
    const { rows } = importGedcom(fixture, { now: "2026-12-19T10:00:00.000Z" });
    const [first, second] = rows.persons as Record<string, unknown>[];
    Object.assign(first!, { died_for_france: 1, is_marked: 1, is_complete: 1, sosa: 4 });
    Object.assign(second!, { is_private: 1 });
    Object.assign(rows.sources[0]!, { kind: "parish", view: "12/40", record_number: "35", nature: "copy" });

    const back = importGedcom(exportGedcom(rows).text).rows;
    expect(back.persons[0]).toMatchObject({ died_for_france: 1, is_marked: 1, is_complete: 1, sosa: 4, no_union: 0 });
    expect(back.persons[1]).toMatchObject({ is_private: 1 });
    expect(back.sources[0]).toMatchObject({ kind: "parish", view: "12/40", record_number: "35", nature: "copy" });

    const without = exportGedcom(rows, { withoutPrivate: true });
    expect(without.counts.persons).toBe(rows.persons.filter((p) => p.is_private !== 1).length);
    expect(without.counts.persons).toBeLessThan(rows.persons.length);
    expect(importGedcom(without.text).report.warnings).toEqual([]);
  });

  it("cuts long lines and keeps line breaks", () => {
    const { rows } = importGedcom(fixture);
    const long = `${"Très longue note ".repeat(30)}fin.\nDeuxième ligne`;
    rows.notes.push({ id: "n-long", kind: "general", person_id: rows.persons[0]!.id ?? null, family_id: null, title: null, text: long, is_private: 0, deleted_at: null } as never);
    const text = exportGedcom(rows).text;
    expect(text.split("\r\n").every((l) => l.length <= 255)).toBe(true);
    expect(importGedcom(text).rows.notes.map((n) => n.text)).toContain(long);
  });
});

describe("Heredis tags read at import", () => {
  // Extrait fictif écrit comme Heredis : cases, étiquettes, coordonnées du lieu-dit, e-mail des archives.
  const heredis = [
    "0 HEAD", "1 SOUR Heredis PC", "1 CHAR UTF-8", "1 PLAC", "2 FORM Town, Area code, County, Region, Country, Subdivision",
    "0 @I1@ INDI", "1 NAME Jean /FICTIF/", "1 SEX M", "1 _CLS YES", "1 _ULS YES", "1 _ETI Mort",
    "1 DEAT", "2 DATE 1 JAN 1900", "2 PLAC Villeneuve-Exemple, 30000, Gard, Occitanie, France, Le Moulin",
    "3 MAP", "4 LATI N43.676810", "4 LONG E4.630310", "3 _SUBMAP", "4 LATI N43.675433", "4 LONG E4.622190", "2 _ETI Mort",
    "0 @R1@ REPO", "1 NAME Archives départementales fictives",
    "0 @S1@ SOUR", "1 TITL Registre", "1 EMAIL archives@exemple.fr", "1 REPO @R1@", "2 CALN 1 E 1", "3 MEDI Other",
    "0 @S2@ SOUR", "1 TITL Registre sans dépôt", "1 EMAIL autre@exemple.fr",
    "0 TRLR",
  ].join("\n");

  it("reads them, and writes them back for Heredis", () => {
    const { rows, report } = importGedcom(heredis);
    expect(rows.persons[0]).toMatchObject({ no_descendants: 1, no_union: 1, tags: "Mort" });
    expect(rows.events[0]).toMatchObject({ place_detail: "Le Moulin", place_detail_latitude: 43.675433, place_detail_longitude: 4.62219, tags: "Mort" });
    expect(rows.repositories[0]).toMatchObject({ email: "archives@exemple.fr" });
    expect(rows.sources[1]!.notes).toBe("E-mail : autre@exemple.fr");
    // Plus rien de tout cela n'est « gardé tel quel » ; seul MEDI l'est encore.
    expect(Object.keys(report.keptAsFound)).toEqual(["SOUR.REPO"]);

    const text = exportGedcom(rows).text;
    for (const line of ["1 _CLS YES", "1 _ULS YES", "1 _ETI Mort", "2 _ETI Mort", "3 _SUBMAP", "4 LATI N43.675433", "1 EMAIL archives@exemple.fr", "3 MEDI Other"]) {
      expect(text).toContain(line);
    }
    const again = importGedcom(text).rows;
    expect(again.events[0]).toMatchObject({ place_detail_latitude: 43.675433, tags: "Mort" });
    expect(again.persons[0]).toMatchObject({ no_descendants: 1, no_union: 1, tags: "Mort" });
  });
});
