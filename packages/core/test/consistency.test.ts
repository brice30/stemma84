// Made-up people and dates only.
import { describe, expect, it } from "vitest";
import { checkFamily, checkPerson, eventState, type CheckedPerson } from "../src/consistency.ts";
import { dateForInput, dateSortKey, dayNumber, fromRepublican, isExactDate, longDate, parseDateInput, parseGedcomDate, parseRepublicanText, REPUBLICAN_FIRST_DAY, REPUBLICAN_LAST_DAY, shortYear, toRepublican } from "../src/dates.ts";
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

describe("republican calendar", () => {
  it("converts both ways over the years it was used", () => {
    expect(toRepublican(dayNumber(1792, 9, 22))).toEqual({ year: 1, month: 1, day: 1 });
    expect(toRepublican(dayNumber(1793, 12, 3))).toEqual({ year: 2, month: 3, day: 13 });
    expect(toRepublican(dayNumber(1795, 9, 22))).toEqual({ year: 3, month: 13, day: 6 }); // sextile year III
    expect(toRepublican(dayNumber(1805, 12, 31))).toEqual({ year: 14, month: 4, day: 10 });
    expect(toRepublican(dayNumber(1806, 1, 1))).toBeNull();
    expect(toRepublican(dayNumber(1792, 9, 21))).toBeNull();
    for (let n = REPUBLICAN_FIRST_DAY; n <= REPUBLICAN_LAST_DAY; n += 7) expect(fromRepublican(toRepublican(n)!)).toBe(n);
    expect(fromRepublican({ year: 2, month: 13, day: 6 })).toBeNull(); // year II had 5 complementary days
  });

  it("writes dates in full, with the other calendar in the period", () => {
    expect(shortYear("ABT @#DFRENCH R@ 13 FRIM 2")).toBe("v. 1793");
    expect(shortYear("BEF @#DFRENCH R@ 2")).toBe("av. 1793");
    expect(shortYear("BET @#DFRENCH R@ 2 AND @#DFRENCH R@ 4")).toBe("1793-1796");
    expect(shortYear("@#DFRENCH R@ 13 FRIM 2")).toBe("1793");
    expect(longDate("12 MAR 1825")).toBe("12 mars 1825");
    expect(longDate("ABT 1890")).toBe("vers 1890");
    expect(longDate("BET 1790 AND 1795")).toBe("entre 1790 et 1795");
    expect(longDate("@#DFRENCH R@ 13 FRIM 2")).toBe("13 frimaire an II (3 décembre 1793)");
    expect(longDate("@#DFRENCH R@ GERM 11")).toBe("germinal an XI");
    expect(longDate("3 DEC 1793")).toBe("3 décembre 1793 (13 frimaire an II)");
    expect(longDate("1 JAN 1806")).toBe("1er janvier 1806");
    expect(longDate("illisible")).toBe("illisible");
  });

  it("reads republican dates typed in words", () => {
    expect(parseRepublicanText("13 frimaire an II")).toBe("@#DFRENCH R@ 13 FRIM 2");
    expect(parseRepublicanText("13 Frimaire an 2")).toBe("@#DFRENCH R@ 13 FRIM 2");
    expect(parseRepublicanText("1er vendemiaire an III")).toBe("@#DFRENCH R@ 1 VEND 3");
    expect(parseRepublicanText("germinal an XI")).toBe("@#DFRENCH R@ GERM 11");
    expect(parseRepublicanText("an IV")).toBe("@#DFRENCH R@ 4");
    expect(parseRepublicanText("6e jour complémentaire an III")).toBe("@#DFRENCH R@ 6 COMP 3");
    expect(parseRepublicanText("6e jour complémentaire an II")).toBeNull();
    expect(parseRepublicanText("13 brumaire 1793")).toBeNull();
    expect(parseRepublicanText("31 frimaire an II")).toBeNull();
  });
});

