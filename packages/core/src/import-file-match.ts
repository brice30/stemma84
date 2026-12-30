/**
 * Quel fichier du dossier d'import est l'image de cet acte ? D'après son seul
 * nom, du plus sûr au moins sûr :
 *
 *  - « link » : le nom de l'image que montre le lien de l'acte
 *    (« …&img=FRAD030_135_1886_6M999_0015.jpg » et le fichier téléchargé, même
 *    s'il s'appelle « …_0015 (1).jpg » ou « …_0015 recensement DUPONT.jpg ») ;
 *  - « callNumber » : la même cote et la même vue. Une cote de recensement
 *    couvre plusieurs années dont les vues repartent à 1 : une autre année dans
 *    le nom écarte le fichier ;
 *  - « people » : le NOM et un prénom, quand le nom du fichier les porte.
 *
 * Ce n'est qu'une proposition : l'utilisateur regarde l'image et décide.
 */
import { archiveImageName } from "./archive-link.ts";
import { fold } from "./entry-format.ts";
import { readMediaFileName, viewMatches } from "./media-file-clues.ts";

export interface ImportClues {
  /** Lien vers l'acte en ligne. */
  url?: string | null;
  callNumber?: string | null;
  view?: string | null;
  /** Date de l'acte, telle qu'écrite : seule son année compte. */
  date?: string | null;
  /** Les personnes de l'acte, ou son titre (« Acte de décès - DUPONT Jean »). */
  people?: string | null;
}
export type ImportReason = "link" | "callNumber" | "people";
export interface ImportSuggestion {
  path: string;
  reason: ImportReason;
}

const REASONS: readonly ImportReason[] = ["link", "callNumber", "people"];
const YEAR = /(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/g;
const stemOf = (path: string) => fold((path.split(/[\\/]+/).pop() ?? "").replace(/\.[A-Za-z0-9]{2,5}$/, ""));

/** La cote dans un nom de fichier : « 6 M 239 » dans « 1886_6M239_0015 » (mais pas dans « 6M2390 »), « 5 MI 7 » dans « 5MI007 ». */
function callPattern(callNumber: string | null | undefined): RegExp | null {
  const parts = fold(callNumber ?? "").match(/\d+|[a-z]+/g);
  // Un nombre ou un mot seul (« 12 », « EC ») se retrouverait partout.
  if (!parts || parts.length < 2 || !parts.some((p) => /\d/.test(p))) return null;
  const body = parts.map((p) => (/\d/.test(p) ? `0*${p.replace(/^0+(?=\d)/, "")}` : p)).join("[^a-z0-9]*");
  return new RegExp(`(?<![a-z0-9])${body}(?!${/\d/.test(parts.at(-1)!) ? "\\d" : "[a-z]"})`);
}

/** Les années écrites dans le nom, sans le numéro de vue (« …_1851.jpg » peut être la vue 1851). */
function yearsOf(stem: string, view: string | null): number[] {
  return [...stem.matchAll(YEAR)].map((m) => Number(m[0])).filter((y) => String(y) !== view);
}
/** « 1778-1790 » couvre 1785 ; sans année d'un côté ou de l'autre, rien ne s'y oppose. */
function yearFits(years: number[], year: number | null): boolean {
  return year === null || years.length === 0 || (year >= Math.min(...years) && year <= Math.max(...years));
}

function reasonFor(path: string, clues: ImportClues, image: string | null, call: RegExp | null, year: number | null, words: Set<string>): ImportReason | null {
  const stem = stemOf(path);
  if (image && stem.startsWith(image) && !/^\d/.test(stem.slice(image.length))) return "link";
  const file = readMediaFileName(path);
  if (!yearFits(yearsOf(stem, file.view), year)) return null;
  if (call?.test(stem) && clues.view && file.view && viewMatches(clues.view, file.view)) return "callNumber";
  const split = (s: string | null) => fold(s ?? "").match(/[a-z]+/g) ?? [];
  const surname = split(file.surname);
  if (surname.length && surname.every((w) => words.has(w)) && split(file.given).some((w) => words.has(w))) {
    // Une vue connue des deux côtés et différente : une autre page de la même personne.
    return clues.view && file.view && !viewMatches(clues.view, file.view) ? null : "people";
  }
  return null;
}

/** Les fichiers qui sont sans doute l'image de l'acte, le plus sûr d'abord. */
export function suggestImportFiles(paths: readonly string[], clues: ImportClues, max = 3): ImportSuggestion[] {
  const name = archiveImageName(clues.url);
  const image = name ? fold(name) : null;
  const call = callPattern(clues.callNumber);
  const year = Number((clues.date ?? "").match(YEAR)?.[0] ?? 0) || null;
  const words = new Set(fold(clues.people ?? "").match(/[a-z]+/g) ?? []);
  const found = paths.flatMap((path) => {
    const reason = reasonFor(path, clues, image, call, year, words);
    return reason ? [{ path, reason }] : [];
  });
  return found.sort((a, b) => REASONS.indexOf(a.reason) - REASONS.indexOf(b.reason)).slice(0, max);
}
