/**
 * Âge d'une personne au moment d'un acte.
 *
 * Deux sources :
 * - l'âge **déclaré** dans l'acte (« âgé de 35 ans », « âgée de 3 mois »),
 *   gardé tel quel dans l'événement (colonnes `age`, `husband_age`, `wife_age`) ;
 * - l'âge **calculé** d'après la date de naissance (ou de baptême) et la date de
 *   l'acte, quand l'acte ne donne pas l'âge.
 *
 * L'âge déclaré est enregistré sous la forme de GEDCOM (balise AGE) quand on le
 * comprend : « 35y », « 35y 3m », « 8d », « <1y », « >60y », « STILLBORN » ;
 * « environ 40 ans » devient « ~40y » (GEDCOM ne connaît pas « environ » : l'export
 * écrit « 40y »). Ce qui n'est pas compris (« majeur », « en bas âge ») est gardé
 * tel quel. Voir docs/saisie.md, « Âge dans l'acte ».
 */
import { calendarDay, parseGedcomDate } from "./dates.ts";

type Lang = "fr" | "en";

const KEYWORDS: Record<string, string> = {
  "mort-ne": "STILLBORN",
  "mort-nee": "STILLBORN",
  "mort ne": "STILLBORN",
  "mort nee": "STILLBORN",
  stillborn: "STILLBORN",
  nourrisson: "INFANT",
  infant: "INFANT",
  enfant: "CHILD",
  child: "CHILD",
};

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** Nombre écrit en chiffres ou en lettres (jusqu'à vingt, puis les dizaines courantes). */
const WORDS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, "dix-sept": 17, "dix-huit": 18, "dix-neuf": 19,
  vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, quatrevingt: 80, cent: 100,
};
/** « 35 », « trente », « vingt-cinq », « soixante-quinze », « quatre-vingt-dix-huit ». */
function number(word: string): number | null {
  if (/^\d{1,3}$/.test(word)) return Number(word);
  const pieces = word.replace(/quatre-vingts?/, "quatrevingt").split("-").filter((p) => p !== "et");
  let total = 0;
  for (const p of pieces) {
    const n = WORDS[p];
    if (n === undefined) return null;
    total += n;
  }
  return pieces.length > 0 ? total : null;
}

const UNITS: [RegExp, "y" | "m" | "w" | "d"][] = [
  [/^(ans?|annees?|y|yrs?|years?)$/, "y"],
  [/^(mois|m|months?)$/, "m"],
  [/^(semaines?|w|weeks?)$/, "w"],
  [/^(jours?|j|d|days?)$/, "d"],
];

/**
 * Âge tapé (« 35 ans », « 35 ans et 3 mois », « 8 jours », « environ 40 ans »,
 * « moins d'un an », « 35 », « 35y 3m ») → forme enregistrée (« 35y 3m »…).
 * Chaîne vide pour un champ vide ; le texte tel quel s'il n'est pas compris.
 */