describe("dates typed in French", () => {
  it("ne lit pas un bloc de chiffres déjà enregistré comme une année", () => {
    expect(parseGedcomDate("14051989")).toBeNull();
    expect(dateSortKey("14051989")).toBeNull();
  });

  it("turns what is typed into GEDCOM", () => {
    const cases: [string, string | null][] = [
      ["12 mars 1825", "12 MAR 1825"],
      ["1er Janvier 1800", "1 JAN 1800"],
      ["mars 1825", "MAR 1825"],
      ["1825", "1825"],
      ["12/03/1825", "12 MAR 1825"],
      ["03/1825", "MAR 1825"],
      ["1825-03-12", "12 MAR 1825"],
      ["vers 1890", "ABT 1890"],
      ["v. 1890", "ABT 1890"],
      ["avant 1802", "BEF 1802"],
      ["ap. 12 août 1802", "AFT 12 AUG 1802"],
      ["entre 1790 et 1795", "BET 1790 AND 1795"],
      ["de mars 1820 à 1830", "FROM MAR 1820 TO 1830"],
      ["13 frimaire an II", "@#DFRENCH R@ 13 FRIM 2"],
      ["vers an III", "ABT @#DFRENCH R@ 3"],
      ["entre an II et an IV", "BET @#DFRENCH R@ 2 AND @#DFRENCH R@ 4"],
      ["ABT 1890", "ABT 1890"],
      ["avril 1825", "APR 1825"],
      ["vendémiaire an II", "@#DFRENCH R@ VEND 2"],
      ["v 1890", "ABT 1890"],
      ["~1890", "ABT 1890"],
      ["av.1802", "BEF 1802"],
      ["", ""],
      ["31 février 1825", null],
      ["demain", null],
      // Huit chiffres d'un bloc : une date, jour d'abord, ou année d'abord si c'est la seule lecture possible.
      ["14051989", "14 MAY 1989"],
      ["vers 14051989", "ABT 14 MAY 1989"],
      ["19890514", "14 MAY 1989"],
      ["31021989", null],
      ["99999999", null],
      // Siècle inconnu, année trop courte, jour qui n'existe pas.
      ["140589", null],
      ["14", null],
      ["BET 14051989 AND 1990", "BET 14 MAY 1989 AND 1990"],
      ["31 FEB 1825", null],
      ["12 MAR 1825", "12 MAR 1825"],
      ["BET MAR 1790 AND 1795", "BET MAR 1790 AND 1795"],
    ];
    for (const [typed, gedcom] of cases) expect(parseDateInput(typed), typed).toBe(gedcom);
    expect(parseDateInput("03/12/1825", "month_day_year")).toBe("12 MAR 1825");
    expect(parseDateInput("05141989", "month_day_year")).toBe("14 MAY 1989");
    // A stored date shown in a field reads back the same.
    for (const gedcom of ["12 MAR 1825", "1 JAN 1800", "ABT 1890", "EST 1790", "CAL 1790", "BEF 1802", "AFT 12 AUG 1802", "BET 1790 AND 1795", "FROM MAR 1820 TO 1830", "FROM 1820", "TO 1830", "@#DFRENCH R@ 13 FRIM 2", "@#DFRENCH R@ 6 COMP 3", "BET @#DFRENCH R@ 2 AND @#DFRENCH R@ 4", "3 DEC 1793", "@#DJULIAN@ 3 FEB 1580"]) {
      expect(parseDateInput(dateForInput(gedcom)), gedcom).toBe(gedcom);
    }
    expect(dateForInput("@#DFRENCH R@ 13 FRIM 2")).toBe("13 frimaire an II");
    expect(dateForInput("3 DEC 1793")).toBe("3 décembre 1793");
    // What is stored can be read back.
    expect(longDate(parseDateInput("entre an II et an IV"))).toBe("entre an II et an IV");
    expect(parseGedcomDate("BET @#DFRENCH R@ 2 AND @#DFRENCH R@ 4")?.calendar).toBe("french");
  });
});
