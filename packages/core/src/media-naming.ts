/**
 * Naming and filing of media files.
 *
 * When a file is added to the application it is copied into the media folder
 * and renamed after what it shows, so that the folder stays readable without
 * the application. The rules are described for users in
 * docs/nommage-des-medias.md; keep both in sync.
 *
 * Examples (all names are fictitious):
 *
 *   naissances/30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg
 *   mariages/39/AD39_3E5678_0012_mariage_DUPONT_MARTIN.jpg
 *   militaire/13/AD13_1R456_0089_matricule_DUPONT_Jean.jpg
 *   presse/1934-07-14_Le-Petit-Exemple_DUPONT.jpg
 *
 * Design choices
 * - File names are ASCII only (accents removed). Accented names break on some
 *   NAS shares, zip tools and sync clients; the exact spelling stays in the
 *   database.
 * - The call number (cote) and the view number are always kept, because they
 *   are what allows finding the record again in the archives.
 * - The town is not part of the name; the department is, through the
 *   repository code (AD30) and the folder.
 * - The folder is the department alone (30), whatever the repository:
 *   departmental and municipal archives of one department stay together. A
 *   record from abroad goes to the folder of its country, a record whose
 *   department is unknown to "sans-departement".
 */

import type { EventType, Repository, SourceKind } from "./model.ts";

/** Folder (first level) in which a file is filed. */
export type MediaCategory =
  | "naissances"
  | "mariages"
  | "deces"
  | "militaire"
  | "recensements"
  | "notaires"
  | "presse"
  | "autres";

/**
 * Word used in the file name for each event type. French for now; these will
 * move to the translation files when the interface becomes multilingual.
 */
const EVENT_WORDS: Record<EventType, string> & Record<string, string> = {
  BIRT: "naissance",
  BAPM: "bapteme",
  MARR: "mariage",
  MARB: "publication",
  MARC: "contrat",
  DIV: "divorce",
  DEAT: "deces",
  BURI: "inhumation",
  CENS: "recensement",
  MILI: "matricule",
  RESI: "residence",
  OCCU: "profession",
  EVEN: "evenement",
  CHR: "bapteme",
  CREM: "cremation",
  WILL: "testament",
  PROB: "succession",
};

/** Folder of a record whose department and country are unknown. */
export const NO_DEPARTMENT_FOLDER = "sans-departement";

/** Information needed to name one file. Every field is optional except `extension`. */
export interface MediaNamingInput {
  /** Repository, used to build the code "AD30", "AN", "SHD"... */
  repository?: Pick<Repository, "kind" | "departmentCode" | "name"> | null;
  /** Department of the record ("30") when the repository does not give it. */
  departmentCode?: string | null;
  /** Country of the record, when it is not France ("Autriche"). */
  country?: string | null;
  /** Call number as written by the archives ("5 E 1234", "3E/678"). */
  callNumber?: string;
  /** View number ("71") or range ("13-18"). */
  view?: string;
  eventType?: EventType | null;
  sourceKind?: SourceKind;
  /**
   * People shown by the file. One person: surname and given names are used.
   * Two or more (a marriage): surnames only, in the given order.
   */
  people?: { surname: string; given?: string }[];
  /** For press articles: date of the issue, "YYYY-MM-DD". */
  documentDate?: string;
  /** For press articles: title of the newspaper. */
  publication?: string;
  /** File extension, with or without the dot ("jpg", ".JPG", "pdf"). */
  extension: string;
}

export interface MediaNamingResult {
  /** First-level folder. */
  category: MediaCategory;
  /** Path relative to the media root, folders included, with "/" separators. */
  relativePath: string;
  /** File name alone. */
  fileName: string;
}

/** Longest file name produced, extension included. Windows limits full paths to 260. */
const MAX_FILE_NAME_LENGTH = 150;

