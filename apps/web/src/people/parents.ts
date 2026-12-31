/** Bloc « Parents » de la fiche : quels couples montrer, et ce que dit la confirmation avant d'en retirer quelqu'un. */
import { t } from "../i18n.ts";

interface Named {
  given: string;
  surname: string;
}
export interface ParentCouple {
  father: Named | null;
  mother: Named | null;
  siblings: Named[];
}

const nameOf = (p: Named) => `${p.given} ${p.surname}`.trim() || t("people.unknownName");
const isEmpty = (f: ParentCouple) => !f.father && !f.mother && f.siblings.length === 0;

/** Un couple sans père, ni mère, ni fratrie ne dit rien au lecteur ; en mode Modifier il reste, pour pouvoir s'en détacher. */
export const shownParents = <F extends ParentCouple>(parents: F[], changing: boolean): F[] => (changing ? parents : parents.filter((f) => !isEmpty(f)));

/** Retirer un parent le retire du couple : toute la fratrie le perd. */
export const parentWarning = (parent: Named, child: string, siblings: number): string =>
  t(siblings > 0 ? "link.confirmParentAll" : "link.confirmParent", { name: nameOf(parent), child, n: siblings + 1 });

/** Détacher l'enfant laisse le couple entier, sauf s'il n'y a plus personne d'autre. */
export function detachWarning(f: ParentCouple, child: string): string {
  if (isEmpty(f)) return t("link.confirmDetachEmpty", { child });
  const names = [f.father, f.mother].flatMap((p) => (p ? [nameOf(p)] : []));
  return names.length > 0 ? t("link.confirmDetach", { child, parents: names.join(t("link.and")) }) : t("link.confirmDetachSiblings", { child });
}
