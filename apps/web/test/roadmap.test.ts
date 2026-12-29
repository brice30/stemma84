// Feuille de route : regroupement et rapprochement avec le journal. Données fictives.
import { describe, expect, it } from "vitest";
import { coverage, roadmap, type LogEntry, type RoadmapTask } from "../src/research/roadmap.ts";

const task = (more: Partial<RoadmapTask> = {}): RoadmapTask => ({
  id: "1", status: "todo", priority: 3, eventType: "BIRT", expectedDateSort: "1825-03-12", departmentCode: "30",
  commune: "Saint-Fictif", register: null, repository: null, ...more,
});
const entry = (more: Partial<LogEntry> = {}): LogEntry => ({
  commune: "saint fictif", departmentCode: "30", acts: ["birth"], yearFrom: 1820, yearTo: 1830, result: "nothing", ...more,
});

describe("journal et feuille de route", () => {
  it("reconnaît un registre déjà dépouillé, quelle que soit l'écriture de la commune", () => {
    expect(coverage(task(), [entry()])?.level).toBe("done");
    expect(coverage(task({ commune: "Saint-Fictif, église" }), [entry()])?.level).toBe("done");
  });

  it("lit l'année d'une date tapée en français", () => {
    expect(coverage(task({ expectedDateSort: null, expectedDate: "vers 1825" }), [entry()])?.level).toBe("done");
  });

  it("distingue à reprendre, tables décennales et autres années", () => {
    expect(coverage(task(), [entry({ result: "partial" })])?.level).toBe("partial");
    expect(coverage(task(), [entry({ acts: ["tables"] })])?.level).toBe("tables");
    expect(coverage(task(), [entry({ yearFrom: 1800, yearTo: 1810 })])?.level).toBe("other");
    expect(coverage(task({ expectedDateSort: null }), [entry()])?.level).toBe("other");
  });

  it("ne rapproche ni un autre acte, ni une autre commune ou un autre département", () => {
    expect(coverage(task({ eventType: "DEAT" }), [entry()])).toBeNull();
    expect(coverage(task(), [entry({ commune: "Autre-Exemple" })])).toBeNull();
    expect(coverage(task(), [entry({ departmentCode: "34" })])).toBeNull();
    expect(coverage(task({ commune: null }), [entry()])).toBeNull();
  });

  it("range les recherches ouvertes par dépôt, commune et registre", () => {
    const groups = roadmap([
      task({ id: "a" }),
      task({ id: "b", eventType: "BAPM", expectedDateSort: "1801-01-01" }),
      task({ id: "c", commune: null }),
      task({ id: "d", status: "found" }),
      task({ id: "e", repository: { id: "r1", name: "Archives municipales (fictives)" } }),
    ]);
    expect(groups.map((g) => [g.name, g.departmentCode, g.count])).toEqual([[null, "30", 3], ["Archives municipales (fictives)", null, 1]]);
    expect(groups[0]!.communes.map((c) => c.commune)).toEqual(["Saint-Fictif", null]);
    // Naissances et baptêmes : le même registre, les plus anciens d'abord.
    expect(groups[0]!.communes[0]!.registers.map((r) => r.tasks.map((t) => t.id))).toEqual([["b", "a"]]);
  });
});
