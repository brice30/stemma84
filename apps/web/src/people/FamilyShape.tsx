/**
 * La famille proche en un seul petit arbre, pour la fiche (FamilyMini) et pour les
 * fiches proposées d'un recensement (CandidateKin) : la personne n'y est écrite qu'une
 * fois, sous ses parents, à côté de ses frères et sœurs, avec son conjoint et leurs
 * enfants en dessous. Les cases sont fournies par l'appelant.
 */
import { IconInfinity } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { t } from "../i18n.ts";

/** Le signe d'une union, entre deux conjoints. Un simple décor : « × » passait pour un bouton Supprimer. */
export const UnionMark = () => (
  <span className="union-mark" aria-hidden="true">
    <IconInfinity size={18} />
  </span>
);

interface Union {
  id: string;
  partner: ReactNode;
  children: ReactNode[];
}

export function FamilyShape({ parents, self, siblings, unions }: { parents: { id: string; couple: ReactNode }[]; self: ReactNode; siblings: ReactNode[]; unions: Union[] }) {
  const [first, ...later] = unions;
  const partner = (u: Union) => (
    <span className="kin-partner">
      <UnionMark />
      {u.partner}
    </span>
  );
  const childrenOf = (u: Union) =>
    u.children.length > 0 && (
      <div className="mini-children" role="group" aria-label={t("record.children")}>
        {u.children}
      </div>
    );
  return (
    <div className="mini-tree">
      {parents.length > 0 && (
        <div className="mini-level">
          {parents.map((f) => (
            <div key={f.id} className="mini-couple" role="group" aria-label={t("record.parents")}>
              {f.couple}
            </div>
          ))}
        </div>
      )}
      <div className={`kin-row${parents.length > 0 ? " born" : ""}`}>
        <div className={`kin-self${siblings.length > 0 ? "" : " alone"}`}>
          <div className="kin-couple" role="group" aria-label={t("mini.union")}>
            <span className="kin-drop">{self}</span>
            {first && partner(first)}
          </div>
          {first && childrenOf(first)}
          {later.map((u) => (
            <div key={u.id} className="kin-later">
              <div className="kin-couple" role="group" aria-label={t("mini.otherUnion")}>
                <span className="hh-of">{t("mini.otherUnion")}</span>
                {partner(u)}
              </div>
              {childrenOf(u)}
            </div>
          ))}
        </div>
        {siblings.length > 0 && (
          <div className="kin-siblings" role="group" aria-label={t("record.siblings")}>
            <span className="hh-of">{t("record.siblings")}</span>
            {siblings}
          </div>
        )}
      </div>
    </div>
  );
}
