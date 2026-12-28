/**
 * Reading genealogical dates as written in GEDCOM ("12 MAR 1790",
 * "ABT 1790", "BEF 1802", "BET 1790 AND 1795", "@#DFRENCH R@ 13 FRIM 2").
 *
 * Each date is turned into a range of days [earliest, latest], so that checks
 * can reason on uncertain dates without false alarms: "vers 1790" may be any
 * day of a few years around 1790, "1790" any day of that year.
 *
 * Gregorian and French republican dates ("@#DFRENCH R@ 13 FRIM 2", used in
 * French records from 1793 to 1805) give a range. Julian and other calendars
 * are recognised but give no range.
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

/** Months of the French republican calendar, as GEDCOM writes them; COMP = complementary days. */
const FRENCH_MONTHS: Record<string, number> = {
  VEND: 1, BRUM: 2, FRIM: 3, NIVO: 4, PLUV: 5, VENT: 6, GERM: 7, FLOR: 8, PRAI: 9, MESS: 10, THER: 11, FRUC: 12, COMP: 13,
};

/**
 * First day of a republican year, as a day number. Year I began on
 * 22 September 1792; years III, VII and XI had 366 days (sextile years), as
 * the calendar was applied until it was abolished at the end of year XIV.
 */
function frenchYearStart(year: number): number {
  let day = dayNumber(1792, 9, 22);
  for (let y = 1; y < year; y++) day += y % 4 === 3 ? 366 : 365;
  return day;
}

/** "13 FRIM 2", "FRIM 2" or "2" in the republican calendar. */
function parseFrench(text: string): Simple | null {
  const parts = text.trim().split(/\s+/);
  const year = Number.parseInt(parts.pop() ?? "", 10);
  if (!Number.isFinite(year) || year < 1 || year > 20) return null;
  const start = frenchYearStart(year);
  const yearEnd = frenchYearStart(year + 1) - 1;
  const monthText = parts.pop()?.toUpperCase();
  if (!monthText) return { precision: "year", start, end: yearEnd };
  const month = FRENCH_MONTHS[monthText];
  if (!month) return null;
  const monthStart = start + (month - 1) * 30;
  const monthEnd = Math.min(monthStart + 29, yearEnd);
  const dayText = parts.pop();
  if (!dayText) return { precision: "month", start: monthStart, end: monthEnd };
  const day = Number.parseInt(dayText, 10);
  if (!Number.isFinite(day) || day < 1 || monthStart + day - 1 > monthEnd) return null;
  return { precision: "day", start: monthStart + day - 1, end: monthStart + day - 1 };
}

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
function parseGregorian(text: string): Simple | null {
  const parts = text.trim().split(/\s+/);
  const yearText = parts.pop();
  const year = yearText ? Number.parseInt(yearText, 10) : NaN;
  // Plus de quatre chiffres : pas une année, mais une date tapée d'un bloc (« 14051989 »).
  if (!Number.isFinite(year) || year > 9999) return null;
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
    // Every escape goes: "BET @#DFRENCH R@ 2 AND @#DFRENCH R@ 3" has one per date.
    text = text.split(escape[0]).join(" ").replace(/\s+/g, " ").trim();
  }
  if (calendar === "julian" || calendar === "other") {
    const precision: DatePrecision = text.split(/\s+/).filter((p) => !/^(ABT|EST|CAL|BEF|AFT)$/.test(p)).length >= 3 ? "day" : "year";
    return { qualifier: "exact", precision, calendar, earliest: null, latest: null };
  }

  const approx = APPROXIMATE_YEARS * 365;
  const parseSimple = calendar === "french" ? parseFrench : parseGregorian;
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
/**
 * Sort key of a date: "YYYY-MM-DD" of its earliest possible day, with "00" for
 * an unknown month or day ("1790-00-00" for "1790"), so that dates written
 * differently still sort in time order. Null when the date cannot be placed.
 */
export function dateSortKey(input: string | null | undefined): string | null {
  const d = parseGedcomDate(input);
  if (!d) return null;
  const day = d.earliest ?? d.latest;
  if (day === null) return null;
  const date = new Date(day * 86400000);
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  if (d.qualifier === "exact" && d.precision === "year") return `${y}-00-00`;
  if (d.qualifier === "exact" && d.precision === "month") return `${y}-${m}-00`;
  return `${y}-${m}-${dd}`;
}

