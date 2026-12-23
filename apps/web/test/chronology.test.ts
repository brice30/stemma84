// Chronologie : position des dates sur la frise et pas des graduations.
import { describe, expect, it } from "vitest";
import { tickStep, yearOf } from "../src/tree/ChronologyScreen.tsx";

describe("chronologie", () => {
  it("place une date à sa fraction d'année ; une année seule au milieu", () => {
    expect(yearOf("1825")).toBe(1825.5);
    expect(yearOf("1790-00-00")).toBe(1790.5);
    expect(yearOf("1825-01-01")).toBe(1825);
    expect(yearOf("1825-07")).toBeCloseTo(1825.5 + 1 / 24, 5);
    expect(yearOf("1825-03-12")).toBeGreaterThan(1825.16);
    expect(yearOf("1825-03-12")).toBeLessThan(1825.2);
  });

  it("espace les graduations d'au moins 70 pixels", () => {
    expect(tickStep(100)).toBe(1);
    expect(tickStep(20)).toBe(5);
    expect(tickStep(2)).toBe(50);
    expect(tickStep(0.05)).toBe(1000);
  });
});
