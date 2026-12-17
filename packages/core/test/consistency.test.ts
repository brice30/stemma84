// Made-up people and dates only.
import { describe, expect, it } from "vitest";
import { checkFamily, checkPerson, eventState, type CheckedPerson } from "../src/consistency.ts";
import { dateSortKey, isExactDate, parseGedcomDate, shortYear } from "../src/dates.ts";
import { DEFAULT_PREFERENCES, withDefaults } from "../src/preferences.ts";

const T = DEFAULT_PREFERENCES.consistency;
const person = (id: string, sex: "M" | "F", birth: string | null, death: string | null = null): CheckedPerson => ({ id, sex, birth, death });
const codes = (w: { code: string }[]) => w.map((x) => x.code);

describe("dates", () => {
  it("reads exact, partial and uncertain dates", () => {
    expect(parseGedcomDate("12 MAR 1790")).toMatchObject({ qualifier: "exact", precision: "day" });
    expect(parseGedcomDate("MAR 1790")).toMatchObject({ precision: "month" });
    expect(parseGedcomDate("ABT 1790")).toMatchObject({ qualifier: "about", precision: "year" });
    expect(parseGedcomDate("BET 1790 AND 1795")).toMatchObject({ qualifier: "between" });
    expect(parseGedcomDate("BEF 1802")?.earliest).toBeNull();
    expect(parseGedcomDate("@#DFRENCH R@ 13 FRIM 2")).toMatchObject({ calendar: "french", precision: "day" });
    expect(parseGedcomDate("n'importe quoi")).toBeNull();
  });

  it("converts republican dates and builds sort keys", () => {
    expect(dateSortKey("@#DFRENCH R@ 13 FRIM 2")).toBe("1793-12-03");
    expect(dateSortKey("@#DFRENCH R@ 1 VEND 1")).toBe("1792-09-22");
    expect(dateSortKey("@#DFRENCH R@ 1 VEND 4")).toBe("1795-09-23"); // after sextile year III
    expect(dateSortKey("@#DFRENCH R@ 6 COMP 3")).toBe("1795-09-22");
    expect(dateSortKey("12 MAR 1790")).toBe("1790-03-12");
    expect(dateSortKey("MAR 1790")).toBe("1790-03-00");
    expect(dateSortKey("1790")).toBe("1790-00-00");
    expect(dateSortKey("BEF 1802")).toBe("1801-12-31");
    expect(dateSortKey("rien")).toBeNull();
  });

  it("writes short years for lists", () => {
    expect(shortYear("12 MAR 1790")).toBe("1790");
    expect(shortYear("ABT 1890")).toBe("v. 1890");
    expect(shortYear("BEF 3 MAY 1802")).toBe("av. 1802");
    expect(shortYear("AFT 1802")).toBe("ap. 1802");
    expect(shortYear("BET 1826 AND 1828")).toBe("1826-1828");
    expect(shortYear("@#DFRENCH R@ 13 FRIM 2")).toBe("1793");
    expect(shortYear(null)).toBeNull();
  });

  it("tells exact dates apart", () => {
    expect(isExactDate(parseGedcomDate("12 MAR 1790"))).toBe(true);
    expect(isExactDate(parseGedcomDate("1790"))).toBe(false);
    expect(isExactDate(parseGedcomDate("ABT 12 MAR 1790"))).toBe(false);
  });
});

describe("event state for the gauge", () => {
  const criteria = DEFAULT_PREFERENCES.completeness;
  const full = { date: "12 MAR 1790", placeId: "p", citations: ["direct" as const], researchState: "done" as const };

  it("follows the completeness criteria", () => {
    expect(eventState(null, criteria)).toBe("missing");
    expect(eventState(full, criteria)).toBe("complete");
    expect(eventState({ ...full, date: "ABT 1790" }, criteria)).toBe("entered");
    expect(eventState({ ...full, placeId: null }, criteria)).toBe("entered");
    expect(eventState({ ...full, citations: [] }, criteria)).toBe("entered");
    expect(eventState({ ...full, citations: ["negative"] }, criteria)).toBe("entered");
    expect(eventState({ ...full, researchState: "in_progress" }, criteria)).toBe("entered");
    expect(eventState({ ...full, citations: ["indirect"] }, { ...criteria, directEvidenceOnly: true })).toBe("entered");
  });

  it("with no criterion, an entered event is complete", () => {
    const none = { exactDate: false, placeGiven: false, sourceAttached: false, directEvidenceOnly: false, researchFinished: false };
    expect(eventState({ date: null, placeId: null, citations: [], researchState: "to_do" }, none)).toBe("complete");
  });
});

describe("consistency checks", () => {
  it("finds a death before the birth and a very old age", () => {
    expect(codes(checkPerson(person("a", "M", "1800", "1790"), T))).toEqual(["death_before_birth"]);
    expect(codes(checkPerson(person("a", "F", "1700", "1820"), T))).toEqual(["too_old_at_death"]);
    expect(checkPerson(person("a", "F", "ABT 1700", "1795"), T)).toEqual([]); // could be 100 or less
  });

  it("checks the parents' age and births after a death", () => {
    const w = checkFamily(
      {
        father: person("f", "M", "1790", "1 JAN 1830"),
        mother: person("m", "F", "1800", "1 JUN 1840"),
        union: "1815",
        children: [person("c1", "M", "1806"), person("c2", "F", "1860"), person("c3", "M", "1 MAR 1831")],
      },
      T,
    );
    expect(codes(w)).toEqual(
      expect.arrayContaining(["parent_too_young", "parent_too_old", "born_after_mother_death", "born_long_after_father_death"]),
    );
  });

  it("checks births too close, except twins", () => {
    const family = (second: string) => ({
      father: null,
      mother: person("m", "F", "1800"),
      union: null,
      children: [person("c1", "M", "1 JAN 1830"), person("c2", "F", second)],
    });
    expect(codes(checkFamily(family("1 MAY 1830"), T))).toEqual(["births_too_close"]);
    expect(checkFamily(family("1 JAN 1830"), T)).toEqual([]); // twins, same day
    expect(checkFamily(family("1 JAN 1832"), T)).toEqual([]);
  });

  it("checks the union: age, before birth, after death, age gap", () => {
    const w = checkFamily({ father: person("f", "M", "1750"), mother: person("m", "F", "1800"), union: "1810", children: [] }, T);
    expect(codes(w)).toEqual(expect.arrayContaining(["married_too_young", "spouse_age_gap"]));
    const late = checkFamily({ father: person("f", "M", "1780", "1820"), mother: null, union: "1825", children: [] }, T);
    expect(codes(late)).toEqual(["married_after_death"]);
  });
});

describe("preferences", () => {
  it("completes stored preferences with the defaults and ignores bad values", () => {
    const p = withDefaults({ general: { nameSearch: "contains", autoComplete: "oui" }, unknown: 1 });
    expect(p.general.nameSearch).toBe("contains");
    expect(p.general.autoComplete).toBe(true);
    expect(p.consistency.maxSpouseAgeGap).toBe(30);
    expect("unknown" in p).toBe(false);
  });
});
