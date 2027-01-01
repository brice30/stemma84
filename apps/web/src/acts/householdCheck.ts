/**
 * Vérifier un foyer lu par l'IA : quelles lignes concordent, lesquelles posent une
 * question, et ce que dit chaque réponse. Sans affichage.
 *
 * Une ligne que le serveur juge sûre (acts/sure.ts) reçoit sa fiche d'avance. Toute autre
 * personne de la famille attend une réponse : rien n'est créé ni relié sans elle.
 */
import { birthFromAge } from "@stemma84/core";
import type { Candidate } from "./PersonCard.tsx";
import { ageOrYear, isNamed, kindOf, makesRecord, type MemberForm } from "./household.ts";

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

/** Les liens que la liste écrit pour cette ligne : leur identifiant pour le serveur (acts/household.ts), et avec qui. */
export function writtenLinks(members: MemberForm[], m: MemberForm): { id: string; of: MemberForm }[] {
  const index = members.indexOf(m);
  const kind = kindOf(m, index);
  const withRecord = (x: MemberForm | undefined, i: number) => (x && x !== m && (x.personId || (x.checked && makesRecord(x, i))) ? x : null);
  const head = withRecord(members[0], 0);
  const at = members.findIndex((x, i) => kindOf(x, i) === "spouse");
  if (kind === "spouse") return head && members[at] === m ? [{ id: `${m.key}.spouse`, of: head }] : [];
  if (kind !== "child") return [];
  const spouse = withRecord(members[at], at);
  return [...(head ? [{ id: `${m.key}.head`, of: head }] : []), ...(spouse ? [{ id: `${m.key}.spouse`, of: spouse }] : [])];
}
