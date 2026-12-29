/**
 * Le recensement par foyer : ce que veut dire le lien écrit avec le chef de ménage,
 * et les années des recensements français.
 *
 * Le lien est un texte libre (« leur fils », « belle-mère », « domestique »). On n'en
 * tire que des réponses par défaut, que l'utilisateur corrige : une fiche ou le nom
 * seul, et quels liens de parenté lui proposer. Dans le doute, rien n'est proposé.
 */
import { fold } from "./entry-format.ts";

/**
 * head : le chef ; spouse : son conjoint ; child : son enfant ; family : un autre parent
 * (aucun lien proposé) ; other : domestique, pensionnaire, ou lien non dit.
 */
export type HouseholdKind = "head" | "spouse" | "child" | "family" | "other";

const words = (s: string | null | undefined) => fold(s ?? "").replace(/[^a-z]+/g, " ").trim();

const STAFF =
  /\b(domestique|servante?|serviteur|service|bonne|cuisinier|cuisiniere|valet|chambre|menage|ferme|berger|journalier|journaliere|ouvrier|ouvriere|apprenti|apprentie|commis|employee?|garcon|pensionnaire|locataire|logeur|hote|visiteur|visiteuse|ami|amie|voisine?|nourrice|nourrisson|pupille|assistee?|eleve|gouvernante|precepteur|servant|maid|lodger|boarder|visitor|apprentice|nurse|cook|labourer|farmhand|housekeeper)\b/;
const ENGLISH_SON = /^((his|her|their) )?son$/;
const RELATIVE =
  /\b(beau|belle|petite?s?|arriere|gendre|bru|neveu|niece|grand|grande|pere|mere|frere|soeur|oncle|tante|cousine?|parente?|aieule?|veuve?|adoptifs?|adoptive|lit|premier|premiere|precedent|law|step\w*|grand\w+|nephew|father|mother|brother|sister|uncle|aunt|cousin|adopted)\b/;

export function householdKind(relation: string | null | undefined): HouseholdKind {
  const r = words(relation);
  if (!r) return "other";
  if (/^(le |la )?(chef|cheffe|head)\b/.test(r)) return "head";
  if (STAFF.test(r)) return "other";
  if (RELATIVE.test(r)) return "family";
  if (/\b(epouse|epoux|femme|mari|conjointe?|wife|husband|spouse)\b/.test(r)) return "spouse";
  // « son » seul est anglais ; dans « son associé », c'est le possessif français.
  if (/\b(fils|fille|enfant|daughter|child)\b/.test(r) || ENGLISH_SON.test(r)) return "child";
  return "other";
}

/** Le sexe que dit le lien, ou null. */
export function relationSex(relation: string | null | undefined): "M" | "F" | null {
  const r = words(relation);
  if (/\b(epouse|femme|fille|mere|soeur|tante|niece|cousine|bru|servante|bonne|veuve|cuisiniere|ouvriere|wife|daughter|mother|sister|aunt|maid)\b/.test(r)) return "F";
  if (/\b(epoux|mari|fils|pere|frere|oncle|neveu|gendre|serviteur|veuf|husband|father|brother|uncle|nephew)\b/.test(r) || ENGLISH_SON.test(r)) return "M";
  return null;
}

/**
 * Recensements nominatifs français : tous les cinq ans depuis 1836, sauf 1872 (au lieu
 * de 1871) et 1916 et 1941, qui n'ont pas eu lieu. Toutes les listes n'ont pas été gardées.
 */
export const FRENCH_CENSUS_YEARS: readonly number[] = [
  1836, 1841, 1846, 1851, 1856, 1861, 1866, 1872, 1876, 1881, 1886, 1891, 1896, 1901, 1906, 1911, 1921, 1926, 1931, 1936, 1946,
];
