/** Contenu d'une vignette agrandie, commun à toutes les vues en cases (voir cardDetails.ts). */
import type { ReactNode } from "react";
import { t } from "../i18n.ts";
import { portraitUrl } from "../people/Portrait.tsx";
import { PersonMarks } from "../related/Badges.tsx";
import type { Marks } from "../related/marks.ts";
import { detailFactor, detailLines, LINE_H, PORTRAIT_W, type PersonDetails } from "./cardDetails.ts";
import type { TreeSymbols } from "./symbols.ts";

export function CardDetails({
  person,
  details,
  symbols,
  scale,
  w,
  h,
  marks,
  times,
  lead,
  extra,
}: {
  person: { id: string; surname: string; given: string };
  details: PersonDetails;
  symbols: TreeSymbols;
  scale: number;
  w: number;
  h: number;
  marks: Marks;
  times?: number;
  /** Devant le nom (étoile de la personne de référence). */
  lead?: ReactNode;
  /** Lien de parenté (arbre compact). */
  extra?: string;
}) {
  const factor = detailFactor(scale);
  const portrait = details.portraitId !== null && h / factor >= 5 * LINE_H;
  const marked = marks.birthOf.has(person.id) || marks.relatedSpouses.has(person.id) || (times ?? 0) > 1;
  const lines = detailLines(details, symbols, { w, h, factor, portrait, marks: marked, extra });
  return (
    <span className="card-details" style={{ width: `${100 / factor}%`, height: `${100 / factor}%`, transform: `scale(${factor})` }}>
      {portrait && <img src={portraitUrl(details.portraitId!)} alt="" width={PORTRAIT_W} height={PORTRAIT_W} />}
      <span className="card-lines">
        <span>
          {lead}
          <strong>{person.surname.toUpperCase() || t("people.unknownName")}</strong> {person.given}
        </span>
        {lines.map((l) => (
          <span key={l.key} className={`line-${l.key.replace(/-.*/, "")}`}>
            {l.text}
          </span>
        ))}
      </span>
      <PersonMarks id={person.id} marks={marks} times={times} short />
    </span>
  );
}
