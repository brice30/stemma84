/** Contenu du petit arbre de la fiche (FamilyMini.tsx) : qui va où, sans affichage. */
export interface MiniPerson {
  id: string;
  surname: string;
  given: string;
  sex: string;
  years: string;
}

/** Ce que le petit arbre lit dans la fiche. */
export interface MiniSource {
  id: string;
  sex: string;
  years: string;
  names: { given: string; surname: string }[];
  /** `rank` : place de la personne parmi les enfants du couple (0 pour l'aîné). */
  parents: { familyId: string; father: MiniPerson | null; mother: MiniPerson | null; siblings: MiniPerson[]; rank?: number }[];
  unions: { familyId: string; partner: MiniPerson | null; children: MiniPerson[] }[];
}

export interface MiniFamily {
  self: MiniPerson;
  /** Couples de parents (plusieurs en cas d'adoption) ; `children` : la fratrie, la personne à sa place. */
  parents: { familyId: string; father: MiniPerson | null; mother: MiniPerson | null; children: MiniPerson[] }[];
  unions: { familyId: string; partner: MiniPerson | null; children: MiniPerson[] }[];
}

/** Null quand la personne n'a aucun proche dans l'arbre : rien à montrer. */
export function miniFamily(record: MiniSource): MiniFamily | null {
  const parents = record.parents.filter((f) => f.father || f.mother || f.siblings.length > 0);
  const unions = record.unions.filter((u) => u.partner || u.children.length > 0);
  if (parents.length === 0 && unions.length === 0) return null;
  const name = record.names[0];
  const self: MiniPerson = { id: record.id, sex: record.sex, years: record.years, given: name?.given ?? "", surname: name?.surname ?? "" };
  return {
    self,
    parents: parents.map(({ familyId, father, mother, siblings, rank = 0 }) => ({
      familyId,
      father,
      mother,
      children: [...siblings.slice(0, rank), self, ...siblings.slice(rank)],
    })),
    unions: unions.map(({ familyId, partner, children }) => ({ familyId, partner, children })),
  };
}
