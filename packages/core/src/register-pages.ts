/**
 * Quelle page d'un registre est chaque fichier du dossier d'import, quand la cote de
 * l'acte dit une pièce (« 6 M 193/5 », vue 4) et le nom du fichier seulement la cote
 * générale et la vue du registre entier (« FRAD005_6M_00193_0053.JPG ») ?
 *
 * Les pages d'une pièce se suivent : numéro du fichier = vue + un décalage, le même
 * pour toute la pièce. Ce décalage se trouve
 *  1. d'après une image de la pièce déjà rangée dans l'arbre ;
 *  2. sinon en rapprochant les vues attendues des numéros présents : les vues 4, 5 et 9
 *     ne peuvent être que 53, 54 et 58. Toutes les pièces du registre sont cherchées
 *     ensemble, car deux pièces ne partagent aucune page. À égalité, l'ordre des
 *     pièces dans le registre départage, sans que ce soit une certitude.
 *
 * Quand rien ne départage, rien n'est dit.
 */
import { compactCallNumber } from "./archive-link.ts";
import { inRegister, readImportFileName, registerParts, registerPattern } from "./import-file-match.ts";
import { viewNumbers } from "./media-order.ts";

export interface RegisterAct {
  callNumber: string | null;
  view: string | null;
  department: string | null;
}
/** Une image déjà rangée : son nom d'origine, et la vue que dit l'acte. */
export interface StoredPage extends RegisterAct {
  fileName: string;
}
export interface RegisterPage {
  path: string;
  callNumber: string;
  view: number;
  /** Faux quand seul l'ordre des pièces, ou une seule vue, le fait penser. */
  sure: boolean;
}

interface Piece {
  number: number;
  callNumber: string;
  views: Set<number>;
  /** Décalages lus dans les images déjà rangées, et combien le disent. */
  seen: Map<number, number>;
}
interface Register {
  name: string;
  department: string | null;
  pieces: Map<number, Piece>;
}
/** Au-delà, le registre a trop de pièces pour être cherché d'un coup. */
const MAX_STEPS = 200_000;

export function registerPages(paths: readonly string[], acts: readonly RegisterAct[], stored: readonly StoredPage[] = []): RegisterPage[] {
  const registers = new Map<string, Register>();
  const pieceOf = (act: RegisterAct): { register: Register; piece: Piece } | null => {
    const parts = registerParts(act.callNumber);
    if (!parts) return null;
    const department = act.department?.toUpperCase() || null;
    const key = `${department ?? ""}|${compactCallNumber(parts.register)}`;
    const register = registers.get(key) ?? registers.set(key, { name: parts.register, department, pieces: new Map() }).get(key)!;
    const piece = register.pieces.get(parts.piece) ?? register.pieces.set(parts.piece, { number: parts.piece, callNumber: act.callNumber!, views: new Set(), seen: new Map() }).get(parts.piece)!;
    return { register, piece };
  };
  for (const act of acts) {
    const found = pieceOf(act);
    if (found) for (const v of viewNumbers(act.view)) found.piece.views.add(v);
  }
  for (const page of stored) {
    const [view] = viewNumbers(page.view);
    const found = view === undefined ? null : pieceOf(page);
    const pattern = found && registerPattern(found.register.name);
    const file = readImportFileName(page.fileName);
    if (!found || !pattern || view === undefined || !inRegister(pattern, file)) continue;
    const offset = Number.parseInt(file.view!, 10) - view;
    if (offset < 0) continue;
    found.piece.views.add(view);
    found.piece.seen.set(offset, (found.piece.seen.get(offset) ?? 0) + 1);
  }

  const files = paths.map((path) => ({ path, name: readImportFileName(path) }));
  return [...registers.values()].flatMap((register) => {
    const pattern = registerPattern(register.name);
    if (!pattern) return [];
    const numbers = new Map<number, string>();
    for (const { path, name } of files) {
      // Une année dans le nom : les vues y repartent sans doute à 1.
      if (name.years.length || (register.department && name.departmentCode && name.departmentCode !== register.department) || !inRegister(pattern, name)) continue;
      const n = Number.parseInt(name.view!, 10);
      if (!numbers.has(n)) numbers.set(n, path);
    }
    return numbers.size ? placed(register, numbers) : [];
  });
}

function placed(register: Register, numbers: Map<number, string>): RegisterPage[] {
  const pieces = [...register.pieces.values()].filter((p) => p.views.size > 0).sort((a, b) => a.number - b.number);
  const last = pieces.map((p) => Math.max(...p.views));
  const hits = (p: Piece, offset: number) => [...p.views].filter((v) => numbers.has(offset + v)).length;
  /** Le décalage que disent les images rangées, s'il n'y a pas de désaccord à égalité. */
  const known = pieces.map((p) => {
    const [first, second] = [...p.seen].sort((a, b) => b[1] - a[1]);
    return first && (!second || first[1] > second[1]) ? first[0] : null;
  });
  const choices = pieces.map((p, i): (number | null)[] => {
    if (known[i] !== null) return [known[i]!];
    const offsets = new Set([...numbers.keys()].flatMap((n) => [...p.views].map((v) => n - v)).filter((o) => o >= 0));
    return [...[...offsets].sort((a, b) => hits(p, b) - hits(p, a)), null];
  });

  // Tous les placements où aucune page n'est à deux pièces ; on garde ceux qui expliquent le plus de fichiers.
  let best = -1;
  let found: (number | null)[][] = [];
  let steps = 0;
  const reach = pieces.map((_, i) => pieces.slice(i).reduce((sum, p, j) => sum + Math.max(0, ...choices[i + j]!.map((o) => (o === null ? 0 : hits(p, o)))), 0));
  const free = (offsets: (number | null)[], i: number, offset: number) =>
    offsets.every((o, j) => o === null || o + last[j]! <= offset || offset + last[i]! <= o) &&
    // Une pièce déjà située plus loin dans la liste garde ses pages.
    known.every((o, j) => j <= i || o === null || o + last[j]! <= offset || offset + last[i]! <= o);
  const search = (offsets: (number | null)[], score: number) => {
    if (++steps > MAX_STEPS) return;
    const i = offsets.length;
    if (i === pieces.length) {
      if (score > best) [best, found] = [score, []];
      if (score === best) found.push(offsets);
      return;
    }
    if (score + reach[i]! < best) return;
    for (const o of choices[i]!) if (o === null || known[i] !== null || free(offsets, i, o)) search([...offsets, o], score + (o === null ? 0 : hits(pieces[i]!, o)));
  };
  search([], 0);
  if (steps > MAX_STEPS) found = [known];

  /** Pièces placées dans le désordre. */
  const disorder = (offsets: (number | null)[]) => {
    const list = offsets.filter((o) => o !== null);
    return list.reduce((sum, o, i) => sum + list.slice(i + 1).filter((later) => later < o).length, 0);
  };
  const least = Math.min(...found.map(disorder));
  const ordered = found.filter((f) => disorder(f) === least);
  const agreed = (list: (number | null)[][], i: number) => (list.every((f) => f[i] === list[0]![i]) ? list[0]![i]! : null);
  return pieces.flatMap((p, i) => {
    const certain = agreed(found, i);
    const offset = certain ?? agreed(ordered, i);
    if (offset === null || offset === undefined) return [];
    const sure = known[i] !== null || (certain !== null && p.views.size > 1 && hits(p, offset) === p.views.size);
    return [...p.views].sort((a, b) => a - b).flatMap((view) => (numbers.has(offset + view) ? [{ path: numbers.get(offset + view)!, callNumber: p.callNumber, view, sure }] : []));
  });
}
