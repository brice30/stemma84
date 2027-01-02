/**
 * Sous les lignes d'un foyer lu par l'IA, quand toutes ont leur réponse : ce qui ne
 * colle pas avec l'arbre, les liens et naissances encore à confirmer, et, replié, tout
 * ce qui changera.
 */
import { IconAlertTriangle } from "@tabler/icons-react";
import { ageText, dateText, t, type TextKey } from "../i18n.ts";
import { ChangeList } from "../research/ChangeList.tsx";
import type { Preview } from "./CheckPage.tsx";
import { ComparisonView } from "./HouseholdView.tsx";
import type { MemberForm } from "./household.ts";
import { summarize } from "./summary.ts";

/** « L'arbre garde son adresse » : bon à savoir, sans qu'il y ait à répondre. */
const asks = (w: Preview["warnings"][number]) => w.code !== "census_kept" && w.code !== "kin_known";
/** Les avertissements à regarder avant d'enregistrer, en un texte ; vide s'il n'y en a pas. */
export const warningsToSee = (p: Preview): string => (p.warnings.some(asks) ? JSON.stringify(p.warnings.filter(asks)) : "");

const warningText = (w: Preview["warnings"][number]) => t(`actEntry.warning.${w.code}` as TextKey, { name: w.name, age: w.age ? ageText(w.age) : "", birth: w.birth ? (dateText(w.birth) ?? w.birth) : "", names: w.names?.join(", ") ?? "" });

export function HouseholdFacts({ preview, members, busy, seen, imageName, onSeen, onLink, onBirth }: { preview: Preview; members: MemberForm[]; busy: boolean; seen: boolean; imageName: string | null; onSeen: () => void; onLink: (id: string, accepted: boolean) => void; onBirth: (key: string, accepted: boolean) => void }) {
  // Une fiche à créer a déjà dit son lien et sa naissance dans sa réponse.
  const chosen = (key: string) => Boolean(members.find((m) => m.key === key)?.personId);
  const links = (preview.links ?? []).filter((l) => chosen(l.id.split(".")[0]!));
  const births = preview.births.filter((b) => chosen(b.key));
  const warnings = preview.warnings.filter(asks);
  const known = preview.warnings.filter((w) => !asks(w));
  const c = preview.comparison;
  return (
    <>
      {warnings.length > 0 && (
        <div className={seen ? "" : "check-question open"}>
          {warnings.map((w, i) => (
            <p key={i} className={seen ? "hint" : ""}>
              <IconAlertTriangle size={15} aria-hidden="true" /> {warningText(w)}
            </p>
          ))}
          {!seen && (
            <div className="check-answers">
              <button type="button" className="secondary" onClick={onSeen}>
                {t("census.check.looked")}
              </button>
            </div>
          )}
        </div>
      )}
      {links.length + births.length > 0 && (
        <section>
          <p className="check-count">{t("census.check.extras")}</p>
          {links.map((l) => (
            <label key={l.id} className="checkbox">
              <input type="checkbox" checked={l.accepted} disabled={busy} onChange={(e) => onLink(l.id, e.target.checked)} />
              <span>
                {t(`census.link.${l.kind}`, { name: l.name, of: l.of })}
                {l.weak && <span className="hint"> — {t("census.linkWeak")}</span>}
              </span>
            </label>
          ))}
          {births.map((b) => (
            <label key={b.key} className="checkbox">
              <input type="checkbox" checked={b.accepted} disabled={busy} onChange={(e) => onBirth(b.key, e.target.checked)} />
              {b.age ? t("actEntry.birth", { name: b.name, date: dateText(b.date) ?? b.date, age: ageText(b.age) }) : t("census.birthYear", { name: b.name, date: dateText(b.date) ?? b.date })}
            </label>
          ))}
        </section>
      )}
      <details className="check-more">
        <summary>
          {t("actEntry.list")}
          {c && c.arrivals.length + c.departures.length > 0 && <span className="hint"> · {t("census.check.moves", { arrivals: c.arrivals.length, departures: c.departures.length })}</span>}
        </summary>
        {c && <ComparisonView comparison={c} />}
        {known.map((w, i) => (
          <p key={i} className="hint">
            {warningText(w)}
          </p>
        ))}
        {summarize(preview.changes).map((g, i) => (
          <div key={i} className="act-summary">
            <h4>
              {g.title} {g.isNew && <span className="diff-kind create">{t("actEntry.group.new")}</span>}
            </h4>
            <ul>
              {g.lines.map((line, n) => (
                <li key={n}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
        {imageName && <p>{t("actEntry.line.image", { name: imageName })}</p>}
        <details className="act-details">
          <summary>{t("actEntry.details")}</summary>
          <ChangeList changes={preview.changes} />
        </details>
      </details>
    </>
  );
}
