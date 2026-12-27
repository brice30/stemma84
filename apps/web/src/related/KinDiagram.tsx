/** Schéma d'un lien de sang : les ancêtres communs en haut, une lignée de chaque côté. */
import { IconArrowDown } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import type { Brief } from "./UnionKinship.tsx";

function Card({ person, highlight, onOpen }: { person: Brief | undefined; highlight: boolean; onOpen: (id: string) => void }) {
  if (!person) return null;
  return (
    <button type="button" className={`kin-card sex-${person.sex}${highlight ? " highlight" : ""}`} onClick={() => onOpen(person.id)} title={t("tree.kinOpen")}>
      <strong>{[person.surname.toUpperCase(), person.given].filter(Boolean).join(" ") || t("people.unknownName")}</strong>
      {person.years && <span className="hint">{person.years}</span>}
    </button>
  );
}

export function KinDiagram({ ancestors, paths, people, ends, onOpen }: { ancestors: string[]; paths: string[][]; people: Record<string, Brief>; ends: string[]; onOpen: (id: string) => void }) {
  return (
    <div className="kinship-diagram small">
      <div className="kin-top">
        {ancestors.map((id) => (
          <Card key={id} person={people[id]} highlight={ends.includes(id)} onOpen={onOpen} />
        ))}
        <span className="hint kin-caption">{ancestors.length > 1 ? t("related.commonAncestors").toLowerCase() : t("tree.kinCommon")}</span>
      </div>
      <div className="kin-columns">
        {paths.map((path, side) =>
          path.length === 0 ? null : (
            <div key={side} className="kin-column">
              {path.map((id) => (
                <div key={id} className="kin-step">
                  <IconArrowDown size={16} className="kin-arrow" aria-hidden="true" />
                  <Card person={people[id]} highlight={ends.includes(id)} onOpen={onOpen} />
                </div>
              ))}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