export function parseAgeInput(input: string | null | undefined): string {
  const raw = (input ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  let text = plain(raw).replace(/^(agees|agee|ages|age)( de| d')?\s*/, "");
  const keyword = KEYWORDS[text.replace(/\.$/, "")];
  if (keyword) return keyword;
  if (/^(stillborn|infant|child)$/i.test(raw)) return raw.toUpperCase();

  let prefix = "";
  const prefixes: [RegExp, string][] = [
    [/^(moins d'(un |une )?|moins de |<\s*)/, "<"],
    [/^(plus de |plus d'|>\s*)/, ">"],
    [/^(environ |env\. ?|vers |about |abt |~\s*)/, "~"],
  ];
  for (const [pattern, mark] of prefixes) {
    const m = pattern.exec(text);
    if (m) {
      prefix = mark;
      // « moins d'un an » : le « un » fait partie du préfixe, il reste « an ».
      text = text.slice(m[0].length);
      if (/(un |une )$/.test(m[0]) || /^(an|mois|jour|semaine)$/.test(text)) text = `1 ${text}`;
      break;
    }
  }
  // « trente et un » s'écrit aussi avec des traits d'union ; « et demi » ajoute une demi-unité.
  text = text.replace(/(vingt|trente|quarante|cinquante|soixante) et (une?|onze)\b/g, "$1-$2");
  const half = / et demie?$/.test(text);
  text = text.replace(/ et demie?$/, "");
  text = text.replace(/ (et|and) /g, " ").replace(/,/g, " ").replace(/(\d)([a-z])/g, "$1 $2").trim();
  const parts = text.split(" ").filter(Boolean);
  if (parts.length === 1 && number(parts[0]!) !== null && !half) return `${prefix}${number(parts[0]!)}y`;
  const amounts = { y: 0, m: 0, d: 0 };
  let seen = false;
  let last: "y" | "m" | "w" | "d" = "y";
  for (let i = 0; i < parts.length; i += 2) {
    const n = number(parts[i]!);
    const unit = UNITS.find(([pattern]) => pattern.test(parts[i + 1] ?? ""))?.[1];
    if (n === null || !unit) return raw;
    if (unit === "w") amounts.d += n * 7;
    else amounts[unit] += n;
    seen = true;
    last = unit;
  }
  if (!seen) return raw;
  if (half) {
    if (last === "y") amounts.m += 6;
    else if (last === "m") amounts.d += 15;
    else return raw;
  }
  const out = [amounts.y && `${amounts.y}y`, amounts.m && `${amounts.m}m`, amounts.d && `${amounts.d}d`].filter(Boolean).join(" ");
  return out ? `${prefix}${out}` : raw;
}

const PATTERN = /^([<>~])?\s*(?:(\d+)y)?\s*(?:(\d+)m)?\s*(?:(\d+)d)?$/i;

/** Âge enregistré compris : années, mois, jours, et « moins de », « plus de », « environ ». */
export function readAge(stored: string | null | undefined): { prefix: "" | "<" | ">" | "~"; years: number; months: number; days: number } | null {
  const m = PATTERN.exec((stored ?? "").trim());
  if (!m || (!m[2] && !m[3] && !m[4])) return null;
  return { prefix: (m[1] ?? "") as "" | "<" | ">" | "~", years: Number(m[2] ?? 0), months: Number(m[3] ?? 0), days: Number(m[4] ?? 0) };
}

const NAMES = {
  fr: { y: ["an", "ans"], m: ["mois", "mois"], d: ["jour", "jours"], and: "et", "<": "moins de", ">": "plus de", "~": "environ", STILLBORN: "mort-né", INFANT: "nourrisson", CHILD: "enfant" },
  en: { y: ["year", "years"], m: ["month", "months"], d: ["day", "days"], and: "and", "<": "under", ">": "over", "~": "about", STILLBORN: "stillborn", INFANT: "infant", CHILD: "child" },
} as const;

/** Âge lisible : « 35 ans et 3 mois », « moins d'un an », « environ 40 ans ». */
export function ageText(stored: string | null | undefined, lang: Lang = "fr"): string {
  const value = (stored ?? "").trim();
  if (!value) return "";
  const words = NAMES[lang];
  const keyword = value.toUpperCase();
  if (keyword === "STILLBORN" || keyword === "INFANT" || keyword === "CHILD") return words[keyword];
  // Un âge saisi avant d'être enregistré sous la forme de GEDCOM (« 35 ans ») est relu.
  const age = readAge(value) ?? readAge(parseAgeInput(value));
  if (!age) return value;
  const piece = (n: number, unit: "y" | "m" | "d") => (n ? `${n} ${words[unit][n > 1 ? 1 : 0]}` : "");
  const pieces = [piece(age.years, "y"), piece(age.months, "m"), piece(age.days, "d")].filter(Boolean);
  const body = pieces.length > 1 ? `${pieces.slice(0, -1).join(", ")} ${words.and} ${pieces.at(-1)}` : pieces[0]!;
  if (!age.prefix) return body;
  if (lang === "fr" && age.prefix === "<" && body.startsWith("1 ")) return `moins d'un ${body.slice(2)}`;
  return `${words[age.prefix]} ${body}`;
}

/** Forme GEDCOM de la balise AGE : « environ » n'y existe pas (« ~40y » → « 40y »). */
export function gedcomAge(stored: string | null | undefined): string | null {
  const value = (stored ?? "").trim();
  if (!value) return null;
  return value.startsWith("~") ? value.slice(1).trim() : value;
}

/** Années (et mois, jours) révolus entre deux jours. */
function between(from: number, to: number): { years: number; months: number; days: number } | null {
  if (to < from) return null;
  const a = calendarDay(from);
  const b = calendarDay(to);
  let years = b.year - a.year;
  let months = b.month - a.month;
  let days = b.day - a.day;
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(b.year, b.month - 1, 0)).getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

export interface ComputedAge {
  /** Âge exact, sous la forme d'un âge déclaré (« 34y », « 3m », « <1y ») ; null si l'on n'a qu'un intervalle d'années. */
  value: string | null;
  /** Plus petit et plus grand nombre d'années révolues possibles. */
  minYears: number;
  maxYears: number;
}

/**
 * Âge au moment de l'acte, d'après la date de naissance (ou de baptême) et celle
 * de l'acte. Null si l'une des deux manque ou ne se place pas dans le temps, ou si
 * l'acte précède la naissance.
 * - Deux dates au jour près : l'âge exact (« 34 ans », « 3 mois », « 12 jours »).
 * - Sinon les années possibles (« 34 ans », « 29 ou 30 ans », « 29 à 33 ans »),
 *   rien au-delà de dix ans d'incertitude.
 */
export function ageAt(birth: string | null | undefined, event: string | null | undefined): ComputedAge | null {
  const b = parseGedcomDate(birth);
  const e = parseGedcomDate(event);
  if (!b || !e || b.earliest === null || b.latest === null || e.earliest === null || e.latest === null) return null;
  const longest = between(b.earliest, e.latest);
  if (!longest) return null;
  const shortest = between(b.latest, e.earliest) ?? { years: 0, months: 0, days: 0 };
  if (b.earliest === b.latest && e.earliest === e.latest) {
    const { years, months, days } = longest;
    const value = years >= 2 ? `${years}y` : years === 1 ? (months ? `1y ${months}m` : "1y") : months ? `${months}m` : `${days}d`;
    return { value, minYears: years, maxYears: years };
  }
  const minYears = shortest.years;
  const maxYears = longest.years;
  // « vers 1850 » : dix ans d'incertitude, mais un âge « environ » reste utile.
  const vague = [b.qualifier, e.qualifier].some((q) => q === "about" || q === "estimated" || q === "calculated");
  if (vague && maxYears - minYears <= 12) return { value: `~${Math.round((minYears + maxYears) / 2)}y`, minYears, maxYears };
  if (maxYears - minYears > 10) return null;
  if (maxYears < 1) return { value: "<1y", minYears, maxYears };
  if (minYears === maxYears) return { value: `${minYears}y`, minYears, maxYears };
  return { value: null, minYears, maxYears };
}

/** Âge calculé lisible : « 34 ans », « 29 ou 30 ans », « 29 à 33 ans ». */
export function computedAgeText(age: ComputedAge | null, lang: Lang = "fr"): string {
  if (!age) return "";
  if (age.value) return ageText(age.value, lang);
  const unit = NAMES[lang].y[1];
  if (age.maxYears - age.minYears === 1) return lang === "fr" ? `${age.minYears} ou ${age.maxYears} ${unit}` : `${age.minYears} or ${age.maxYears} ${unit}`;
  return lang === "fr" ? `${age.minYears} à ${age.maxYears} ${unit}` : `${age.minYears} to ${age.maxYears} ${unit}`;
}

/**
 * L'âge déclaré s'écarte-t-il de l'âge calculé ? Les actes anciens arrondissent
 * volontiers : on tolère deux ans d'écart (ou un mois pour un enfant de moins d'un an).
 * Null quand on ne peut pas comparer.
 */
export function ageDisagrees(stated: string | null | undefined, computed: ComputedAge | null): boolean | null {
  const age = readAge(parseAgeInput(stated));
  if (!age || !computed || age.prefix) return null;
  const years = age.years + age.months / 12 + age.days / 365;
  return years < computed.minYears - 2 || years > computed.maxYears + 3;
}

const MONTH_TAGS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/**
 * Naissance déduite de l'âge écrit dans un acte, quand on ne la connaît pas :
 * « décédé le 3 mai 1890 âgé de 52 ans » donne « CAL 1837 » (calculée).
 * - Un âge en années compte des années révolues : la personne est née entre
 *   53 et 52 ans avant l'acte ; on garde l'année du milieu de cet intervalle.
 * - Un âge en mois ou en jours, avec un acte daté au jour, donne le jour (« CAL 12 FEB 1890 »).
 * - Un âge « environ », ou un acte daté approximativement, donne « ABT ».
 * Null quand l'âge n'est pas compris, est « moins de » / « plus de », ou que l'acte n'est pas daté.
 */
export function birthFromAge(stated: string | null | undefined, eventDate: string | null | undefined): string | null {
  const age = readAge(parseAgeInput(stated));
  if (!age || age.prefix === "<" || age.prefix === ">") return null;
  const e = parseGedcomDate(eventDate);
  if (!e || e.earliest === null || e.latest === null || (e.calendar !== "gregorian" && e.calendar !== "french")) return null;
  if (!["exact", "about", "estimated", "calculated"].includes(e.qualifier)) return null;
  // Une incertitude de plusieurs années sur la date de l'acte rend l'estimation inutile.
  if (e.latest - e.earliest > 3 * 366) return null;
  const qualifier = age.prefix === "~" || e.qualifier !== "exact" ? "ABT" : "CAL";
  const middle = Math.floor((e.earliest + e.latest) / 2);
  if (e.earliest === e.latest && (age.months || age.days || age.years < 2)) {
    const c = calendarDay(middle);
    const d = new Date(Date.UTC(2000, c.month - 1, c.day));
    d.setUTCFullYear(c.year - age.years);
    d.setUTCMonth(d.getUTCMonth() - age.months);
    d.setUTCDate(d.getUTCDate() - age.days);
    return `${qualifier} ${d.getUTCDate()} ${MONTH_TAGS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
  // Moitié de la plus petite unité donnée : l'âge réel est entre « N » et « N + 1 » de cette unité.
  const half = age.days ? 0.5 / 365.25 : age.months ? 0.5 / 12 : 0.5;
  const years = age.years + age.months / 12 + age.days / 365.25 + half;
  return `${qualifier} ${calendarDay(Math.round(middle - years * 365.25)).year}`;
}
