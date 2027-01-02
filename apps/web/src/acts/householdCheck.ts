/**
 * Vérifier un foyer lu par l'IA : quelles lignes concordent, lesquelles posent une
 * question, et ce que dit chaque réponse. Sans affichage.
 *
 * Une ligne que le serveur juge sûre (acts/sure.ts) reçoit sa fiche d'avance. Toute autre
 * personne de la famille attend une réponse : rien n'est créé ni relié sans elle.
 */
import { birthFromAge } from "@stemma84/core";
import type { Candidate } from "./PersonCard.tsx";
import type { CloseKin } from "./householdTree.ts";
import { ageOrYear, husbandIn, isNamed, kindIn, kindOf, makesRecord, parentsIn, type MemberForm } from "./household.ts";

/** Même seuil que le serveur (acts/matching.ts) : au-dessus, la fiche est probablement la bonne. */
const LIKELY = 70;

/** L'utilisateur a demandé à choisir de nouveau : la question reste ouverte, même pour un domestique. */
export const isReopened = (m: MemberForm): boolean => m.auto === false && !m.checked && !m.personId;

/** La ligne n'attend plus rien de l'utilisateur. Un domestique bien lu, sans fiche ressemblante, reste un nom. */
export function isAnswered(m: MemberForm, index: number, candidates: Candidate[]): boolean {
  if (m.personId || m.checked) return true;
  if (isReopened(m)) return false;
  return isNamed(m) && kindOf(m, index) === "other" && !m.doubt && !candidates.some((c) => c.score >= LIKELY);
}

/** Donne leur fiche aux lignes sûres que l'utilisateur n'a pas touchées ; la même liste s'il n'y a rien à faire. */
export function withSure(members: MemberForm[], sure: Record<string, string>, suggestions: Record<string, Candidate[]>): MemberForm[] {
  const taken = new Set(members.map((m) => m.personId));
  let changed = false;
  const next = members.map((m) => {
    const c = suggestions[m.key]?.find((x) => x.id === sure[m.key]);
    if (!c || m.personId || m.checked || m.auto === false || taken.has(c.id)) return m;
    changed = true;
    return { ...m, personId: c.id, personName: `${c.surname.toUpperCase()} ${c.given}`.trim(), sex: m.sex === "U" ? c.sex : m.sex, auto: true };
  });
  return changed ? next : members;
}

/** L'année de naissance que donne la ligne. */
export function bornAbout(m: MemberForm, censusDate: string): string | null {
  const { age, birthYear } = ageOrYear(m.age);
  if (birthYear) return String(birthYear);
  const year = /\d{4}/.exec(censusDate)?.[0];
  return (year && /\d{4}/.exec(birthFromAge(age, year) ?? "")?.[0]) || null;
}

/** La ligne aura une fiche : choisie, ou à créer. */
export const hasRecord = (m: MemberForm, index: number): boolean => Boolean(m.personId || (m.checked && makesRecord(m, index)));

export type KinKind = "child" | "spouse" | "parent";
const linkId = (a: string, kind: "child" | "spouse", b: string) => `${a}.${kind}.${b}`;
/** L'identifiant d'un lien choisi : « a est l'enfant, l'époux ou le parent de b » (acts/household.ts du serveur). */
export const chosenId = (a: string, kind: KinKind, b: string): string => (kind === "parent" ? linkId(b, "child", a) : linkId(a, kind, b));

/** Les liens choisis entre deux lignes, vus de celle-ci. Ceux d'une ligne sans fiche ne comptent pas. */
export function chosenLinks(members: MemberForm[], m: MemberForm, links: Record<string, boolean>): { id: string; kind: KinKind; of: MemberForm }[] {
  return Object.keys(links).flatMap((id) => {
    const [a, kind, b] = id.split(".");
    if (!links[id] || !b || (a !== m.key && b !== m.key)) return [];
    const at = members.findIndex((x) => x.key === (a === m.key ? b : a));
    const of = members[at];
    if (!of || !hasRecord(of, at) || !hasRecord(m, members.indexOf(m))) return [];
    return [{ id, kind: kind === "spouse" ? "spouse" : a === m.key ? "child" : "parent", of }];
  });
}

/** L'autre parent probable : le conjoint de `parent` dans l'arbre ou choisi ici, s'il est dans le foyer. À confirmer. */
export function partnerInList(members: MemberForm[], parent: MemberForm, links: Record<string, boolean>, kin: CloseKin): MemberForm | null {
  const picked = chosenLinks(members, parent, links).find((l) => l.kind === "spouse");
  if (picked) return picked.of;
  const partners = new Set(kin.families.filter((f) => parent.personId && f.partners.includes(parent.personId)).flatMap((f) => f.partners));
  const found = members.filter((x) => x !== parent && x.personId && partners.has(x.personId));
  return found.length === 1 ? found[0]! : null;
}

/** Sans les liens de cette ligne, retirée du foyer : sa clé peut resservir. */
export const withoutLine = (links: Record<string, boolean>, key: string): Record<string, boolean> => Object.fromEntries(Object.entries(links).filter(([id]) => ![id.split(".")[0], id.split(".")[2]].includes(key)));
/** Un lien entre deux lignes choisies, et non « enfant du chef ». */
export const isChosen = (id: string): boolean => id.split(".").length === 3;

/** Les liens que la liste écrit pour cette ligne : leur identifiant pour le serveur (acts/household.ts), et avec qui. */
export function writtenLinks(members: MemberForm[], m: MemberForm): { id: string; of: MemberForm }[] {
  const index = members.indexOf(m);
  const kind = kindIn(members, index);
  const withRecord = (x: MemberForm | undefined, i: number) => (x && x !== m && (x.personId || (x.checked && makesRecord(x, i))) ? x : null);
  const head = withRecord(members[0], 0);
  const other = husbandIn(members, index);
  if (other !== null) {
    const of = withRecord(members[other], other);
    return of ? [{ id: linkId(m.key, "spouse", of.key), of }] : [];
  }
  const parents = parentsIn(members, index);
  if (parents)
    return parents.flatMap((i) => {
      const of = withRecord(members[i], i);
      return of ? [{ id: linkId(m.key, "child", of.key), of }] : [];
    });
  const at = members.findIndex((_, i) => kindIn(members, i) === "spouse");
  if (kind === "spouse") return head && members[at] === m ? [{ id: `${m.key}.spouse`, of: head }] : [];
  if (kind !== "child") return [];
  const spouse = withRecord(members[at], at);
  return [...(head ? [{ id: `${m.key}.head`, of: head }] : []), ...(spouse ? [{ id: `${m.key}.spouse`, of: spouse }] : [])];
}
