/**
 * Prénoms les plus originaux de l'arbre : ceux que la France a le moins donnés
 * depuis 1900, d'après le fichier des prénoms de l'Insee (catalogues.db).
 *
 * - Tous les prénoms d'une personne comptent, pas seulement le premier. Un
 *   prénom composé est lu morceau par morceau (« Marie-Cunégonde » : Marie, puis
 *   Cunégonde), pour qu'un composé de prénoms courants ne passe pas pour rare.
 * - Un prénom absent du fichier est le plus original de tous, sauf s'il ne
 *   diffère que d'une lettre d'un prénom courant : c'est alors presque toujours
 *   une faute de frappe ou une ancienne orthographe (« Antoinne »).
 * - Sans catalogue (certains essais), la liste est vide.
 */
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fold } from "@stemma84/core";
import { cataloguePath } from "../catalogues/lookup.ts";

/** Au-delà de ce nombre de naissances depuis 1900, un prénom n'est plus original. */
const RARE_BELOW = 5000;
/** À partir de ce nombre, un prénom est courant : une lettre d'écart est une faute. */
const COMMON_FROM = 1000;
/** Personnes citées pour chaque prénom ; les autres sont seulement comptées. */
const SHOWN_BEARERS = 3;
/** Ce qu'on écrit à la place d'un prénom inconnu, et les mots de liaison. */
const NOT_NAMES = new Set([
  "inconnu", "inconnue", "anonyme", "sans", "prenom", "nom", "non", "nomme", "nommee", "enfant", "fils", "fille", "garcon", "mort", "morte",
  "vivant", "vivante", "prive", "privee", "jumeau", "jumelle", "veuve", "veuf", "aine", "ainee", "cadet", "cadette", "jeune", "vieux",
  "unknown", "private", "living", "stillborn", "des", "del", "van", "von", "les",
]);

export interface RareName {
  name: string;
  /** Naissances en France depuis 1900 ; 0 : absent du fichier de l'Insee. */
  births: number;
  persons: number;
  bearers: { id: string; name: string; year: number | null }[];
}

/** Vrai si une seule lettre ajoutée, retirée ou changée (ou deux voisines échangées) sépare les deux mots. */
export function oneLetterApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  const x = a.slice(start, a.length - end);
  const y = b.slice(start, b.length - end);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}

/** Les prénoms d'un champ « prénoms », sans guillemets, initiales, surnom (« dit … ») ni mention « inconnu ». */
export function words(given: string): string[] {
  return given
    .replace(/\s(dit|dite)\s.*$/i, "")
    .split(/[\s,;/-]+/)
    .map((w) => w.replace(/^[^\p{L}]+|[^\p{L}.]+$/gu, ""))
    .filter((w) => /^[\p{L}\p{M}'’]{3,}$/u.test(w) && !NOT_NAMES.has(fold(w)));
}

export function rareNames(db: DatabaseSync, limit = 10, path = cataloguePath()): RareName[] {
  if (!existsSync(path)) return [];
  const rows = db
    .prepare(
      `SELECT n.person_id, n.given, n.surname FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL
       WHERE n.position = 0 AND n.deleted_at IS NULL AND n.given <> '' ORDER BY n.person_id`,
    )
    .all() as { person_id: string; given: string; surname: string | null }[];
  const all = new Map<string, { spellings: Map<string, number>; people: Map<string, string> }>();
  for (const r of rows) {
    for (const word of words(r.given)) {
      const k = fold(word);
      const e = all.get(k) ?? { spellings: new Map<string, number>(), people: new Map<string, string>() };
      e.spellings.set(word, (e.spellings.get(word) ?? 0) + 1);
      e.people.set(r.person_id, [(r.surname ?? "").toUpperCase(), r.given].filter(Boolean).join(" "));
      all.set(k, e);
    }
  }

  const catalogue = new DatabaseSync(path, { readOnly: true });
  let ranked: { key: string; births: number }[];
  try {
    // Un même prénom peut avoir plusieurs lignes, selon ses accents (« Désiré », « Desire »).
    const find = catalogue.prepare("SELECT SUM(births_male + births_female) AS births FROM given_names WHERE folded = ?");
    ranked = [...all.keys()].map((key) => ({ key, births: Number(find.get(key)?.births ?? 0) })).filter((r) => r.births < RARE_BELOW);
    if (ranked.some((r) => r.births === 0)) {
      const common = (
        catalogue.prepare("SELECT folded FROM given_names GROUP BY folded HAVING SUM(births_male + births_female) >= ?").all(COMMON_FROM) as { folded: string }[]
      ).map((r) => r.folded);
      ranked = ranked.filter((r) => r.births > 0 || !common.some((c) => oneLetterApart(r.key, c)));
    }
  } catch {
    return []; // catalogue d'une autre version : on fait sans
  } finally {
    catalogue.close();
  }

  const born = db.prepare(
    `SELECT MIN(CAST(substr(date_sort, 1, 4) AS INTEGER)) AS year FROM events
     WHERE person_id = ? AND deleted_at IS NULL AND type IN ('BIRT', 'BAPM', 'CHR') AND date_sort IS NOT NULL`,
  );
  return ranked
    .sort((a, b) => a.births - b.births || all.get(a.key)!.people.size - all.get(b.key)!.people.size || a.key.localeCompare(b.key))
    .slice(0, limit)
    .map(({ key, births }) => {
      const e = all.get(key)!;
      const name = [...e.spellings.entries()].sort((a, b) => b[1] - a[1])[0]![0];
      const bearers = [...e.people.entries()]
        .map(([id, full]) => ({ id, name: full, year: Number(born.get(id)?.year) || null }))
        .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999))
        .slice(0, SHOWN_BEARERS);
      return { name, births, persons: e.people.size, bearers };
    });
}
