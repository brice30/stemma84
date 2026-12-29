/**
 * « Vérifier avant d'enregistrer » : la liste exacte de ce qui sera créé ou
 * modifié, calculée par le serveur sur une copie de l'arbre. Les désaccords entre
 * l'acte et l'arbre attendent une décision ; rien n'est écrit avant « Enregistrer ».
 */
import { IconAlertTriangle, IconArrowLeft, IconCheck } from "@tabler/icons-react";
import { ageText, dateText, t, type TextKey } from "../i18n.ts";
import { ChangeList, type RowChange } from "../research/ChangeList.tsx";
import { summarize } from "./summary.ts";
import { ComparisonView, type Comparison } from "./HouseholdView.tsx";
import { CandidateLine, type Candidate } from "./PersonCard.tsx";

/** Lien de parenté suggéré par un recensement ; décoché tant que l'utilisateur ne l'a pas confirmé. */
interface KinLink {
  id: string;
  kind: "spouse" | "child";
  weak: boolean;
  name: string;
  of: string;
  accepted: boolean;
}
export interface Preview {
  changes: RowChange[];
  choices: {
    id: string;
    topic: string;
    person: { key: string; name: string } | null;
    format: "text" | "date" | "age" | "sex" | "kind";
    tree: string;
    act: string;
    options: string[];
    suggested: string | null;
    chosen: string | null;
  }[];
  births: { key: string; name: string; age: string | null; date: string; accepted: boolean }[];
  warnings: { code: string; name: string; age?: string; birth?: string; names?: string[] }[];
  lookalikes: { key: string; name: string; candidates: Candidate[] }[];
  undecided: number;
  /** Pour un recensement : liens à cocher, et comparaison avec le foyer précédent choisi. */
  links?: KinLink[];
  comparison?: Comparison | null;
  fingerprint: string;
}

const valueText = (format: Preview["choices"][number]["format"], value: string): string =>
  (format === "date" ? dateText(value) : format === "age" ? ageText(value) : format === "sex" ? t(`edit.sex.${value}` as TextKey) : format === "kind" ? t(`record.union.${value}` as TextKey) : value) || value;

