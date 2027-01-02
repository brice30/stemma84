/**
 * Le tableau d'un recensement tel qu'il est tapé, et ce qui part au serveur
 * (/api/census). Il vit à côté des personnes de l'acte dans la page de saisie :
 * passer d'un type d'acte au recensement, et retour, ne perd rien.
 */
import { householdKind, parentsNotHead, parseAgeInput, relationSex, spouseOfAnother, type HouseholdKind, type HouseholdLine } from "@stemma84/core";

export interface MemberForm {
  key: string;
  personId: string | null;
  personName: string;
  given: string;
  surname: string;
  sex: string;
  /** Tel qu'il est écrit : un âge (« 35 ans ») ou une année (« 1866 »). */
  age: string;
  occupation: string;
  relation: string;
  /** Sans fiche choisie : en créer une (vrai), garder le nom seul (faux), ou selon le lien (null). */
  record: boolean | null;
  /** Fiche que l'IA pense reconnaître : une piste à confirmer. */
  hintId: string | null;
  /** Ce que l'IA lit mal sur cette ligne. */
  doubt: string;
  /** Fiche cochée d'avance parce que tout concorde (vrai) ; l'utilisateur l'a retirée ou choisie lui-même (faux). */
  auto: boolean | null;
  /** L'utilisateur a répondu pour cette ligne. */
  checked: boolean;
}

export const emptyMember = (key: string): MemberForm => ({ key, personId: null, personName: "", given: "", surname: "", sex: "U", age: "", occupation: "", relation: "", record: null, hintId: null, doubt: "", auto: null, checked: false });
export const emptyHousehold = (): MemberForm[] => ["m1", "m2", "m3"].map(emptyMember);
export const isMemberFilled = (m: MemberForm): boolean => Boolean(m.personId || [m.given, m.surname, m.age, m.occupation, m.relation].some((v) => v.trim()));
export const isNamed = (m: MemberForm): boolean => Boolean(m.personId || m.given.trim() || m.surname.trim());
/** La première ligne est le chef de ménage, quoi qu'on y écrive. */
export const kindOf = (m: MemberForm, index: number): HouseholdKind => (index === 0 ? "head" : householdKind(m.relation));
/** Dans son foyer : « femme Lesbros » n'est pas l'épouse du chef Garcin. */
export const kindIn = (members: MemberForm[], index: number): HouseholdKind => (husbandIn(members, index) === null && parentsIn(members, index) === null ? kindOf(members[index]!, index) : "family");
const asLines = (members: MemberForm[]): HouseholdLine[] =>
  members.map((m) => {
    const { age, birthYear } = ageOrYear(m.age);
    return { surname: m.surname, given: m.given, sex: sexOfMember(m), relation: m.relation, age: parseAgeInput(age) || null, birthYear };
  });
/** Les parents de « leur fils » quand ce n'est pas le chef : leurs rangs, le père d'abord. */
export const parentsIn = (members: MemberForm[], index: number): number[] | null => {
  const p = parentsNotHead(asLines(members), index);
  return p && [p.father, p.mother].filter((i): i is number => i !== null);
};
/** Le rang du conjoint que la ligne nomme, -1 s'il n'est pas dans le foyer ; null : aucun autre que le chef. */
export const husbandIn = (members: MemberForm[], index: number): number | null => spouseOfAnother(asLines(members), index);
export const sexOfMember = (m: MemberForm): string => (m.sex !== "U" ? m.sex : (relationSex(m.relation) ?? "U"));
/** Par défaut : une fiche pour le chef et sa famille, le nom seul pour les autres. */
export const makesRecord = (m: MemberForm, index: number): boolean => m.record ?? kindOf(m, index) !== "other";
export const nextMemberKey = (list: MemberForm[]): string => {
  for (let n = 1; ; n++) if (!list.some((m) => m.key === `m${n}`)) return `m${n}`;
};

/** « 1866 » est une année de naissance ; tout le reste est un âge. */
export function ageOrYear(typed: string): { age: string; birthYear: number | null } {
  const v = typed.trim();
  const year = /^\d{4}$/.test(v) ? Number(v) : 0;
  return year >= 1000 && year <= 2200 ? { age: "", birthYear: year } : { age: v, birthYear: null };
}

export const memberBody = (m: MemberForm, index: number): Record<string, unknown> => ({
  key: m.key,
  personId: m.personId,
  given: m.given,
  surname: m.surname,
  sex: sexOfMember(m),
  ...ageOrYear(m.age),
  occupation: m.occupation,
  relation: m.relation,
  record: makesRecord(m, index),
});

/** Les lignes remplies, avec leur rang d'origine : une première ligne vide laisse sa place à la suivante. */
export const filledMembers = (list: MemberForm[]): MemberForm[] => list.filter(isMemberFilled);

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
/** Les lignes d'un foyer déjà enregistré : chacune a déjà sa réponse. `age` : l'âge comme on le tape. */
export function savedMembers(list: SavedMember[], age: (stored: string) => string): MemberForm[] {
  return list.map((m, i) => ({
    ...emptyMember(`m${i + 1}`),
    personId: m.personId,
    personName: m.personName,
    given: m.given ?? "",
    surname: m.surname ?? "",
    sex: m.sex,
    age: m.birthYear ? String(m.birthYear) : m.age ? age(m.age) : "",
    occupation: m.occupation ?? "",
    relation: m.relation ?? "",
    record: m.personId ? null : false,
    hintId: m.hintId,
    auto: false,
    checked: true,
  }));
}
export interface SavedMember {
  personId: string | null;
  personName: string;
  given: string | null;
  surname: string | null;
  sex: string;
  age: string | null;
  birthYear: number | null;
  occupation: string | null;
  relation: string | null;
  hintId: string | null;
}
/** Cette ligne devient la première, celle du chef de ménage. */
export function asHead(list: MemberForm[], key: string): MemberForm[] {
  const m = list.find((x) => x.key === key);
  if (!m) return list;
  const noHead = (x: MemberForm) => (/^\s*(chef|head)\b/i.test(x.relation) ? { ...x, relation: "" } : x);
  return [{ ...m, relation: "" }, ...list.filter((x) => x !== m).map(noHead)];
}

/** Les lignes proposées par l'IA. Les fiches qu'elle reconnaît restent des pistes : aucune n'est choisie. */
export function proposedMembers(raw: unknown): MemberForm[] {
  const list = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  return list.map((m, i) => ({
    ...emptyMember(`m${i + 1}`),
    given: text(m.given),
    surname: text(m.surname),
    sex: m.sex === "M" || m.sex === "F" ? m.sex : "U",
    age: text(m.birthYear) || text(m.age),
    occupation: text(m.occupation),
    relation: text(m.relation),
    hintId: text(m.personId) || null,
    doubt: text(m.doubt),
  }));
}
