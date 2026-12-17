/**
 * Formatting rules applied while the user types, and suggestions taken from
 * the dictionaries.
 *
 * The user may type in any case ("dupont", "DUPONT", "Dupont"): the
 * application stores and shows a consistent form, as Heredis does. An entry
 * of a dictionary can opt out of the automatic case ("keepCase") for the rare
 * names the rules get wrong.
 *
 * Rules:
 * - surnames are shown in capitals: "DUPONT", "LE FÈVRE" ;
 * - given names get a capital initial, hyphenated parts too: "Jean-Pierre" ;
 *   the usual given name (prénom usuel) is written between double quotes:
 *   `Jean "Pierre" Marie` ;
 * - place names get a capital on each word except the small linking words
 *   (de, du, des, la, le, les, sur, sous, en, lès...), which stay lowercase
 *   unless they start the name: "La Cluse", "Saint-Martin-de-Provençals".
 */

import { DEFAULT_PREFERENCES } from "./preferences.ts";

/**
 * Words written exactly as listed instead of following the automatic case
 * ("exceptions" of the Heredis preferences): particles of surnames ("de",
 * "van"), small words and regnal numbers in given names ("dit", "XIV"),
 * linking words and ordinals in places ("lès", "10ème"). Set from the tree's
 * preferences; an empty list turns the exceptions off.
 */
export interface CaseExceptions {
  givenNames: readonly string[];
  surnames: readonly string[];
  places: readonly string[];
}

export const DEFAULT_EXCEPTIONS: CaseExceptions = {
  givenNames: DEFAULT_PREFERENCES.exceptions.givenNames.words,
  surnames: DEFAULT_PREFERENCES.exceptions.surnames.words,
  places: DEFAULT_PREFERENCES.exceptions.places.words,
};

/** The listed spelling of a word, if it is an exception (comparison without case or accents). */
function exceptionFor(word: string, list: readonly string[]): string | undefined {
  // Same spelling first ("lès" and "les" are both listed), then without accents.
  const lower = word.toLocaleLowerCase("fr");
  const key = fold(word);
  return list.find((w) => w.toLocaleLowerCase("fr") === lower) ?? list.find((w) => fold(w) === key);
}

/** Removes accents, lowercases, and turns œ/æ into oe/ae. Used to compare and search. */
export function fold(text: string): string {
  return text
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "OE")
    .replace(/æ/g, "ae")
    .replace(/Æ/g, "AE")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** Trims and collapses repeated spaces. */
