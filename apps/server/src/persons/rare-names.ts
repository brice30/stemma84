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
 *
 * allGivenNames donne la liste complète, pour la page « Prénoms » : mêmes règles,
 * mais les prénoms courants et les fautes probables (signalées) y sont aussi.
 */
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fold } from "@stemma84/core";
import { cataloguePath } from "../catalogues/lookup.ts";
import { feastDay } from "./feast-days.ts";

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

interface Borne {
  spellings: Map<string, number>;
  people: Map<string, { name: string; sex: string | null }>;
}

/** Chaque prénom de l'arbre (sans accents ni majuscules), ses orthographes et ses porteurs. */
function borneNames(db: DatabaseSync): Map<string, Borne> {
  const rows = db
    .prepare(
      `SELECT n.person_id, n.given, n.surname, p.sex FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL
       WHERE n.position = 0 AND n.deleted_at IS NULL AND n.given <> '' ORDER BY n.person_id`,
    )
    .all() as { person_id: string; given: string; surname: string | null; sex: string | null }[];
  const all = new Map<string, Borne>();
  for (const r of rows) {
    for (const word of words(r.given)) {
      const k = fold(word);
      const e = all.get(k) ?? { spellings: new Map(), people: new Map() };
      e.spellings.set(word, (e.spellings.get(word) ?? 0) + 1);
      e.people.set(r.person_id, { name: [(r.surname ?? "").toUpperCase(), r.given].filter(Boolean).join(" "), sex: r.sex });
      all.set(k, e);
    }
  }
  return all;
}

/** Les orthographes d'un prénom, la plus employée d'abord. */
const spellingsOf = (e: Borne) => [...e.spellings.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);

/** Prénoms courants du catalogue, le plus donné d'abord. */
const commonNames = (catalogue: DatabaseSync) =>
  catalogue
    .prepare("SELECT name, folded, SUM(births_male + births_female) AS births FROM given_names GROUP BY folded HAVING births >= ? ORDER BY births DESC")
    .all(COMMON_FROM) as { name: string; folded: string }[];

type Years = [first: number, last: number] | null;

export interface GivenNameLine {
  name: string;
  /** Autres orthographes rencontrées dans l'arbre. */
  others: string[];
  /** Personnes de l'arbre qui le portent, à n'importe quelle place. */
  persons: number;
  male: number;
  female: number;
  /** Naissances en France depuis 1900 (0 : absent du fichier de l'Insee) ; null sans catalogue. */
  births: { all: number; male: number; female: number } | null;
  /** Première et dernière année de naissance connues de ses porteurs, et de ceux de chaque sexe. */
  years: { all: Years; male: Years; female: Years };
  /** Jour de la fête, « MM-JJ ». */
  feast: string | null;
  /** Prénom courant à une lettre près : faute de frappe ou ancienne orthographe probable. */
  near: string | null;
}

/** Tous les prénoms de l'arbre, du plus rare au plus donné en France ; les fautes probables suivent les autres absents. */
export function allGivenNames(db: DatabaseSync, path = cataloguePath()): GivenNameLine[] {
  const years = new Map(
    (
      db
        .prepare(
          `SELECT person_id, MIN(CAST(substr(date_sort, 1, 4) AS INTEGER)) AS year FROM events
           WHERE person_id IS NOT NULL AND deleted_at IS NULL AND type IN ('BIRT', 'BAPM', 'CHR') AND date_sort IS NOT NULL GROUP BY person_id`,
        )
        .all() as { person_id: string; year: number }[]
    ).map((r) => [r.person_id, Number(r.year)]),
  );
  const lines = [...borneNames(db).entries()].map(([key, e]) => {
    const [name = key, ...others] = spellingsOf(e);
    const people = [...e.people.entries()];
    const males = people.filter(([, p]) => p.sex === "M");
    const females = people.filter(([, p]) => p.sex === "F");
    const span = (list: typeof people): Years => {
      const born = list.map(([id]) => years.get(id)).filter((y): y is number => Boolean(y)).sort((a, b) => a - b);
      return born.length > 0 ? [born[0]!, born.at(-1)!] : null;
    };
    const line: GivenNameLine = {
      name,
      others,
      persons: people.length,
      male: males.length,
      female: females.length,
      births: null,
      years: { all: span(people), male: span(males), female: span(females) },
      feast: feastDay(name),
      near: null,
    };
    return { key, line };
  });
  if (existsSync(path)) {
    const catalogue = new DatabaseSync(path, { readOnly: true });
    try {
      const find = catalogue.prepare("SELECT SUM(births_male) AS male, SUM(births_female) AS female FROM given_names WHERE folded = ?");
      const common = commonNames(catalogue);
      for (const { key, line } of lines) {
        const r = find.get(key);
        const [male, female] = [Number(r?.male ?? 0), Number(r?.female ?? 0)];
        line.births = { all: male + female, male, female };
        if (male + female === 0) line.near = common.find((c) => oneLetterApart(key, c.folded))?.name ?? null;
      }
    } catch {
      for (const { line } of lines) line.births = null; // catalogue d'une autre version : on fait sans
    } finally {
      catalogue.close();
    }
  }
  return lines
    .map(({ line }) => line)
    .sort(
      (a, b) =>
        (a.births?.all ?? 0) - (b.births?.all ?? 0) || Number(a.near !== null) - Number(b.near !== null) || a.persons - b.persons || a.name.localeCompare(b.name, "fr"),
    );
}

export function rareNames(db: DatabaseSync, limit = 10, path = cataloguePath()): RareName[] {
  if (!existsSync(path)) return [];
  const all = borneNames(db);

  const catalogue = new DatabaseSync(path, { readOnly: true });
  let ranked: { key: string; births: number }[];
  try {
    // Un même prénom peut avoir plusieurs lignes, selon ses accents (« Désiré », « Desire »).
    const find = catalogue.prepare("SELECT SUM(births_male + births_female) AS births FROM given_names WHERE folded = ?");
    ranked = [...all.keys()].map((key) => ({ key, births: Number(find.get(key)?.births ?? 0) })).filter((r) => r.births < RARE_BELOW);
    if (ranked.some((r) => r.births === 0)) {
      const common = commonNames(catalogue).map((r) => r.folded);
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
      const name = spellingsOf(e)[0]!;
      const bearers = [...e.people.entries()]
        .map(([id, p]) => ({ id, name: p.name, year: Number(born.get(id)?.year) || null }))
        .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999))
        .slice(0, SHOWN_BEARERS);
      return { name, births, persons: e.people.size, bearers };
    });
}
