/**
 * Variantes des noms de famille, confirmées par l'utilisateur (Réglages →
 * Dictionnaires → Noms de famille, table surname_links) : « DUPONT », « DUPOND »
 * et « DUPON » sont un même nom. Elles servent à la recherche de personnes et
 * dans le texte des actes, aux doublons, à l'entourage et à la saisie d'un acte.
 *
 * Rien n'est réécrit : chaque fiche garde le nom tel que l'acte le donne.
 */
import type { DatabaseSync } from "node:sqlite";
import { compareNames, editDistance, fold, soundKey } from "@stemma84/core";
import { deleteRow, insertRow } from "../tree/write.ts";
import { Invalid } from "../routes/edit.ts";

/** Un nom sans accents, majuscules ni ponctuation : « Le Fèvre » et « LE FEVRE ». */
export const nameKey = (name: string) => fold(name).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

interface Link {
  id: string;
  a: string;
  b: string;
  same: boolean;
}
const links = (db: DatabaseSync): Link[] =>
  (db.prepare("SELECT id, name_a, name_b, is_same FROM surname_links WHERE deleted_at IS NULL ORDER BY created_at, rowid").all() as Record<string, unknown>[]).map((l) => ({
    id: String(l.id),
    a: String(l.name_a),
    b: String(l.name_b),
    same: l.is_same === 1,
  }));

export interface Variants {
  /** La même clé pour toutes les variantes d'un nom. */
  key: (name: string) => string;
  /** Les autres façons d'écrire ce nom. */
  of: (name: string) => string[];
}

function group(list: Link[]): Variants {
  const groups = new Map<string, Map<string, string>>();
  for (const { a, b, same } of list) {
    if (!same) continue;
    const merged = new Map([...(groups.get(nameKey(a)) ?? [[nameKey(a), a]]), ...(groups.get(nameKey(b)) ?? [[nameKey(b), b]])]);
    for (const k of merged.keys()) groups.set(k, merged);
  }
  return {
    key: (name) => {
      const k = nameKey(name);
      const mine = groups.get(k);
      return mine ? [...mine.keys()].sort()[0]! : k;
    },
    of: (name) => {
      const k = nameKey(name);
      return [...(groups.get(k) ?? [])].filter(([other]) => other !== k).map(([, spelling]) => spelling);
    },
  };
}
export const surnameVariants = (db: DatabaseSync): Variants => group(links(db));

export interface Surname {
  name: string;
  persons: number;
  variants: string[];
}
export interface SurnameSuggestion {
  a: string;
  b: string;
  personsA: number;
  personsB: number;
  /** sound : se prononcent pareil ; close : à une ou deux lettres près. */
  likeness: "sound" | "close";
}
const MAX_SUGGESTIONS = 100;

/** Les noms de famille de l'arbre, et ceux qui se ressemblent sans avoir encore été jugés. */
export function surnames(db: DatabaseSync): { surnames: Surname[]; suggestions: SurnameSuggestion[] } {
  const all = new Map<string, { persons: Set<string>; spellings: Map<string, number> }>();
  for (const r of db
    .prepare(
      `SELECT n.surname, n.person_id FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL
       WHERE n.deleted_at IS NULL AND n.surname IS NOT NULL AND trim(n.surname) <> ''`,
    )
    .all() as { surname: string; person_id: string }[]) {
    const k = nameKey(r.surname);
    if (!k) continue;
    const e = all.get(k) ?? { persons: new Set(), spellings: new Map() };
    e.persons.add(r.person_id);
    e.spellings.set(r.surname, (e.spellings.get(r.surname) ?? 0) + 1);
    all.set(k, e);
  }
  const known = links(db);
  const variants = group(known);
  const list = [...all.values()]
    .map((e) => {
      const name = [...e.spellings].sort((x, y) => y[1] - x[1])[0]![0];
      return { name, persons: e.persons.size, variants: variants.of(name) };
    })
    .sort((x, y) => x.name.localeCompare(y.name, "fr", { sensitivity: "base" }));

  const pair = (a: string, b: string) => [variants.key(a), variants.key(b)].sort().join("|");
  const refused = new Set(known.filter((l) => !l.same).map((l) => pair(l.a, l.b)));
  const found: SurnameSuggestion[] = [];
  // Comparer coûte : seuls passent les noms de même son, ou de même initiale à deux lettres près.
  const quick = list.map((s) => ({ sound: soundKey(s.name), key: nameKey(s.name).replace(/[^a-z]/g, ""), digits: /\d/.test(s.name) }));
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const [qx, qy] = [quick[i]!, quick[j]!];
      // « X1 », « X2 » : des noms d'attente, pas des variantes.
      if (qx.digits || qy.digits) continue;
      if (qx.sound !== qy.sound && (qx.key[0] !== qy.key[0] || Math.abs(qx.key.length - qy.key.length) > 2 || editDistance(qx.key, qy.key) > 2)) continue;
      const [x, y] = [list[i]!, list[j]!];
      const likeness = compareNames(x.name, y.name);
      if (!likeness || variants.key(x.name) === variants.key(y.name) || refused.has(pair(x.name, y.name))) continue;
      // Le nom le plus porté d'abord : c'est à lui qu'on rattache l'autre.
      const [a, b] = x.persons >= y.persons ? [x, y] : [y, x];
      found.push({ a: a.name, b: b.name, personsA: a.persons, personsB: b.persons, likeness: likeness === "close" ? "close" : "sound" });
    }
  const order = (s: SurnameSuggestion) => (s.likeness === "sound" ? 1e6 : 0) + s.personsA + s.personsB;
  // Un nom proche de plusieurs variantes d'un même groupe n'est proposé qu'une fois.
  const asked = new Set<string>();
  const suggestions = found.sort((x, y) => order(y) - order(x)).filter((s) => !asked.has(pair(s.a, s.b)) && asked.add(pair(s.a, s.b)));
  return { surnames: list, suggestions: suggestions.slice(0, MAX_SUGGESTIONS) };
}

/** Dit de deux noms qu'ils sont le même, ou qu'ils sont différents. */
export function linkSurnames(db: DatabaseSync, a: string, b: string, same: boolean): void {
  if (!nameKey(a) || !nameKey(b) || nameKey(a) === nameKey(b)) throw new Invalid("invalid");
  const known = links(db);
  const variants = group(known);
  const [ka, kb] = [variants.key(a), variants.key(b)];
  if (ka === kb) {
    if (!same) throw new Invalid("invalid");
    return;
  }
  const refusals = known.filter((l) => !l.same && [variants.key(l.a), variants.key(l.b)].sort().join("|") === [ka, kb].sort().join("|"));
  if (!same && refusals.length) return;
  for (const l of refusals) deleteRow(db, "surname_links", l.id);
  insertRow(db, "surname_links", { name_a: a, name_b: b, is_same: same ? 1 : 0 });
}

/** Retire un nom de ses variantes ; les autres restent ensemble. */
export function separateSurname(db: DatabaseSync, name: string): boolean {
  const k = nameKey(name);
  const others = surnameVariants(db).of(name);
  if (!others.length) return false;
  for (const l of links(db)) if (l.same && (nameKey(l.a) === k || nameKey(l.b) === k)) deleteRow(db, "surname_links", l.id);
  // Le nom retiré pouvait être le seul lien entre les autres.
  for (const other of others.slice(1)) linkSurnames(db, others[0]!, other, true);
  linkSurnames(db, others[0]!, name, false);
  return true;
}
