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
 *  - « people » : le NOM et un prénom, quand le nom du fichier les porte ;
 *  - « microfilm » : la même cote de microfilm (« 6 MI 7 »), mais une autre vue.
 *    La visionneuse compte les vues de la commune (vue 9), le fichier celles de
 *    la bobine entière (« 6MI007_0210_D.JPG ») ;
 *  - « register » : la cote de l'acte dit une pièce (« 6 M 193/5 »), le nom du fichier
 *    seulement la cote générale (« FRAD005_6M_00193_0053.JPG ») : le site compte les
 *    vues de la pièce (vue 4), le fichier celles de toute la cote (vue 53) ;
 *  - « page » : le même cas, quand register-pages.ts a retrouvé la page ;
 *  - « year » : un recensement sans cote dans le nom (« AD071_39_1921_0149.JPG »),
 *    du même département et de la même année.
 *
 * Un fichier d'un autre département n'est jamais proposé d'après sa cote : « 6 M 239 »
 * existe dans plusieurs dépôts.
 *
 * Les trois derniers sont à vérifier (UNSURE_REASONS) : ils ne servent que si
 * rien de plus sûr n'est trouvé.
 *
 * Ce n'est qu'une proposition : l'utilisateur regarde l'image et décide.
 */
import { fold } from "./entry-format.ts";
import { archiveImageName, compactCallNumber } from "./archive-link.ts";
import { readMediaFileName, viewMatches } from "./media-file-clues.ts";
import { viewNumbers } from "./media-order.ts";

export interface ImportClues {
  /** Lien vers l'acte en ligne. */
  url?: string | null;
  callNumber?: string | null;
  view?: string | null;
  /** Date de l'acte, telle qu'écrite : seule son année compte. */
  date?: string | null;
  /** Les personnes de l'acte, ou son titre (« Acte de décès - DUPONT Jean »). */
  people?: string | null;
  /** Département du dépôt d'archives (« 71 »). */
  department?: string | null;
  /** L'acte est un recensement. */
  census?: boolean;
}
export type ImportReason = "link" | "callNumber" | "page" | "people" | "microfilm" | "register" | "year";
/** Le nom ne désigne que le registre, pas la page : à regarder avant de choisir. */
export const UNSURE_REASONS: readonly ImportReason[] = ["microfilm", "register", "year"];
/** Un fichier, et la page que register-pages.ts lui a trouvée. */
export interface ImportCandidate {
  path: string;
  page?: { callNumber: string; view: number; sure: boolean } | null;
}
export interface ImportSuggestion {
  path: string;
  reason: ImportReason;
}

const REASONS: readonly ImportReason[] = ["link", "callNumber", "page", "people", "microfilm", "register", "year"];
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

/** La cote générale et la pièce : « 6 M 193 » et 5 pour « 6 M 193/5 » ; null si la cote n'a pas de pièce. */
export function registerParts(callNumber: string | null | undefined): { register: string; piece: number } | null {
  const m = /^(.*\d)\s*\/\s*(\d+)\s*$/.exec(callNumber ?? "");
  return m ? { register: m[1]!, piece: Number(m[2]) } : null;
}
export const registerPattern = (register: string | null | undefined): RegExp | null => callPattern(register);

/** Le nom porte la cote générale, suivie de la vue seule : un autre nombre entre les deux serait une autre pièce. */
export function inRegister(register: RegExp, file: ImportFileName): boolean {
  const found = register.exec(file.stem);
  if (!found || !file.view) return false;
  const next = (file.stem.slice(found.index + found[0].length).match(/\d+/g) ?? []).map(Number).find((n) => !file.years.includes(n));
  return next === Number.parseInt(file.view, 10);
}

/** Les années écrites dans le nom, sans le numéro de vue (« …_1851.jpg » peut être la vue 1851). */
function yearsOf(stem: string, view: string | null): number[] {
  return [...stem.matchAll(YEAR)].map((m) => Number(m[0])).filter((y) => String(y) !== view);
}
/** « 1778-1790 » couvre 1785 ; sans année d'un côté ou de l'autre, rien ne s'y oppose. */
function yearFits(years: number[], year: number | null): boolean {
  return year === null || years.length === 0 || (year >= Math.min(...years) && year <= Math.max(...years));
}

/** Une cote de microfilm : « 6 MI 7 », « 5Mi 1234 », « 1 MI EC 12 ». */
const MICROFILM = /\d[^a-z0-9]*mi(?![a-z])/;

