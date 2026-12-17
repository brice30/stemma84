/**
 * Reading genealogical dates as written in GEDCOM ("12 MAR 1790",
 * "ABT 1790", "BEF 1802", "BET 1790 AND 1795", "@#DFRENCH R@ 13 FRIM 2").
 *
 * Each date is turned into a range of days [earliest, latest], so that checks
 * can reason on uncertain dates without false alarms: "vers 1790" may be any
 * day of a few years around 1790, "1790" any day of that year.
 *
 * Only the Gregorian and Julian calendars give a range here; dates of the
 * French republican calendar are recognised (calendar "french") and will be
 * converted by the GEDCOM module.
 */

export type DateQualifier = "exact" | "about" | "estimated" | "calculated" | "before" | "after" | "between" | "from_to";
export type DatePrecision = "day" | "month" | "year";

export interface ParsedDate {
  qualifier: DateQualifier;
  /** Precision of the (first) date: day, month only, or year only. */
  precision: DatePrecision;
  calendar: "gregorian" | "julian" | "french" | "other";
  /** Earliest and latest possible day, as day numbers (days since 1970-01-01). Null when unknown. */
  earliest: number | null;
  latest: number | null;
}

const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

/** Years of doubt around "vers" / "estimé" / "calculé" dates. */
export const APPROXIMATE_YEARS = 5;

export function dayNumber(year: number, month: number, day: number): number {
  const d = new Date(Date.UTC(2000, month - 1, day));
  d.setUTCFullYear(year);
  return Math.floor(d.getTime() / 86400000);
}

function lastDay(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

interface Simple {
  precision: DatePrecision;
  start: number;
  end: number;
}

/** "12 MAR 1790", "MAR 1790" or "1790" (also "1790/91", dual year). */
function parseSimple(text: string): Simple | null {
  const parts = text.trim().split(/\s+/);
  const yearText = parts.pop();
  const year = yearText ? Number.parseInt(yearText, 10) : NaN;
  if (!Number.isFinite(year)) return null;
  const monthText = parts.pop()?.toUpperCase();
  if (!monthText) return { precision: "year", start: dayNumber(year, 1, 1), end: dayNumber(year, 12, 31) };
  const month = MONTHS[monthText];
  if (!month) return null;
  const dayText = parts.pop();
  if (!dayText) return { precision: "month", start: dayNumber(year, month, 1), end: dayNumber(year, month, lastDay(year, month)) };
  const day = Number.parseInt(dayText, 10);
  if (!Number.isFinite(day) || day < 1 || day > 31) return null;
  const n = dayNumber(year, month, day);
  return { precision: "day", start: n, end: n };
}

export function parseGedcomDate(input: string | null | undefined): ParsedDate | null {
  if (!input || !input.trim()) return null;
  let text = input.trim().toUpperCase();
  let calendar: ParsedDate["calendar"] = "gregorian";
  const escape = /@#D([A-Z ]+)@/.exec(text);
  if (escape) {
    const name = escape[1]!.trim();
    calendar = name === "GREGORIAN" ? "gregorian" : name === "JULIAN" ? "julian" : name.startsWith("FRENCH") ? "french" : "other";
    text = text.replace(escape[0], "").trim();
  }
  if (calendar === "french" || calendar === "other") {
    const precision: DatePrecision = text.split(/\s+/).filter((p) => !/^(ABT|EST|CAL|BEF|AFT)$/.test(p)).length >= 3 ? "day" : "year";
    return { qualifier: "exact", precision, calendar, earliest: null, latest: null };
  }

  const approx = APPROXIMATE_YEARS * 365;
  const forms: [RegExp, (m: RegExpExecArray) => ParsedDate | null][] = [
    [/^BET (.+) AND (.+)$/, (m) => range("between", m[1]!, m[2]!)],
    [/^FROM (.+) TO (.+)$/, (m) => range("from_to", m[1]!, m[2]!)],
    [/^(ABT|EST|CAL) (.+)$/, (m) => {
      const s = parseSimple(m[2]!);
      const qualifier = m[1] === "ABT" ? "about" : m[1] === "EST" ? "estimated" : "calculated";
      return s && { qualifier, precision: s.precision, calendar, earliest: s.start - approx, latest: s.end + approx };
    }],
    [/^BEF (.+)$/, (m) => {
      const s = parseSimple(m[1]!);
      return s && { qualifier: "before", precision: s.precision, calendar, earliest: null, latest: s.start - 1 };
    }],
    [/^AFT (.+)$/, (m) => {
      const s = parseSimple(m[1]!);
      return s && { qualifier: "after", precision: s.precision, calendar, earliest: s.end + 1, latest: null };
    }],
    [/^(?:FROM|TO) (.+)$/, (m) => {
      const s = parseSimple(m[1]!);
      return s && { qualifier: "from_to", precision: s.precision, calendar, earliest: s.start, latest: s.end };
    }],
    [/^(.+)$/, (m) => {
      const s = parseSimple(m[1]!);
      return s && { qualifier: "exact", precision: s.precision, calendar, earliest: s.start, latest: s.end };
    }],
  ];

  function range(qualifier: DateQualifier, a: string, b: string): ParsedDate | null {
    const first = parseSimple(a);
    const second = parseSimple(b);
    if (!first || !second) return null;
    return { qualifier, precision: first.precision, calendar, earliest: first.start, latest: second.end };
  }

  for (const [pattern, read] of forms) {
    const match = pattern.exec(text);
    if (match) return read(match);
  }
  return null;
}

/** An exact date to the day: no "vers", "avant"..., and day, month and year all known. */
export function isExactDate(date: ParsedDate | null): boolean {
  return date !== null && date.qualifier === "exact" && date.precision === "day";
}
