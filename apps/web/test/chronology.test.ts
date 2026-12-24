// Chronologie : position des dates, forme des points, graduations, période de départ et rangement des étiquettes.
import { describe, expect, it } from "vitest";
import { arrangeLabels, colorOf, dateShape, initialDomain, ticksFor, yearOf } from "../src/tree/ChronologyScreen.tsx";

describe("chronologie", () => {
  it("place une date à sa fraction d'année ; une année seule au milieu", () => {
    expect(yearOf("1825")).toBe(1825.5);
    expect(yearOf("1790-00-00")).toBe(1790.5);
    expect(yearOf("1825-01-01")).toBe(1825);
    expect(yearOf("1825-03-12")).toBeGreaterThan(1825.16);
    expect(yearOf("1825-03-12")).toBeLessThan(1825.2);
  });

  it("donne sa forme au point d'après la date", () => {
    expect(dateShape("12 MAR 1825")).toEqual({ shape: "circle", hollow: false });
    expect(dateShape("ABT 1790")).toEqual({ shape: "circle", hollow: true });
    expect(dateShape("BEF 1802")).toEqual({ shape: "before", hollow: false });
    expect(dateShape("AFT 1802").shape).toBe("after");
    expect(dateShape("BET 1790 AND 1795").shape).toBe("after");
    expect(colorOf("BIRT")).not.toBe(colorOf("DEAT"));
    expect(colorOf("OCCU")).toBe("#999999");
  });

  it("gradue en années, puis en mois et en jours en zoomant", () => {
    const century = ticksFor({ start: 1700, end: 1900 }, 800);
    expect(century.every((t) => t.unit === "year")).toBe(true);
    expect(century.map((t) => t.at)).toContain(1800);
    expect(ticksFor({ start: 1825, end: 1826 }, 800).some((t) => t.unit === "month")).toBe(true);
    expect(ticksFor({ start: 1825.2, end: 1825.25 }, 800).some((t) => t.unit === "day")).toBe(true);
  });

  it("part des dix derniers événements, avec une marge", () => {
    const years = Array.from({ length: 30 }, (_, i) => 1800 + i * 10);
    const d = initialDomain(years);
    expect(d.start).toBeLessThan(2000);
    expect(d.start).toBeGreaterThan(1990);
    expect(d.end).toBeGreaterThan(2090);
  });

  it("range les étiquettes sans chevauchement, au-dessus puis au-dessous", () => {
    const placed = arrangeLabels([
      { cx: 0, width: 100 },
      { cx: 50, width: 100 },
      { cx: 110, width: 100 },
    ]);
    expect(placed[2]).toEqual({ side: "above", level: 0 });
    expect(placed[1]).toEqual({ side: "below", level: 0 });
    expect(placed[0]).toEqual({ side: "above", level: 1 });
    expect(arrangeLabels([{ cx: 0, width: 100 }, { cx: 400, width: 100 }])).toEqual([{ side: "above", level: 0 }, { side: "above", level: 0 }]);
  });
});