export function isExactDate(date: ParsedDate | null): boolean {
  return date !== null && date.qualifier === "exact" && date.precision === "day";
}

/**
 * Short year for lists, as written: "1790", "v. 1790" (about, estimated,
 * calculated), "av. 1802", "ap. 1802", "1790-1795" (between). Republican
 * dates are shown in the Gregorian year. Null when there is no year.
 */
export function shortYear(input: string | null | undefined): string | null {
  const d = parseGedcomDate(input);
  if (!d) return null;
  const year = (day: number | null) => (day === null ? null : String(new Date(day * 86400000).getUTCFullYear()));
  // Republican dates: the Gregorian years of the dates as written, without the margin of "vers".
  const approx = APPROXIMATE_YEARS * 365;
  const written =
    d.calendar === "french"
      ? (d.qualifier === "about" || d.qualifier === "estimated" || d.qualifier === "calculated"
          ? [year(d.earliest === null ? null : d.earliest + approx)]
          : d.qualifier === "before"
            ? [year(d.latest === null ? null : d.latest + 1)]
            : d.qualifier === "after"
              ? [year(d.earliest === null ? null : d.earliest - 1)]
              : [year(d.earliest), year(d.latest)]
        ).filter((y): y is string => y !== null)
      : [...(input ?? "").matchAll(/\b(\d{3,4})\b/g)].map((m) => m[1]!);
  if (d.calendar === "french" && d.qualifier === "exact") return written[0] ?? null;
  const first = written[0] ?? null;
  switch (d.qualifier) {
    case "about":
    case "estimated":
    case "calculated":
      return first && `v. ${first}`;
    case "before":
      return first && `av. ${first}`;
    case "after":
      return first && `ap. ${first}`;
    case "between":
    case "from_to":
      return written.length > 1 && written[0] !== written[written.length - 1] ? `${written[0]}-${written[written.length - 1]}` : first;
    default:
      return written[written.length - 1] ?? null;
  }
}

// ---------------------------------------------------------------------------
// Dates written out in full, for the person record, in French or English.
// ---------------------------------------------------------------------------

/** Language of dates written out: French (default) or English. */
export type DateLanguage = "fr" | "en";

const MONTH_NAMES = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const ENGLISH_MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FRENCH_MONTH_NAMES = [
  "vendémiaire", "brumaire", "frimaire", "nivôse", "pluviôse", "ventôse",
  "germinal", "floréal", "prairial", "messidor", "thermidor", "fructidor", "jours complémentaires",
];
/** In English, the republican months keep their French names, capitalised. */
const ENGLISH_REPUBLICAN_MONTHS = [...FRENCH_MONTH_NAMES.slice(0, 12).map((m) => m[0]!.toUpperCase() + m.slice(1)), "complementary days"];

const monthName = (month: number, lang: DateLanguage) => (lang === "en" ? ENGLISH_MONTH_NAMES : MONTH_NAMES)[month - 1]!;
const republicanMonthName = (month: number, lang: DateLanguage) => (lang === "en" ? ENGLISH_REPUBLICAN_MONTHS : FRENCH_MONTH_NAMES)[month - 1]!;
/** "1er" in French for the first of the month; the bare number otherwise. */
const dayText = (n: number, lang: DateLanguage) => (n === 1 && lang === "fr" ? "1er" : String(n));
const yearWord = (lang: DateLanguage) => (lang === "en" ? "Year" : "an");

/** Qualifiers of a date written out: "vers 1890" / "about 1890". */
const QUALIFIERS: Record<DateLanguage, Record<string, string>> = {
  fr: { between: "entre $1 et $2", fromTo: "de $1 à $2", from: "depuis $1", to: "jusqu'à $1", abt: "vers $1", est: "estimé $1", cal: "calculé $1", bef: "avant $1", aft: "après $1", julian: " (julien)" },
  en: { between: "between $1 and $2", fromTo: "from $1 to $2", from: "from $1", to: "until $1", abt: "about $1", est: "estimated $1", cal: "calculated $1", bef: "before $1", aft: "after $1", julian: " (Julian)" },
};

/** Roman numerals for the republican years (I to XIV, a few more for safety). */
function roman(n: number): string {
  const table: [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [value, letters] of table) while (n >= value) { out += letters; n -= value; }
  return out;
}

