/**
 * Rapprocher deux noms écrits différemment : « DUPONT » et « DUPOND »,
 * « LEFÈVRE » et « LEFEBVRE », « Jehan » et « Jean ».
 *
 * Sert à proposer une personne déjà dans l'arbre pendant la saisie d'un acte
 * (apps/server/src/acts/matching.ts). Ce sont des pistes : rien n'est jamais
 * relié d'après cette seule ressemblance.
 */
import { fold } from "./entry-format.ts";

/** Ce qui rapproche deux noms, du plus sûr au moins sûr. */
export type NameLikeness = "same" | "sound" | "close" | null;

const letters = (word: string) => fold(word).replace(/[^a-z]/g, "");

/**
 * Le nom tel qu'il s'entend en français, à gros traits : lettres muettes de la
 * fin, lettres doublées et graphies équivalentes (ph/f, eau/au/o, ai/ei, en/an).
 */
export function soundKey(word: string): string {
  let s = letters(word);
  if (!s) return "";
  s = s
    .replace(/ph/g, "f")
    .replace(/s?ch/g, "9")
    .replace(/h/g, "")
    .replace(/bv/g, "v")
    .replace(/w/g, "v")
    .replace(/y/g, "i")
    .replace(/qu|q|ck/g, "k")
    .replace(/c(?=[ei])/g, "s")
    .replace(/c/g, "k")
    .replace(/g(?=[ei])/g, "j")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1");
  // Consonnes muettes de la fin : DUPONT, DUPOND, DUPONS ; LEROUX, LEROUS.
  // Un « e » final est gardé à part : il fait entendre la consonne (Louis, Louise).
  const mute = /es?$/.test(s) ? "e" : "";
  s = s.replace(/(?<=..)[dtsxpge]+$/, "");
  return s
    .replace(/eau|au/g, "o")
    .replace(/ol$/, "o")
    .replace(/ein|ain|in/g, "5")
    .replace(/ai|ei/g, "e")
    .replace(/ea(?=n|m)/g, "a")
    .replace(/[ae][nm](?![aeiou])/g, "1")
    .replace(/m(?=[bp])/g, "n")
    .replace(/(.)\1+/g, "$1")
    .concat(mute);
}

/** Nombre de lettres à changer pour passer d'un mot à l'autre. */
export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

/** Ressemblance de deux noms de famille, ou de deux prénoms pris un à un. */
export function compareNames(a: string, b: string): NameLikeness {
  const [x, y] = [letters(a), letters(b)];
  if (!x || !y) return null;
  if (x === y) return "same";
  const [kx, ky] = [soundKey(a), soundKey(b)];
  if (kx.length > 1 && kx === ky) return "sound";
  const shortest = Math.min(x.length, y.length);
  const allowed = shortest >= 8 ? 2 : shortest >= 5 ? 1 : 0;
  return allowed > 0 && x[0] === y[0] && editDistance(x, y) <= allowed ? "close" : null;
}

/** Louis et Louise, Jean et Jeanne : deux prénoms, pas deux façons d'écrire le même. */
function feminine(a: string, b: string): boolean {
  const [x, y] = [letters(a), letters(b)].sort((p, q) => p.length - q.length) as [string, string];
  return y === `${x}e` || y === `${x}${x.at(-1)}e`;
}

const RANK = { same: 3, sound: 2, close: 1 } as const;

/**
 * Ressemblance de deux suites de prénoms. `shared` : combien se retrouvent dans
 * l'autre ; `first` : le premier prénom est-il de ceux-là ? Un acte ne donne
 * souvent qu'un prénom sur trois, et pas toujours le premier.
 */
export function compareGivenNames(a: string, b: string): { likeness: NameLikeness; shared: number; first: boolean } {
  const split = (s: string) => s.split(/[\s,-]+/).filter((w) => letters(w));
  const [x, y] = [split(a), split(b)];
  let best: NameLikeness = null;
  let shared = 0;
  let first = false;
  x.forEach((word, i) => {
    let found: NameLikeness = null;
    let at = -1;
    y.forEach((other, j) => {
      const l = feminine(word, other) ? null : compareNames(word, other);
      if (l && (!found || RANK[l] > RANK[found])) [found, at] = [l, j];
    });
    if (!found) return;
    shared++;
    if (i === 0 && at === 0) first = true;
    if (!best || RANK[found] > RANK[best]) best = found;
  });
  return { likeness: best, shared, first };
}