/** Ce qu'on lit une fois pour toutes dans le nom d'un fichier. */
export interface ImportFileName {
  stem: string;
  view: string | null;
  departmentCode: string | null;
  years: number[];
  surname: string[];
  given: string[];
  /** Le nom porte une cote (« 6M999 », « 5MI5272 »), code du dépôt mis à part. */
  hasCall: boolean;
}
export function readImportFileName(path: string): ImportFileName {
  const stem = stemOf(path);
  const file = readMediaFileName(path);
  const split = (s: string | null) => fold(s ?? "").match(/[a-z]+/g) ?? [];
  return {
    stem,
    view: file.view,
    departmentCode: file.departmentCode,
    years: yearsOf(stem, file.view),
    surname: split(file.surname),
    given: split(file.given),
    hasCall: stem.split(/[^a-z0-9]+/).some((t) => /\d/.test(t) && /[a-z]/.test(t) && !/^(?:fr)?a[dm]\d/.test(t)),
  };
}

/** Prépare un acte, puis dit pour chaque fichier ce qui le désigne (ou null). */
export function importFileMatcher(clues: ImportClues): (file: ImportFileName) => ImportReason | null {
  const name = archiveImageName(clues.url);
  const image = name ? fold(name) : null;
  const call = callPattern(clues.callNumber);
  const register = registerPattern(registerParts(clues.callNumber)?.register);
  const microfilm = MICROFILM.test(fold(clues.callNumber ?? ""));
  const year = Number((clues.date ?? "").match(YEAR)?.[0] ?? 0) || null;
  const words = new Set(fold(clues.people ?? "").match(/[a-z]+/g) ?? []);
  const department = clues.department?.toUpperCase() || null;
  return (file) => {
    if (image && file.stem.startsWith(image) && !/^\d/.test(file.stem.slice(image.length))) return "link";
    if (!yearFits(file.years, year)) return null;
    const elsewhere = Boolean(department && file.departmentCode && file.departmentCode !== department);
    const sameCall = Boolean(!elsewhere && call?.test(file.stem) && clues.view && file.view);
    if (sameCall && viewMatches(clues.view!, file.view)) return "callNumber";
    if (file.surname.length && file.surname.every((w) => words.has(w)) && file.given.some((w) => words.has(w))) {
      // Une vue connue des deux côtés et différente : une autre page de la même personne.
      return clues.view && file.view && !viewMatches(clues.view, file.view) ? null : "people";
    }
    // Le lien donne le nom de l'image : un autre fichier n'est pas le bon. Un nom de personne qui ne convient pas non plus.
    if (image || file.surname.length) return null;
    if (sameCall && microfilm) return "microfilm";
    if (register && !elsewhere && inRegister(register, file)) return "register";
    if (clues.census && year !== null && file.years.length === 1 && !file.hasCall && department && file.departmentCode === department) return "year";
    return null;
  };
}

/** Les fichiers qui sont sans doute l'image de l'acte, le plus sûr d'abord ; à défaut, ceux du même registre, à vérifier. */
export function suggestImportFiles(files: readonly (string | ImportCandidate)[], clues: ImportClues, max = 3, maxUnsure = 6): ImportSuggestion[] {
  const match = importFileMatcher(clues);
  const views = viewNumbers(clues.view);
  const call = compactCallNumber(clues.callNumber);
  let placed = false;
  let found = files.flatMap((file): (ImportSuggestion & { placed?: boolean })[] => {
    const { path, page } = typeof file === "string" ? { path: file, page: null } : file;
    const reason = match(readImportFileName(path));
    if (!reason) return [];
    if (reason !== "register" || !page) return [{ path, reason }];
    // La page de ce fichier est connue : c'est celle de l'acte, ou celle d'un autre.
    if (compactCallNumber(page.callNumber) !== call || !views.has(page.view)) return [];
    placed = true;
    return [{ path, reason: page.sure ? "page" : "register", placed: true }];
  });
  if (placed) found = found.filter((s) => s.reason !== "register" || s.placed);
  found.sort((a, b) => REASONS.indexOf(a.reason) - REASONS.indexOf(b.reason));
  const sure = found.filter((s) => !UNSURE_REASONS.includes(s.reason));
  return (sure.length ? sure.slice(0, max) : found.slice(0, maxUnsure)).map(({ path, reason }) => ({ path, reason }));
}