function gregorianDay(day: number, lang: DateLanguage): string {
  const d = new Date(day * 86400000);
  return `${dayText(d.getUTCDate(), lang)} ${monthName(d.getUTCMonth() + 1, lang)} ${d.getUTCFullYear()}`;
}

/** One date without qualifier: "12 mars 1825", "13 frimaire an II (3 décembre 1793)". */
function longSimple(text: string, calendar: ParsedDate["calendar"], equivalent: boolean, lang: DateLanguage): string {
  const parts = text.trim().split(/\s+/);
  if (calendar === "french") {
    const s = parseFrench(text);
    const year = Number.parseInt(parts[parts.length - 1] ?? "", 10);
    const month = parts.length >= 2 ? FRENCH_MONTHS[parts[parts.length - 2]!.toUpperCase()] : undefined;
    const day = parts.length >= 3 ? Number.parseInt(parts[0]!, 10) : null;
    if (!s || !Number.isFinite(year)) return text;
    const written =
      month && day
        ? republicanText({ year, month, day }, lang)
        : [month ? republicanMonthName(month, lang) : null, `${yearWord(lang)} ${roman(year)}`].filter(Boolean).join(" ");
    return s.precision === "day" && equivalent ? `${written} (${gregorianDay(s.start, lang)})` : written;
  }
  const out = parts.map((p) => {
    const month = MONTHS[p.toUpperCase()];
    if (month) return monthName(month, lang);
    return p;
  });
  if (out.length === 3 && out[0] === "1" && lang === "fr") out[0] = "1er";
  return out.join(" ") + (calendar === "julian" ? QUALIFIERS[lang].julian! : "");
}

/**
 * Date written out in full, as shown on the person record: "12 mars 1825",
 * "vers 1890", "avant 1802", "entre 1790 et 1795", "13 frimaire an II
 * (3 décembre 1793)". A date that cannot be read is returned as written.
 * In English: "12 March 1825", "about 1890", "13 Frimaire Year II (3 December 1793)".
 */
export function longDate(input: string | null | undefined, equivalent = true, lang: DateLanguage = "fr"): string | null {
  if (!input || !input.trim()) return null;
  if (!parseGedcomDate(input)) return input.trim();
  let text = input.trim().toUpperCase();
  let calendar: ParsedDate["calendar"] = "gregorian";
  const escape = /@#D([A-Z ]+)@/.exec(text);
  if (escape) {
    const name = escape[1]!.trim();
    calendar = name === "GREGORIAN" ? "gregorian" : name === "JULIAN" ? "julian" : name.startsWith("FRENCH") ? "french" : "other";
    // Every escape goes: "BET @#DFRENCH R@ 2 AND @#DFRENCH R@ 3" has one per date.
    text = text.split(escape[0]).join(" ").replace(/\s+/g, " ").trim();
  }
  if (calendar === "other") return input.trim();
  const simple = (s: string) => longSimple(s, calendar, equivalent, lang);
  const q = QUALIFIERS[lang];
  const fill = (pattern: string, ...dates: string[]) => pattern.replace(/\$(\d)/g, (_, i: string) => simple(dates[Number(i) - 1]!));
  let m: RegExpExecArray | null;
  if ((m = /^BET (.+) AND (.+)$/.exec(text))) return fill(q.between!, m[1]!, m[2]!);
  if ((m = /^FROM (.+) TO (.+)$/.exec(text))) return fill(q.fromTo!, m[1]!, m[2]!);
  if ((m = /^FROM (.+)$/.exec(text))) return fill(q.from!, m[1]!);
  if ((m = /^TO (.+)$/.exec(text))) return fill(q.to!, m[1]!);
  if ((m = /^ABT (.+)$/.exec(text))) return fill(q.abt!, m[1]!);
  if ((m = /^EST (.+)$/.exec(text))) return fill(q.est!, m[1]!);
  if ((m = /^CAL (.+)$/.exec(text))) return fill(q.cal!, m[1]!);
  if ((m = /^BEF (.+)$/.exec(text))) return fill(q.bef!, m[1]!);
  if ((m = /^AFT (.+)$/.exec(text))) return fill(q.aft!, m[1]!);
  const parsed = parseGedcomDate(input);
  if (equivalent && calendar === "gregorian" && parsed?.precision === "day" && parsed.earliest !== null) {
    const republican = toRepublican(parsed.earliest);
    if (republican) return `${simple(text)} (${republicanText(republican, lang)})`;
  }
  return simple(text);
}

