// Dates en toutes lettres en français et en anglais, et saisie dans les deux langues.
import { describe, expect, it } from "vitest";
import { dateForInput, gregorianText, longDate, parseDateInput, republicanText } from "../src/index.ts";

describe("dates in English", () => {
  it("writes dates out in English, the French ones unchanged", () => {
    const cases: [string, string, string][] = [
      ["12 MAR 1825", "12 mars 1825", "12 March 1825"],
      ["1 MAY 1861", "1er mai 1861", "1 May 1861"],
      ["ABT 1890", "vers 1890", "about 1890"],
      ["BET 1790 AND 1795", "entre 1790 et 1795", "between 1790 and 1795"],
      ["FROM 1820 TO 1830", "de 1820 à 1830", "from 1820 to 1830"],
      ["BEF 1802", "avant 1802", "before 1802"],
      ["@#DFRENCH R@ 13 FRIM 2", "13 frimaire an II (3 décembre 1793)", "13 Frimaire Year II (3 December 1793)"],
      ["@#DJULIAN@ 3 JAN 1580", "3 janvier 1580 (julien)", "3 January 1580 (Julian)"],
    ];
    for (const [gedcom, fr, en] of cases) {
      expect(longDate(gedcom)).toBe(fr);
      expect(longDate(gedcom, true, "en")).toBe(en);
    }
    expect(gregorianText({ year: 1793, month: 12, day: 1 }, "en")).toBe("1 December 1793");
    expect(republicanText({ year: 2, month: 3, day: 13 }, "en")).toBe("13 Frimaire Year II");
  });

  it("reads dates typed in English as well as in French", () => {
    const cases: [string, string][] = [
      ["March 12, 1825", "12 MAR 1825"],
      ["12th March 1825", "12 MAR 1825"],
      ["1st May 1861", "1 MAY 1861"],
      ["about 1890", "ABT 1890"],
      ["c. 1890", "ABT 1890"],
      ["between 1790 and 1795", "BET 1790 AND 1795"],
      ["from 1820 to 1830", "FROM 1820 TO 1830"],
      ["before May 1802", "BEF MAY 1802"],
      ["after 1802", "AFT 1802"],
      ["estimated 1790", "EST 1790"],
      ["until 1830", "TO 1830"],
      ["13 Frimaire Year II", "@#DFRENCH R@ 13 FRIM 2"],
      ["12 mars 1825", "12 MAR 1825"],
      ["av. 1802", "BEF 1802"],
      ["avril 1802", "APR 1802"],
    ];
    for (const [typed, gedcom] of cases) expect(parseDateInput(typed), typed).toBe(gedcom);
  });

  it("puts a date back in its field in the chosen language", () => {
    expect(dateForInput("ABT 1890", "en")).toBe("about 1890");
    expect(dateForInput("@#DFRENCH R@ 13 FRIM 2", "en")).toBe("13 Frimaire Year II");
    expect(dateForInput("1 MAY 1861")).toBe("1er mai 1861");
  });
});
