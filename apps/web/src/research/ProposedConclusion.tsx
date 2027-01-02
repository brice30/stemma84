/**
 * Une conclusion proposée par l'IA (create_conclusion, update_conclusion), montrée en
 * entier sur la carte de la proposition : question, degré, preuves pour et contre avec
 * leurs actes, conclusion. Pour une modification, celle d'aujourd'hui est à côté.
 */
import { t } from "../i18n.ts";
import { ConclusionBody, type Conclusion } from "../people/Conclusions.tsx";

type Shown = Omit<Conclusion, "id" | "isPrivate">;
export interface ProposedConclusionInfo {
  personId: string;
  proposed: Shown;
  current: Conclusion | null;
}

function One({ c, label, onOpenSource }: { c: Shown; label?: string; onOpenSource: (id: string) => void }) {
  return (
    <article>
      {label && <h4>{label}</h4>}
      <p className="conclusion-head">
        <strong>{c.question}</strong> <span className={`chip certainty-${c.certainty}`}>{t(`conclusion.certainty.${c.certainty}` as "conclusion.certainty.open")}</span>
        <span className="hint">
          {t("conclusion.topic")} : {t(`conclusion.topic.${c.topic}` as "conclusion.topic.father")}
        </span>
      </p>
      <ConclusionBody c={c} onOpenSource={onOpenSource} />
    </article>
  );
}

export function ProposedConclusion({ info, onOpenSource }: { info: ProposedConclusionInfo; onOpenSource: (id: string) => void }) {
  return (
    <div className={`proposal-conclusion${info.current ? " compared" : ""}`}>
      {info.current && <One c={info.current} label={t("proposals.conclusionNow")} onOpenSource={onOpenSource} />}
      <One c={info.proposed} label={info.current ? t("proposals.conclusionProposed") : undefined} onOpenSource={onOpenSource} />
    </div>
  );
}