// ---------------------------------------------------------------------------
// French republican calendar: conversion both ways, and dates typed in words.
// ---------------------------------------------------------------------------

export interface RepublicanDate {
  /** Year of the Republic: 1 for year I. */
  year: number;
  /** 1 (vendémiaire) to 12 (fructidor), 13 for the complementary days. */
  month: number;
  day: number;
}

export interface CalendarDay {
  year: number;
  month: number;
  day: number;
}

/** First and last day the calendar was used: 22 September 1792 to 31 December 1805. */
export const REPUBLICAN_FIRST_DAY = dayNumber(1792, 9, 22);
export const REPUBLICAN_LAST_DAY = dayNumber(1805, 12, 31);

/** Republican date of a day number, or null outside the years the calendar was used. */
export function toRepublican(day: number): RepublicanDate | null {
  if (day < REPUBLICAN_FIRST_DAY || day > REPUBLICAN_LAST_DAY) return null;
  let year = 1;
  while (frenchYearStart(year + 1) <= day) year++;
  const offset = day - frenchYearStart(year);
  return { year, month: Math.floor(offset / 30) + 1, day: (offset % 30) + 1 };
}

/** Day number of a republican date, or null when it does not exist. */
export function fromRepublican(date: RepublicanDate): number | null {
  if (date.year < 1 || date.year > 20 || date.month < 1 || date.month > 13 || date.day < 1 || date.day > 30) return null;
  const n = frenchYearStart(date.year) + (date.month - 1) * 30 + date.day - 1;
  return n < frenchYearStart(date.year + 1) ? n : null;
}

