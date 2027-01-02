/**
 * L'arbre du foyer pendant la vérification d'un recensement : qui va où, sans affichage.
 *
 * Chaque ligne est à l'une de ces places : le chef et son conjoint, leurs enfants, leurs
 * parents, ou « autres ». Les liens de l'arbre passent d'abord ; sinon, seuls le
 * conjoint et les enfants que la liste écrit sont placés, et leur lien est marqué comme lu
 * dans la liste seulement (`solid` faux). Une belle-mère ou un neveu que l'arbre ne relie
 * pas reste dans « autres », avec le lien tel qu'il est écrit : rien n'est déduit.
 */
import type { Candidate } from "./PersonCard.tsx";
import { filledMembers, isNamed, kindIn, sexOfMember, type MemberForm } from "./household.ts";

export interface KinPerson {
  surname: string;
  given: string;
  sex: string;
  birth: number | null;
  death: number | null;
}
export interface CloseKin {
  people: Record<string, KinPerson>;
  families: { id: string; partners: string[]; children: string[] }[];
}
export const NO_KIN: CloseKin = { people: {}, families: [] };

/** Même seuil que le serveur (acts/matching.ts) : au-dessus, la fiche est probablement la bonne. */
const LIKELY = 70;

/** found : fiche choisie ; confirm : fiche proposée, pas encore choisie ; new : aucune ; absent : dans l'arbre, pas dans la liste. */
export type BoxState = "found" | "confirm" | "new" | "absent";
export interface TreeBox {
  /** Ligne du foyer ; null pour quelqu'un que la liste n'a pas. */
  key: string | null;
  id: string | null;
  surname: string;
  given: string;
  sex: string;
  /** L'âge écrit dans la liste, ou les années de l'arbre. */
  detail: string;
  state: BoxState;
  /** Le lien est dans l'arbre, et pas seulement dans la liste. */
  solid: boolean;
  /** Le lien écrit, pour ceux qui n'ont pas de place dans l'arbre. */
  relation: string;
}
export interface HouseholdTree {
  head: TreeBox;
  spouses: TreeBox[];
  headParents: TreeBox[];
  spouseParents: TreeBox[];
  children: TreeBox[];
  others: TreeBox[];
}

/** La fiche que chaque ligne désigne : celle choisie, sinon la plus probable. Une fiche ne sert qu'une fois. */
export function usedRecords(members: MemberForm[], suggestions: Record<string, Candidate[]>, dismissed: ReadonlySet<string>): Map<string, { id: string; chosen: boolean }> {
  const used = new Map<string, { id: string; chosen: boolean }>();
  const taken = new Set<string>();
  for (const m of members)
    if (m.personId) {
      used.set(m.key, { id: m.personId, chosen: true });
      taken.add(m.personId);
    }
  for (const m of members) {
    if (used.has(m.key) || !isNamed(m) || dismissed.has(m.key)) continue;
    const first = suggestions[m.key]?.find((c) => !taken.has(c.id));
    if (!first || first.score < LIKELY) continue;
    used.set(m.key, { id: first.id, chosen: false });
    taken.add(first.id);
  }
  return used;
}

export const lifeText = ({ birth, death }: { birth: number | null; death: number | null }): string => (birth === null && death === null ? "" : `${birth ?? "?"} – ${death ?? ""}`.trim());

