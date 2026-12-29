/**
 * Accès limité à une branche de l'arbre (Réglages → Comptes et partage).
 *
 * Une branche part d'une personne et prend, selon le choix du propriétaire :
 *   - ancestors   : elle, tous ses ancêtres, et les frères et sœurs de chacun ;
 *   - descendants : elle, tous ses descendants, et leurs conjoints ;
 *   - family      : ses ancêtres et tous leurs descendants, avec les conjoints
 *                   (un « côté » complet de la famille).
 *
 * Elle est recalculée à chaque état de l'arbre : un enfant ajouté y entre tout
 * seul. Personne de départ supprimée : la branche est vide, et le compte ne voit
 * plus rien, plutôt que tout.
 *
 * Lecture : reader-view.ts retire de la copie tout ce qui n'est pas de la branche.
 * Écriture : branch-edit.ts.
 */
import type { DatabaseSync } from "node:sqlite";

export const BRANCH_KINDS = ["ancestors", "descendants", "family"] as const;
export type BranchKind = (typeof BRANCH_KINDS)[number];
export interface Branch {
  personId: string;
  kind: BranchKind;
}

/** Les personnes de la branche (vivantes ou non, privées ou non). */
export function branchMembers(db: DatabaseSync, branch: Branch): Set<string> {
  const alive = new Set((db.prepare("SELECT id FROM persons WHERE deleted_at IS NULL").all() as { id: string }[]).map((r) => r.id));
  if (!alive.has(branch.personId)) return new Set();

  const partners = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  /** Couples dont une personne est l'enfant, et couples qu'elle forme. */
  const childOf = new Map<string, string[]>();
  const partnerIn = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  for (const f of db.prepare("SELECT id, partner1_id AS a, partner2_id AS b FROM families WHERE deleted_at IS NULL").all() as { id: string; a: string | null; b: string | null }[]) {
    for (const p of [f.a, f.b]) {
      if (!p || !alive.has(p)) continue;
      add(partners, f.id, p);
      add(partnerIn, p, f.id);
    }
  }
  for (const c of db.prepare("SELECT family_id AS f, child_id AS c FROM family_children WHERE deleted_at IS NULL").all() as { f: string; c: string }[]) {
    if (!alive.has(c.c)) continue;
    add(children, c.f, c.c);
    add(childOf, c.c, c.f);
  }
  const reach = (start: Iterable<string>, next: (id: string) => string[]) => {
    const seen = new Set(start);
    const queue = [...seen];
    while (queue.length) {
      for (const n of next(queue.pop()!)) {
        if (seen.has(n)) continue;
        seen.add(n);
        queue.push(n);
      }
    }
    return seen;
  };
  const through = (person: string, families: Map<string, string[]>, people: Map<string, string[]>) => (families.get(person) ?? []).flatMap((f) => people.get(f) ?? []);

  let members = new Set([branch.personId]);
  if (branch.kind !== "descendants") members = reach(members, (p) => through(p, childOf, partners));
  if (branch.kind === "ancestors") {
    for (const p of [...members]) for (const sibling of through(p, childOf, children)) members.add(sibling);
    return members;
  }
  members = reach(members, (p) => through(p, partnerIn, children));
  for (const p of [...members]) for (const spouse of through(p, partnerIn, partners)) members.add(spouse);
  return members;
}
