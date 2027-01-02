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

/** Une ligne du foyer, telle que la liste l'écrit. `age` : au format GEDCOM (« 48y »). */
export interface HouseholdLine {
  surname: string | null;
  given: string | null;
  sex: string;
  relation: string | null;
  age?: string | null;
  birthYear?: number | null;
}
/** Un parent a au moins ces années de plus que son enfant. */
const GENERATION = 16;
const years = (age: string | null | undefined): number | null => (age ? Number(/(\d+)y/.exec(age)?.[1] ?? 0) : null);
/** De combien `a` est plus âgé que `b` ; null si la liste ne le dit pas. */
function olderBy(a: HouseholdLine, b: HouseholdLine): number | null {
  const [x, y] = [years(a.age), years(b.age)];
  if (x !== null && y !== null) return x - y;
  return a.birthYear && b.birthYear ? b.birthYear - a.birthYear : null;
}

/**
 * Le conjoint d'une femme qui n'est pas celle du chef : « femme Lesbros » chez le chef
 * Garcin, « femme du fils », ou « sa femme » juste après le gendre quand le chef a déjà la
 * sienne, ou est une femme. Rend le rang de ce conjoint, -1 s'il n'est pas dans le foyer,
 * ou null : rien ne dit que ce soit un autre que le chef.
 */
export function spouseOfAnother(lines: HouseholdLine[], index: number): number | null {
  const me = lines[index];
  if (index === 0 || !me || householdKind(me.relation) !== "spouse") return null;
  const other = (i: number) => i > 0 && i !== index && (lines[i]!.sex === "U" || lines[i]!.sex !== me.sex);
  // Le plus proche au-dessus d'elle, comme la liste l'écrit ; sinon le premier en dessous.
  const nearest = (test: (x: HouseholdLine) => boolean) => {
    const found = lines.flatMap((x, i) => (other(i) && test(x) ? [i] : []));
    return found.filter((i) => i < index).at(-1) ?? found[0] ?? null;
  };
  const named = /(?:femme|[eé]poux|[eé]pouse|mari|wife|husband)\s+(?:de\s+|du\s+|of\s+|d['’]\s*)?(\S.*)$/iu.exec((me.relation ?? "").trim())?.[1];
  const name = words(named);
  if (named && name) {
    const son = /^(?:(?:son|leur|sa|the|his|her|their) )?(fils|gendre|fille|son)\b/.exec(name)?.[1];
    if (son) return nearest((x) => new RegExp(`\\b${son}\\b`).test(words(x.relation))) ?? -1;
    const isNamed = (x: HouseholdLine) => {
      const [surname, given] = [words(x.surname), words(x.given)];
      return Boolean((surname && ` ${name} `.includes(` ${surname} `)) || (given && (name === given || name === given.split(" ")[0])));
    };
    if (isNamed(lines[0]!)) return null;
    const at = nearest(isNamed);
    if (at !== null) return at;
    if (/^\p{Lu}/u.test(named) && !isNamed(me)) return -1;
    return null;
  }
  // « sa femme » suit son mari.
  const taken = lines[0]!.sex !== "U" && lines[0]!.sex === me.sex;
  const second = lines.some((x, i) => i > 0 && i < index && householdKind(x.relation) === "spouse" && spouseOfAnother(lines, i) === null);
  return (taken || second) && other(index - 1) && lines[index - 1]!.sex !== "U" ? index - 1 : null;
}

/**
 * Les parents d'un enfant qui n'est pas celui du chef : « leur fils » Lesbros, après le
 * gendre Lesbros et sa femme, chez le chef Garcin. Le père porte son nom, est au-dessus de
 * lui dans la liste et assez âgé ; la mère est celle que la liste lui donne pour femme.
 * Chez une femme chef de ménage, ses enfants ne portent pas son nom : seul « leur » compte.
 */
export function parentsNotHead(lines: HouseholdLine[], index: number): { father: number; mother: number | null } | null {
  const [me, head] = [lines[index], lines[0]];
  const surname = words(me?.surname);
  if (index === 0 || !me || !head || !surname || householdKind(me.relation) !== "child") return null;
  const their = /^(leurs?|their)\b/.test(words(me.relation));
  if (head.sex === "F" ? !their : !words(head.surname) || words(head.surname) === surname) return null;
  const wives = new Map<number, number>();
  lines.forEach((_, i) => {
    const husband = spouseOfAnother(lines, i);
    if (husband !== null && husband > 0 && !wives.has(husband)) wives.set(husband, i);
  });
  const men = lines.flatMap((x, i) => {
    if (i === 0 || i >= index || x.sex === "F" || words(x.surname) !== surname || (olderBy(x, me) ?? GENERATION) < GENERATION) return [];
    // Un autre enfant du même nom, sans femme, est plutôt son frère.
    return wives.has(i) || householdKind(x.relation) !== "child" ? [i] : [];
  });
  const father = men.filter((i) => wives.has(i)).at(-1) ?? men[0];
  return father === undefined ? null : { father, mother: wives.get(father) ?? null };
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
