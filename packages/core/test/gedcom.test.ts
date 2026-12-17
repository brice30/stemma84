// Uses the fictional file tests/fixtures/famille-fictive.ged only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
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
    expect(rows.research_tasks[0]!.notes).toContain("tables décennales");
    expect(report.keptAsFound).toMatchObject({ "REPO.ADDR": 1 }); // address of the archives, kept for export
    const families = rows.families.map((f) => f.kind);
    expect(families).toEqual(["married", "married"]);
  });

  it("refuses a file that is not GEDCOM", () => {
    expect(() => importGedcom("Bonjour")).toThrow(/pas un fichier GEDCOM/);
  });
});