/** Day number to year, month, day (Gregorian). */
export function calendarDay(day: number): CalendarDay {
  const d = new Date(day * 86400000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** "13 frimaire an II", "5e jour complémentaire an III". */
export function republicanText(date: RepublicanDate, lang: DateLanguage = "fr"): string {
  if (date.month === 13) return `${date.day === 1 ? "1er" : `${date.day}e`} jour complémentaire an ${roman(date.year)}`;
  return `${dayText(date.day, lang)} ${republicanMonthName(date.month, lang)} ${yearWord(lang)} ${roman(date.year)}`;
}

/** "3 décembre 1793". */
export function gregorianText(date: CalendarDay, lang: DateLanguage = "fr"): string {
  return `${dayText(date.day, lang)} ${monthName(date.month, lang)} ${date.year}`;
}

const foldText = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

function readRoman(text: string): number | null {
  const values: Record<string, number> = { I: 1, V: 5, X: 10 };
  const letters = text.toUpperCase();
  if (!/^[IVX]+$/.test(letters)) return null;
  let total = 0;
  for (let i = 0; i < letters.length; i++) {
    const v = values[letters[i]!]!;
    const next = values[letters[i + 1] ?? ""] ?? 0;
    total += v < next ? -v : v;
  }
  return total;
}

const GEDCOM_FRENCH_MONTHS = Object.keys(FRENCH_MONTHS);

/**
 * A republican date typed in words, turned into GEDCOM: "13 frimaire an II",
 * "13 frimaire an 2", "frimaire an II", "an II", "3e jour complémentaire an
 * III", with or without accents. Null when the text is not such a date.
 */
export function parseRepublicanText(input: string): string | null {
  // L'anglais revient au français : « 13 Frimaire Year II », « 2nd complementary day Year III ».
  const text = foldText(input)
    .replace(/\s+/g, " ")
    .replace(/\byear\b/, "an")
    .replace(/\bcomplementary days?\b/, "jour complementaire")
    .replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/, "$1");
  const m = /^(?:(1er|\d{1,2})(?:e|eme)? )?(?:([a-z]+(?: complementaire)?|sans-?culottides?) )?an ([ivx]+|\d{1,2})$/.exec(text);
  if (!m) return null;
  const year = /^\d+$/.test(m[3]!) ? Number(m[3]) : readRoman(m[3]!);
  if (!year || year < 1 || year > 14) return null;
  let month: number | undefined;
  if (m[2]) {
    if (/complementaire|culottide/.test(m[2])) month = 13;
    else {
      const index = FRENCH_MONTH_NAMES.findIndex((name) => foldText(name) === m[2]);
      if (index === -1) return null;
      month = index + 1;
    }
  }
  const day = m[1] ? (m[1] === "1er" ? 1 : Number(m[1])) : undefined;
  if (day !== undefined && month === undefined) return null;
  if (month !== undefined && day !== undefined && fromRepublican({ year, month, day }) === null) return null;
  return ["@#DFRENCH R@", day, month ? GEDCOM_FRENCH_MONTHS[month - 1] : undefined, year].filter((x) => x !== undefined).join(" ");
}

// ---------------------------------------------------------------------------
// Dates typed by the user, in French, turned into GEDCOM.
// ---------------------------------------------------------------------------

const MONTH_WORDS: Record<string, string> = {
  janvier: "JAN", janv: "JAN", jan: "JAN",
  fevrier: "FEB", fevr: "FEB", fev: "FEB",
  mars: "MAR", mar: "MAR",
  avril: "APR", avr: "APR",
  mai: "MAY",
  juin: "JUN",
  juillet: "JUL", juil: "JUL",
  aout: "AUG",
  septembre: "SEP", sept: "SEP", sep: "SEP",
  octobre: "OCT", oct: "OCT",
  novembre: "NOV", nov: "NOV",
  decembre: "DEC", dec: "DEC",
  // Anglais (les abréviations communes, « mar », « sep »… , sont déjà là).
  january: "JAN", february: "FEB", feb: "FEB", march: "MAR", april: "APR", apr: "APR", may: "MAY",
  june: "JUN", jun: "JUN", july: "JUL", jul: "JUL", august: "AUG", aug: "AUG", september: "SEP",
  october: "OCT", november: "NOV", december: "DEC",
};
const GEDCOM_MONTHS = Object.keys(MONTHS);

/** One date without qualifier, typed in French: GEDCOM, or null. */
function simpleInput(text: string, order: "day_month_year" | "month_day_year"): string | null {
  const t = foldText(text).replace(/\./g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (/\b(?:an|year)\b/.test(t)) return parseRepublicanText(t);
  // Numbers only: 12/03/1825, 12-03-1825, 03/1825, 1825-03-12.
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(t);
  if (m) return checked(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[-/ ](\d{1,2})[-/ ](\d{3,4})$/.exec(t);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return order === "day_month_year" ? checked(a, b, Number(m[3])) : checked(b, a, Number(m[3]));
  }
  m = /^(\d{1,2})[-/](\d{3,4})$/.exec(t);
  if (m) return checked(null, Number(m[1]), Number(m[2]));
  // Huit chiffres d'un bloc : 14051989, ou 19890514 quand la première lecture est impossible.
  if (/^\d{8}$/.test(t)) {
    const n = (from: number, to: number) => Number(t.slice(from, to));
    const read = (day: number, month: number, year: number) => (year >= 1000 ? checked(day, month, year) : null);
    return (order === "day_month_year" ? read(n(0, 2), n(2, 4), n(4, 8)) : read(n(2, 4), n(0, 2), n(4, 8))) ?? read(n(6, 8), n(4, 6), n(0, 4));
  }
  m = /^(\d{3,4})$/.exec(t);
  if (m) return m[1]!;
  // Words: 12 mars 1825, 1er mars 1825, mars 1825 ; en anglais : 12th March 1825, March 12, 1825.
  const words = t.replace(/,/g, " ").replace(/\s+/g, " ").replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/g, "$1");
  m = /^(?:(1er|\d{1,2}) )?([a-z]+) (\d{3,4})$/.exec(words);
  if (m) {
    const month = MONTH_WORDS[m[2]!];
    if (!month) return null;
    const day = m[1] ? (m[1] === "1er" ? 1 : Number(m[1])) : null;
    return checked(day, GEDCOM_MONTHS.indexOf(month) + 1, Number(m[3]));
  }
  m = /^([a-z]+) (\d{1,2}) (\d{3,4})$/.exec(words);
  if (m) {
    const month = MONTH_WORDS[m[1]!];
    return month ? checked(Number(m[2]), GEDCOM_MONTHS.indexOf(month) + 1, Number(m[3])) : null;
  }
  return null;
}

function checked(day: number | null, month: number, year: number): string | null {
  if (month < 1 || month > 12) return null;
  if (day !== null && (day < 1 || day > lastDay(year, month))) return null;
  return [day, GEDCOM_MONTHS[month - 1], year].filter((x) => x !== null).join(" ");
}

/** Une date GEDCOM tapée telle quelle : chaque année a 3 ou 4 chiffres, chaque jour existe. */
function strictGedcom(text: string): boolean {
  if (!parseGedcomDate(text)) return false;
  if (text.includes("@#")) return true;
  return text
    .split(/\b(?:BET|AND|FROM|TO|ABT|EST|CAL|BEF|AFT)\b/)
    .map((s) => s.trim())
    .filter(Boolean)
    .every((s) => {
      const m = /^(?:(?:(\d{1,2}) +)?([A-Z]{3}) +)?(\d{3,4})$/.exec(s);
      return m !== null && (!m[2] || checked(m[1] ? Number(m[1]) : null, GEDCOM_MONTHS.indexOf(m[2]) + 1, Number(m[3])) !== null);
    });
}

/**
 * A date as typed in a date field, turned into GEDCOM. Accepts:
 * "12 mars 1825", "1er mars 1825", "mars 1825", "1825", "12/03/1825"
 * (day first, or month first per the preference), "vers 1890", "v. 1890",
 * "avant 1802", "après 1802", "estimé 1790", "calculé 1790", "entre 1790 et
 * 1795", "de 1820 à 1830", "13 frimaire an II", "vers an III", and dates
 * already in GEDCOM ("ABT 1890"). Eight figures in one block are
 * read as a date ("14051989" is 14 May 1989). Empty text gives "", unreadable text null.
 */
export function parseDateInput(input: string, order: "day_month_year" | "month_day_year" = "day_month_year"): string | null {
  const raw = input.trim();
  if (!raw) return "";
  // Already GEDCOM (English month abbreviations, ABT/BEF/AFT...).
  if (/^[A-Z0-9 @#]+$/.test(raw) && strictGedcom(raw)) return raw.replace(/\s+/g, " ");
  const t = foldText(raw).replace(/\s+/g, " ");
  const one = (s: string) => simpleInput(s, order);
  const join = (prefix: string, ...dates: (string | null)[]) => (dates.every(Boolean) ? prefix.replace(/\$(\d)/g, (_, i: string) => dates[Number(i) - 1]!) : null);
  let m: RegExpExecArray | null;
  // Français ou anglais : « entre 1790 et 1795 » / « between 1790 and 1795 »…
  if ((m = /^(?:entre|between|bet) (.+) (?:et|and) (.+)$/.exec(t))) return join("BET $1 AND $2", one(m[1]!), one(m[2]!));
  if ((m = /^(?:de|du|from) (.+) (?:a|au|to) (.+)$/.exec(t))) return join("FROM $1 TO $2", one(m[1]!), one(m[2]!));
  if ((m = /^(?:depuis|from|since) (.+)$/.exec(t))) return join("FROM $1", one(m[1]!));
  if ((m = /^(?:jusqu'?(?:a|au)|until|till|to) (.+)$/.exec(t))) return join("TO $1", one(m[1]!));
  // A qualifier is a whole word, followed by a dot or a space: "avril" is not "av.".
  if ((m = /^(?:(?:vers|environ|env|v|ca|circa|about|abt|c)(?:\.\s*|\s+)|~\s*)(.+)$/.exec(t))) return join("ABT $1", one(m[1]!));
  if ((m = /^(?:estime|estimated|est)(?:\.\s*|\s+)(.+)$/.exec(t))) return join("EST $1", one(m[1]!));
  if ((m = /^(?:calcule|calculated|cal)(?:\.\s*|\s+)(.+)$/.exec(t))) return join("CAL $1", one(m[1]!));
  if ((m = /^(?:avant|av|before|bef)(?:\.\s*|\s+)(.+)$/.exec(t))) return join("BEF $1", one(m[1]!));
  if ((m = /^(?:apres|ap|after|aft)(?:\.\s*|\s+)(.+)$/.exec(t))) return join("AFT $1", one(m[1]!));
  return one(t);
}

/**
 * A stored date as it is shown in a date field to be changed: in French and
 * in its own calendar, without the equivalent ("13 frimaire an II"), so that
 * parseDateInput reads it back the same. Julian and other calendars stay in GEDCOM.
 */
export function dateForInput(gedcom: string | null | undefined, lang: DateLanguage = "fr"): string {
  if (!gedcom) return "";
  const written = longDate(gedcom, false, lang) ?? "";
  return parseDateInput(written) === gedcom.trim().replace(/\s+/g, " ") ? written : gedcom.trim();
}