/** Removes accents and every character that is not safe in a file name. */
export function toSafeAscii(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // combining accents left by NFD
    .replace(/[œŒ]/g, (c) => (c === "œ" ? "oe" : "OE"))
    .replace(/[æÆ]/g, (c) => (c === "æ" ? "ae" : "AE"))
    .replace(/[^A-Za-z0-9-]+/g, "-") // anything else becomes a dash
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Code of a repository as used in file names and folders:
 * "AD" + department on 2 characters ("AD05", "AD30", "AD2A"), "AM" + department,
 * "AN", "SHD". Returns null when there is no meaningful code.
 */
export function repositoryCode(
  repository: MediaNamingInput["repository"],
): string | null {
  if (!repository) return null;
  const dep = repository.departmentCode
    ? normaliseDepartmentCode(repository.departmentCode)
    : "";
  switch (repository.kind) {
    case "AD":
    case "AM":
      return dep ? `${repository.kind}${dep}` : repository.kind;
    case "AN":
    case "SHD":
      return repository.kind;
    default:
      return null;
  }
}

/**
 * Brings a department code to 2 characters: "5" and "005" become "05",
 * "084" becomes "84", "2a" becomes "2A". Overseas codes ("971") stay on 3.
 */
export function normaliseDepartmentCode(code: string): string {
  const trimmed = code.trim().toUpperCase();
  if (/^2[AB]$/.test(trimmed)) return trimmed;
  const digits = trimmed.replace(/^0+/, "");
  if (/^97\d$/.test(digits)) return digits;
  return digits.padStart(2, "0");
}

/** "5 E 1234" -> "5E1234", "3E/678" -> "3E-678". */
export function normaliseCallNumber(callNumber: string): string {
  return toSafeAscii(callNumber.replace(/\s+/g, "").replace(/[/\\]/g, "-"));
}

/** "71" -> "0071", "13-18" -> "0013-0018", "f12v" -> "f12v". */
export function normaliseView(view: string): string {
  return view
    .trim()
    .split(/\s*-\s*/)
    .map((part) => (/^\d+$/.test(part) ? part.padStart(4, "0") : toSafeAscii(part)))
    .filter(Boolean)
    .join("-");
}

/** Chooses the first-level folder from the event type, or else the kind of source. */
export function mediaCategory(
  eventType: EventType | string | null | undefined,
  sourceKind: SourceKind | undefined,
): MediaCategory {
  if (sourceKind === "press") return "presse";
  switch (eventType) {
    case "BIRT":
    case "BAPM":
    case "CHR":
      return "naissances";
    case "MARR":
    case "MARB":
    case "MARC":
    case "DIV":
      return "mariages";
    case "DEAT":
    case "BURI":
    case "CREM":
      return "deces";
    case "WILL":
    case "PROB":
      return "notaires";
    case "MILI":
      return "militaire";
    case "CENS":
      return "recensements";
  }
  switch (sourceKind) {
    case "military":
      return "militaire";
    case "census":
      return "recensements";
    case "notarial":
      return "notaires";
    default:
      return "autres";
  }
}

/** "DUPONT_Jean-Pierre" for one person, "DUPONT_MARTIN" for a couple. */
function peoplePart(people: MediaNamingInput["people"]): string {
  if (!people || people.length === 0) return "";
  const surname = (p: { surname: string }) => toSafeAscii(p.surname).toUpperCase();
  if (people.length === 1) {
    const [person] = people as [{ surname: string; given?: string }];
    const given = person.given ? toSafeAscii(person.given) : "";
    return [surname(person), given].filter(Boolean).join("_");
  }
  return people.map(surname).filter(Boolean).join("_");
}

/**
 * Builds the folder and the file name of a media file.
 * Missing information is simply left out of the name.
 */
export function buildMediaName(input: MediaNamingInput): MediaNamingResult {
  const extension = input.extension.replace(/^\./, "").toLowerCase();
  const category = mediaCategory(input.eventType, input.sourceKind);
  const repo = repositoryCode(input.repository);
  const people = peoplePart(input.people);

  let parts: string[];
  let folder: string;

  if (category === "presse") {
    // Press articles have no call number: they are named after the issue.
    parts = [
      input.documentDate ? toSafeAscii(input.documentDate) : "",
      input.publication ? toSafeAscii(input.publication) : "",
      people,
    ];
    folder = category;
  } else {
    parts = [
      repo ?? "",
      input.callNumber ? normaliseCallNumber(input.callNumber) : "",
      input.view ? normaliseView(input.view) : "",
      input.eventType ? EVENT_WORDS[input.eventType] : "",
      people,
    ];
    const department = input.departmentCode || input.repository?.departmentCode;
    const place = department ? normaliseDepartmentCode(department) : input.country ? toSafeAscii(input.country) : "";
    folder = `${category}/${place || NO_DEPARTMENT_FOLDER}`;
  }

  let base = parts.filter(Boolean).join("_") || "sans-nom";
  const maxBase = MAX_FILE_NAME_LENGTH - extension.length - 1;
  if (base.length > maxBase) base = base.slice(0, maxBase).replace(/[_-]+$/, "");

  const fileName = extension ? `${base}.${extension}` : base;
  return { category, fileName, relativePath: `${folder}/${fileName}` };
}

/**
 * Returns a name that does not collide with existing ones, by adding "_2",
 * "_3"... before the extension. Two different images of the same view (recto,
 * margin) would otherwise get the same name.
 */
export function withUniqueSuffix(relativePath: string, exists: (path: string) => boolean): string {
  if (!exists(relativePath)) return relativePath;
  const dot = relativePath.lastIndexOf(".");
  const stem = dot > relativePath.lastIndexOf("/") ? relativePath.slice(0, dot) : relativePath;
  const ext = stem === relativePath ? "" : relativePath.slice(dot);
  for (let n = 2; ; n++) {
    const candidate = `${stem}_${n}${ext}`;
    if (!exists(candidate)) return candidate;
  }
}
