/** Petits badges de texte : naissance multiple, conjoint apparenté, ancêtre présent plusieurs fois. */
import { t } from "../i18n.ts";
import { multipleBirthName } from "../tree/kinshipName.ts";
import type { Marks } from "./marks.ts";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Repères d'une personne, dans une liste ou sur une carte d'arbre. */
export function PersonMarks({ id, marks, times = 0, short }: { id: string; marks: Marks; times?: number; short?: boolean }) {
  const birth = marks.birthOf.get(id);
  const related = marks.relatedSpouses.has(id);
  if (!birth && !related && times < 2) return null;
  const name = birth ? capital(multipleBirthName(birth.sexes)) : "";
  return (
    <span className="kin-badges">
      {times > 1 && (
        <span className="kin-badge repeat" title={t("related.repeatHint", { n: times })}>
          ×{times}
        </span>
      )}
      {birth && (
        <span className="kin-badge birth" title={t(birth.status === "confirmed" ? "related.birthConfirmedHint" : "related.birthDetectedHint", { name })}>
          {name}
        </span>
      )}
      {related && (
        <span className="kin-badge related" title={t("related.spouseHint")}>
          {t(short ? "related.spouseShort" : "related.spouse")}
        </span>
      )}
    </span>
  );
}