function tidy(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** "jEAN" -> "Jean". Keeps letters after an apostrophe capitalised ("d'artagnan" -> "D'Artagnan"). */
function capitalise(word: string): string {
  if (!word) return word;
  const lower = word.toLocaleLowerCase("fr");
  return lower
    .split("'")
    .map((part) => part.charAt(0).toLocaleUpperCase("fr") + part.slice(1))
    .join("'");
}

/**
 * Surname as shown: capitals, single spaces, particles as listed in the
 * exceptions: "van den berg" -> "van DEN BERG", "d'artagnan" -> "d'ARTAGNAN".
 */
export function formatSurname(input: string, keepCase = false, exceptions: readonly string[] = DEFAULT_EXCEPTIONS.surnames): string {
  const text = tidy(input);
  if (keepCase) return text;
  return text
    .split(" ")
    .map((word) => {
      const listed = exceptionFor(word, exceptions);
      if (listed) return listed;
      // Elided particle glued to the name: "d'artagnan".
      const elided = /^(\p{L}')(.+)$/u.exec(word);
      const particle = elided && exceptionFor(elided[1]!, exceptions);
      if (elided && particle) return particle + elided[2]!.toLocaleUpperCase("fr");
      return word.toLocaleUpperCase("fr");
    })
    .join(" ");
}

/** One given name, hyphenated parts included: "jean-pierre" -> "Jean-Pierre"; exceptions as listed ("xiv" -> "XIV"). */
function formatOneGivenName(name: string, exceptions: readonly string[]): string {
  const listed = exceptionFor(name, exceptions);
  if (listed) return listed;
  return name
    .split("-")
    .map((part) => capitalise(part))
    .join("-");
}

export interface GivenNames {
  /** The given names in order, without quotes: ["Jean", "Pierre", "Marie"]. */
  names: string[];
  /** Index in `names` of the usual given name, or null when none is marked. */
  usualIndex: number | null;
}

/**
 * Reads what the user typed in the given names field. Names are separated by
 * spaces or commas; the usual one may be written between double quotes
 * (straight or French quotes).
 */
export function parseGivenNames(input: string, exceptions: readonly string[] = DEFAULT_EXCEPTIONS.givenNames): GivenNames {
  const names: string[] = [];
  let usualIndex: number | null = null;
  const tokens = tidy(input.replace(/,/g, " ")).split(" ").filter(Boolean);
  for (const token of tokens) {
    const quoted = /^["«“].*["»”]$/.test(token) && token.length > 2;
    const bare = token.replace(/^["«“]|["»”]$/g, "");
    if (!bare) continue;
    if (quoted && usualIndex === null) usualIndex = names.length;
    names.push(formatOneGivenName(bare, exceptions));
  }
  return { names, usualIndex };
}

/** Given names as stored and shown: `Jean "Pierre" Marie`. */
export function formatGivenNames(input: string | GivenNames, exceptions: readonly string[] = DEFAULT_EXCEPTIONS.givenNames): string {
  const parsed = typeof input === "string" ? parseGivenNames(input, exceptions) : input;
  return parsed.names
    .map((name, i) => (i === parsed.usualIndex ? `"${name}"` : name))
    .join(" ");
}

/**
 * Place name as shown: "saint martin de provençals" -> "Saint Martin de Provençals",
 * "la cluse" -> "La Cluse". Hyphens are kept where the user typed them; the
 * official spelling comes from the communes catalogue when the place is
 * picked from it.
 */
export function formatPlaceName(input: string, keepCase = false, exceptions: readonly string[] = DEFAULT_EXCEPTIONS.places): string {
  const text = tidy(input);
  if (keepCase) return text;
  let first = true;
  return text
    .split(" ")
    .map((word) =>
      word
        .split("-")
        .map((part) => {
          const result = formatPlacePart(part, first, exceptions);
          first = false;
          return result;
        })
        .join("-"),
    )
    .join(" ");
}

/** One word of a place name; handles elisions: "l'isle" -> "L'Isle", "d'aigues" -> "d'Aigues". */
function formatPlacePart(part: string, isFirst: boolean, exceptions: readonly string[]): string {
  const lower = part.toLocaleLowerCase("fr");
  // Ordinals ("10ème") are written as listed wherever they are.
  if (/^\d/.test(part)) return exceptionFor(part, exceptions) ?? lower;
  const elision = /^([dl])'(.+)$/.exec(lower);
  if (elision) {
    const article = isFirst ? elision[1]!.toUpperCase() : elision[1]!;
    return `${article}'${capitalise(elision[2]!)}`;
  }
  if (!isFirst) {
    const listed = exceptionFor(lower, exceptions);
    if (listed) return listed;
  }
  return capitalise(lower);
}

/** What the application knows about a place, for labels. */
export interface PlaceLabelParts {
  name: string;
  postalCode?: string;
  departmentCode?: string;
  departmentName?: string;
  regionName?: string;
  country?: string;
}

/**
 * Full label, as in the place lists:
 * "La Cluse (05250) - Hautes-Alpes - Provence-Alpes-Côte d'Azur - FRANCE".
 */
export function placeFullLabel(p: PlaceLabelParts): string {
  const head = p.postalCode ? `${p.name} (${p.postalCode})` : p.name;
  return [head, p.departmentName, p.regionName, p.country?.toLocaleUpperCase("fr")]
    .filter(Boolean)
    .join(" - ");
}

/** Short label, for the tree and the lists: "La Cluse (05)". Foreign places show their country. */
export function placeShortLabel(p: PlaceLabelParts): string {
  const inFrance = !p.country || fold(p.country) === "france";
  if (inFrance) return p.departmentCode ? `${p.name} (${p.departmentCode})` : p.name;
  return p.country ? `${p.name} (${p.country})` : p.name;
}

/** One entry of a dictionary, as offered while typing. */
export interface DictionaryEntry {
  /** Text inserted when the entry is picked. */
  value: string;
  /** Label shown in the list (for places: the full label). Defaults to value. */
  label?: string;
}

export interface Suggestions<T extends DictionaryEntry> {
  /** Entries already used in this family tree, shown first ("Les communes du fichier"). */
  fromTree: T[];
  /** Entries of the catalogue shipped with the application ("Toutes les communes"). */
  fromCatalogue: T[];
}

/**
 * Suggestions while the user types. Matching ignores case and accents; names
 * that start with what was typed come before names that only contain it.
 * Entries already in the tree are not repeated in the catalogue group.
 */
export function suggest<T extends DictionaryEntry>(
  typed: string,
  tree: readonly T[],
  catalogue: readonly T[],
  limit = 10,
): Suggestions<T> {
  const query = fold(typed);
  if (!query) return { fromTree: [], fromCatalogue: [] };

  const rank = (entries: readonly T[]): T[] => {
    const scored: { entry: T; score: number }[] = [];
    for (const entry of entries) {
      const text = fold(entry.label ?? entry.value);
      const at = text.indexOf(query);
      if (at < 0) continue;
      // 0: starts with the query, 1: a word starts with it, 2: contains it.
      const score = at === 0 ? 0 : /[\s\-'(]/.test(text.charAt(at - 1)) ? 1 : 2;
      scored.push({ entry, score });
    }
    scored.sort(
      (a, b) =>
        a.score - b.score ||
        (a.entry.label ?? a.entry.value).localeCompare(b.entry.label ?? b.entry.value, "fr"),
    );
    return scored.map((s) => s.entry);
  };

  const fromTree = rank(tree).slice(0, limit);
  const used = new Set(fromTree.map((e) => fold(e.label ?? e.value)));
  const fromCatalogue = rank(catalogue)
    .filter((e) => !used.has(fold(e.label ?? e.value)))
    .slice(0, limit);
  return { fromTree, fromCatalogue };
}

/**
 * Sex suggested from the first given name, using the given names dictionary
 * (its default sex for each name). Returns "U" when the name is unknown or
 * used for both sexes without a default. The user can always change it.
 */
export function guessSex(
  givenNames: string,
  defaultSexOf: (foldedName: string) => "M" | "F" | "U" | undefined,
): "M" | "F" | "U" {
  const first = parseGivenNames(givenNames).names[0];
  if (!first) return "U";
  return defaultSexOf(fold(first)) ?? "U";
}
