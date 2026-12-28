/**
 * Détails d'une vignette quand on zoome : passé DETAIL_FROM, le texte grandit
 * moins vite que la case, et la place gagnée reçoit d'autres lignes (dates
 * complètes, lieux, profession, unions, enfants, parents), les plus utiles
 * d'abord et seulement celles qui tiennent en entier.
 */
import { t } from "../i18n.ts";
import type { TreeSymbols } from "./symbols.ts";

export interface PersonDetails {
  birth: string | null;
  birthPlace: string | null;
  death: string | null;
  deathPlace: string | null;
  age: { n: number; approx: boolean } | null;
  occupations: string[];
  unions: { partner: string; date: string | null }[];
  children: number;
  parents: string[];
  portraitId: string | null;
}

/** Échelle où la vignette passe aux détails : assez de place pour ne rien perdre de son contenu ordinaire. */
export const DETAIL_FROM = 1.55;
/** Échelle à partir de laquelle le texte cesse de suivre le zoom. */
const TEXT_FROM = 1.25;
/** Hauteur d'une ligne et largeur moyenne d'un caractère, en points, avant réduction (.card-details). */
export const LINE_H = 14.5;
const CHAR_W = 5.7;
const PAD_X = 16;
const PAD_Y = 10;
export const PORTRAIT_W = 44;

/** Réduction du contenu de la case à cette échelle : 1 = taille ordinaire. */
export const detailFactor = (scale: number) => (scale <= TEXT_FROM ? 1 : (TEXT_FROM / scale) ** 0.7);

export interface DetailLine {
  key: string;
  text: string;
}
/** Les lignes sous le nom, pour une case de w × h ; `extra` : le lien de parenté de l'arbre compact. */
export function detailLines(d: PersonDetails, symbols: TreeSymbols, box: { w: number; h: number; factor: number; portrait: boolean; marks: boolean; extra?: string }): DetailLine[] {
  const width = box.w / box.factor - PAD_X - (box.portrait ? PORTRAIT_W + 8 : 0);
  const room = Math.floor((box.h / box.factor - PAD_Y) / LINE_H) - 1 - (box.marks ? 1 : 0);
  const fits = (text: string) => text.length * CHAR_W <= width;
  // Rang d'importance (le plus petit d'abord) ; l'ordre d'affichage est celui de la liste.
  const lines: (DetailLine & { rank: number })[] = [];
  const add = (key: string, rank: number, text: string) => lines.push({ key, rank, text });
  const event = (key: string, rank: number, symbol: string, date: string | null, place: string | null, age = "") => {
    if (!date && !place) return;
    const one = date ? `${symbol} ${date}${age}${place ? ` · ${place}` : ""}` : `${symbol} ${place}`;
    if (!date || !place || fits(one)) return add(key, rank, one);
    add(key, rank, `${symbol} ${date}${age}`);
    add(`${key}-place`, rank + 2, place);
  };
  event("birth", 1, symbols.birth, d.birth, d.birthPlace);
  event("death", 2, symbols.death, d.death, d.deathPlace, d.age ? ` (${d.age.approx ? "~" : ""}${t("tree.compactAge", { n: d.age.n })})` : "");
  if (d.occupations.length) add("job", 5, d.occupations.join(", "));
  d.unions.forEach((u, i) => add(`union-${i}`, 6 + i / 100, `${symbols.union} ${[u.partner, u.date].filter(Boolean).join(" · ")}`));
  if (d.children) add("children", 7, t("tree.details.children", { n: d.children }));
  if (d.parents.length) add("parents", 8, t("tree.details.parents", { names: d.parents.join(", ") }));
  if (box.extra) add("extra", 0, box.extra);
  const kept = new Set([...lines].sort((a, b) => a.rank - b.rank).slice(0, Math.max(0, room)));
  return lines.filter((l) => kept.has(l)).map(({ key, text }) => ({ key, text }));
}