/** Null tant que le chef n'est pas nommé, ou qu'il est seul et sans famille connue. */
export function householdTree(list: MemberForm[], used: Map<string, { id: string; chosen: boolean }>, kin: CloseKin, year: number | null): HouseholdTree | null {
  const members = filledMembers(list);
  const first = members[0];
  if (!first || !isNamed(first)) return null;
  const memberOf = new Map([...used].map(([key, u]) => [u.id, key]));
  const idOf = (m: MemberForm | undefined) => (m && used.get(m.key)?.id) ?? null;
  const placed = new Set<string>();
  const seen = new Set<string>();

  const line = (m: MemberForm, solid: boolean): TreeBox => {
    placed.add(m.key);
    const u = used.get(m.key);
    if (u) seen.add(u.id);
    const known = u && kin.people[u.id];
    const named = Boolean(m.given.trim() || m.surname.trim());
    return {
      key: m.key,
      id: u?.id ?? null,
      surname: named ? m.surname.trim() : (known?.surname ?? ""),
      given: named ? m.given.trim() : (known?.given ?? m.personName),
      sex: sexOfMember(m) !== "U" ? sexOfMember(m) : (known?.sex ?? "U"),
      detail: m.age.trim() || (known ? lifeText(known) : ""),
      state: u ? (u.chosen ? "found" : "confirm") : "new",
      solid,
      relation: m.relation.trim(),
    };
  };
  const absent = (id: string): TreeBox => {
    seen.add(id);
    const p = kin.people[id]!;
    return { key: null, id, surname: p.surname, given: p.given, sex: p.sex, detail: lifeText(p), state: "absent", solid: true, relation: "" };
  };
  /** Quelqu'un de l'arbre : sa ligne s'il est dans la liste, sinon lui-même. */
  const relative = (id: string): TreeBox | null => {
    if (seen.has(id) || !kin.people[id]) return null;
    const m = members.find((x) => x.key === memberOf.get(id));
    if (m) return placed.has(m.key) ? null : line(m, true);
    return absent(id);
  };
  const boxes = (ids: string[]) => [...new Set(ids)].map(relative).filter((b): b is TreeBox => b !== null);
  const unions = (id: string | null) => (id ? kin.families.filter((f) => f.partners.includes(id)) : []);
  const parentsOf = (id: string | null) => (id ? kin.families.filter((f) => f.children.includes(id)).flatMap((f) => f.partners) : []);
  /** Né, et pas encore mort au recensement ; sans date, on ne sait pas : montré. */
  const alive = (id: string) => {
    const p = kin.people[id];
    return Boolean(p) && (year === null || ((p!.birth === null || p!.birth <= year) && (p!.death === null || p!.death >= year)));
  };

  const headId = idOf(first);
  const head = line(first, true);
  const partners = unions(headId).flatMap((f) => f.partners).filter((id) => id !== headId);
  const spouseLine = members.find((m, i) => i > 0 && (kindIn(members, i) === "spouse" || partners.includes(idOf(m) ?? "")));
  const spouses = spouseLine ? [line(spouseLine, partners.includes(idOf(spouseLine) ?? ""))] : boxes(partners);
  const spouseId = idOf(spouseLine);

  const kids = [...unions(headId), ...unions(spouseId)].flatMap((f) => f.children);
  const children: TreeBox[] = [];
  // D'abord ceux de la liste, dans son ordre ; puis les enfants de l'arbre qui n'y sont pas.
  members.forEach((m, i) => {
    if (placed.has(m.key)) return;
    const known = kids.includes(idOf(m) ?? "");
    if (known || kindIn(members, i) === "child") children.push(line(m, known));
  });
  children.push(...boxes(kids.filter((id) => memberOf.has(id) || alive(id))));
  const headParents = boxes(parentsOf(headId));
  const spouseParents = boxes(parentsOf(spouseId));
  const others = members.filter((m) => !placed.has(m.key)).map((m) => line(m, false));
  if (spouses.length + children.length + headParents.length + spouseParents.length + others.length === 0) return null;
  return { head, spouses, headParents, spouseParents, children, others };
}

/** La famille proche d'une fiche proposée. */
export interface RecordKin {
  self: string;
  parents: { id: string; partners: string[]; children: string[] }[];
  unions: { id: string; partners: string[]; children: string[] }[];
  /** Proches que désigne une autre ligne du foyer. */
  listed: string[];
}
export function recordKin(id: string, kin: CloseKin, inList: ReadonlySet<string>): RecordKin | null {
  if (!kin.people[id]) return null;
  const parents = kin.families.filter((f) => f.children.includes(id));
  const unions = kin.families.filter((f) => f.partners.includes(id)).map((f) => ({ ...f, partners: f.partners.filter((p) => p !== id) })).filter((f) => f.partners.length + f.children.length > 0);
  if (parents.length + unions.length === 0) return null;
  const relatives = new Set([...parents, ...unions].flatMap((f) => [...f.partners, ...f.children]).filter((x) => x !== id));
  return { self: id, parents, unions, listed: [...relatives].filter((x) => inList.has(x)) };
}