export function CheckPage({
  preview,
  busy,
  error,
  changed,
  imageName,
  census,
  onChoose,
  onBirth,
  onLink,
  onPick,
  onBack,
  onSave,
}: {
  preview: Preview;
  busy: boolean;
  error: string;
  /** L'arbre a changé pendant la saisie : la liste vient d'être refaite. */
  changed: boolean;
  /** Image qui sera rangée avec la nouvelle source. */
  imageName: string | null;
  census: boolean;
  onLink: (id: string, accepted: boolean) => void;
  onChoose: (id: string, value: string) => void;
  onBirth: (key: string, accepted: boolean) => void;
  onPick: (key: string, candidate: Candidate) => void;
  onBack: () => void;
  onSave: () => void;
}) {
  const created = preview.changes.filter((c) => c.kind === "create").length;
  const people = preview.changes.filter((c) => c.kind === "create" && c.table === "persons").length;
  const others = preview.changes.length - created;
  const groups = summarize(preview.changes);
  return (
    <div className="act-check">
      <h2 tabIndex={-1} id="act-check-title">
        {t("actEntry.checkTitle")}
      </h2>
      <p className="hint">{t("actEntry.checkIntro")}</p>
      {changed && <p className="notice warn">{t("error.act_changed")}</p>}

      {preview.choices.length > 0 && (
        <section>
          <h3>{t("actEntry.choices")}</h3>
          {preview.choices.map((c) => (
            <fieldset key={c.id} className={`act-choice${c.chosen === null ? " undecided" : ""}`}>
              <legend>
                {t(`actEntry.topic.${c.topic}` as TextKey)}
                {c.person && ` — ${c.person.name}`}
              </legend>
              {c.options.map((option) => (
                <label key={option} className="act-option">
                  <input type="radio" name={c.id} checked={c.chosen === option} disabled={busy} onChange={() => onChoose(c.id, option)} />
                  <span>
                    {t((c.topic === "same_person" ? `actEntry.same.${option}` : `actEntry.option.${option}`) as TextKey)}
                    {option !== "separate" && (
                      <>
                        {" "}
                        <strong>{valueText(c.format, option === "tree" ? c.tree : c.act)}</strong>
                      </>
                    )}
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
        </section>
      )}

      {preview.lookalikes.length > 0 && (
        <section>
          <h3>{t("actEntry.duplicates")}</h3>
          {preview.lookalikes.map((l) => (
            <div key={l.key} className="notice warn">
              <p>
                <IconAlertTriangle size={16} aria-hidden="true" /> {t("actEntry.duplicate", { name: l.name })}
              </p>
              <ul className="plain-list act-candidates">
                {l.candidates.map((c) => (
                  <CandidateLine key={c.id} candidate={c} onPick={() => onPick(l.key, c)} />
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {preview.warnings.length > 0 && (
        <section>
          <h3>{t("actEntry.warnings")}</h3>
          <ul className="act-warnings">
            {preview.warnings.map((w, i) => (
              <li key={i}>
                {t(`actEntry.warning.${w.code}` as TextKey, { name: w.name, age: w.age ? ageText(w.age) : "", birth: w.birth ? (dateText(w.birth) ?? w.birth) : "", names: w.names?.join(", ") ?? "" })}
              </li>
            ))}
          </ul>
        </section>
      )}

      {preview.comparison && (
        <section>
          <h3>{t("census.comparison")}</h3>
          <ComparisonView comparison={preview.comparison} />
        </section>
      )}

      {preview.links && preview.links.length > 0 && (
        <section>
          <h3>{t("census.links")}</h3>
          <p className="hint">{t("census.linksHint")}</p>
          {preview.links.map((l) => (
            <label key={l.id} className="checkbox">
              <input type="checkbox" checked={l.accepted} disabled={busy} onChange={(e) => onLink(l.id, e.target.checked)} />
              <span>
                {t(`census.link.${l.kind}`, { name: l.name, of: l.of })}
                {l.weak && <span className="hint"> — {t("census.linkWeak")}</span>}
              </span>
            </label>
          ))}
        </section>
      )}

      {preview.births.length > 0 && (
        <section>
          <h3>{t(census ? "census.births" : "actEntry.births")}</h3>
          <p className="hint">{t("actEntry.birthsHint")}</p>
          {preview.births.map((b) => (
            <label key={b.key} className="checkbox">
              <input type="checkbox" checked={b.accepted} disabled={busy} onChange={(e) => onBirth(b.key, e.target.checked)} />
              {b.age ? t("actEntry.birth", { name: b.name, date: dateText(b.date) ?? b.date, age: ageText(b.age) }) : t("census.birthYear", { name: b.name, date: dateText(b.date) ?? b.date })}
            </label>
          ))}
        </section>
      )}

      <section>
        <h3>{t("actEntry.list")}</h3>
        <p>{preview.changes.length === 0 ? t("actEntry.nothing") : t("actEntry.summary", { created, people, updated: others })}</p>
        {groups.map((g, i) => (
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
        {imageName && preview.changes.length > 0 && <p>{t("actEntry.line.image", { name: imageName })}</p>}
        {preview.changes.length > 0 && (
          <details className="act-details">
            <summary>{t("actEntry.details")}</summary>
            <ChangeList changes={preview.changes} />
          </details>
        )}
      </section>

      <div className="act-actions">
        <button type="button" className="secondary" onClick={onBack} disabled={busy}>
          <IconArrowLeft size={16} /> {t("actEntry.back")}
        </button>
        <button type="button" className="primary" onClick={onSave} disabled={busy || preview.undecided > 0 || preview.changes.length === 0}>
          <IconCheck size={16} /> {busy ? t("edit.saving") : t(census ? "census.save" : "actEntry.save")}
        </button>
        {preview.undecided > 0 && <span className="hint">{t("actEntry.undecided", { count: preview.undecided })}</span>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
