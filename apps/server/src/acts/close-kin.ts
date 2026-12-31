/**
 * La famille proche des fiches montrées pendant la saisie d'un recensement (choisies ou
 * proposées) : les couples dont elles sont l'un des parents ou l'un des enfants. L'écran
 * en tire l'arbre du foyer et le mini-arbre de chaque fiche. Rien n'est déduit ici : ce
 * sont les liens de l'arbre.
 */
import type { DatabaseSync } from "node:sqlite";
import { BIRTH, DEATH } from "../persons/record.ts";
import { yearOf } from "../persons/tree-figures.ts";

type Row = Record<string, unknown>;

export interface KinPerson {
  surname: string;
  given: string;
  sex: string;
  birth: number | null;
  death: number | null;
}
export interface CloseKin {
  people: Record<string, KinPerson>;
  /** `partners` : un ou deux ; `children` dans l'ordre de l'arbre. */
  families: { id: string; partners: string[]; children: string[] }[];
}

export function closeKin(db: DatabaseSync, ids: Iterable<string>): CloseKin {
  const asked = JSON.stringify([...new Set(ids)]);
  const families = (
    db
      .prepare(
        `SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL AND (
           partner1_id IN (SELECT value FROM json_each(?1)) OR partner2_id IN (SELECT value FROM json_each(?1))
           OR id IN (SELECT family_id FROM family_children WHERE deleted_at IS NULL AND child_id IN (SELECT value FROM json_each(?1))))`,
      )
      .all(asked) as Row[]
  ).map((f) => ({ id: String(f.id), partners: [f.partner1_id, f.partner2_id].filter(Boolean).map(String), children: [] as string[] }));
  const byId = new Map(families.map((f) => [f.id, f]));
  for (const c of db.prepare("SELECT family_id, child_id FROM family_children WHERE deleted_at IS NULL AND family_id IN (SELECT value FROM json_each(?)) ORDER BY position, created_at, rowid").all(JSON.stringify([...byId.keys()])) as Row[])
    byId.get(String(c.family_id))!.children.push(String(c.child_id));

  const people: Record<string, KinPerson> = {};
  const wanted = JSON.stringify([...new Set([...(JSON.parse(asked) as string[]), ...families.flatMap((f) => [...f.partners, ...f.children])])]);
  for (const p of db
    .prepare(
      `SELECT p.id, p.sex, n.surname, n.given FROM persons p LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
       WHERE p.deleted_at IS NULL AND p.id IN (SELECT value FROM json_each(?))`,
    )
    .all(wanted) as Row[])
    people[String(p.id)] = { surname: String(p.surname ?? ""), given: String(p.given ?? ""), sex: String(p.sex), birth: null, death: null };
  for (const e of db.prepare("SELECT person_id, type, date_sort FROM events WHERE deleted_at IS NULL AND date_sort IS NOT NULL AND person_id IN (SELECT value FROM json_each(?))").all(wanted) as Row[]) {
    const p = people[String(e.person_id)];
    if (!p) continue;
    const type = String(e.type);
    // La naissance ou le décès l'emportent sur le baptême ou l'inhumation.
    if (BIRTH.includes(type) && (p.birth === null || type === "BIRT")) p.birth = yearOf(e.date_sort);
    if (DEATH.includes(type) && (p.death === null || type === "DEAT")) p.death = yearOf(e.date_sort);
  }
  for (const f of families) {
    f.partners = f.partners.filter((id) => people[id]);
    f.children = f.children.filter((id) => people[id]);
  }
  return { people, families };
}
