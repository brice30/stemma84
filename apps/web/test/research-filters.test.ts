// Filtres de l'écran Recherches : sans date ni lieu, trop récent pour être en ligne.
import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS, tooRecent, withoutDateOrPlace } from "../src/research/researchFilters.ts";

const row = (eventType: string, sort: string | null, more: Record<string, string | null> = {}) => ({
  eventType,
  expectedDate: sort,
  expectedDateSort: sort,
  whereToSearch: null,
  departmentCode: null,
  ...more,
});

describe("filtres des recherches", () => {
  it("repère les recherches sans date ni lieu", () => {
    expect(withoutDateOrPlace(row("BIRT", null))).toBe(true);
    expect(withoutDateOrPlace(row("BIRT", null, { departmentCode: "30" }))).toBe(false);
    expect(withoutDateOrPlace(row("BIRT", "1825-00-00"))).toBe(false);
  });

  it("dit qu'un acte est trop récent pour être en ligne, d'après son type", () => {
    expect(tooRecent(row("BIRT", "1950-03-12"), DEFAULT_LIMITS, 2026)).toBe(true);
    expect(tooRecent(row("BIRT", "1920-03-12"), DEFAULT_LIMITS, 2026)).toBe(false);
    expect(tooRecent(row("MARR", "1960-00-00"), DEFAULT_LIMITS, 2026)).toBe(true);
    expect(tooRecent(row("DEAT", "1990-00-00"), DEFAULT_LIMITS, 2026)).toBe(false);
    expect(tooRecent(row("DEAT", "2010-00-00"), DEFAULT_LIMITS, 2026)).toBe(true);
    expect(tooRecent(row("DEAT", "2010-00-00"), { ...DEFAULT_LIMITS, death: 10 }, 2026)).toBe(false);
    expect(tooRecent(row("BIRT", null), DEFAULT_LIMITS, 2026)).toBe(false);
    expect(tooRecent(row("RESI", "2010-00-00"), DEFAULT_LIMITS, 2026)).toBe(false);
  });
});
