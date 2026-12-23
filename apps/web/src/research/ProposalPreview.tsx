/**
 * Aperçu d'une proposition de l'IA : ce que l'accepter changerait, champ par
 * champ, avant / après. Le serveur joue la proposition à blanc sur une copie de
 * l'arbre (POST /api/proposals/:id/preview) : rien n'est enregistré, et une
 * proposition qui échouerait le dit d'avance.
 *
 * Chargé à la demande (bouton « Aperçu ») : chaque essai copie l'arbre en mémoire.
 */
import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { dateText, errorText, hasText, t, type TextKey } from "../i18n.ts";
import { eventName } from "../people/PersonRecord.tsx";

interface Ref {
  name: string;
  eventType?: string;
  eventLabel?: string | null;
}
interface FieldChange {
  column: string;
  before: unknown;
  after: unknown;
  beforeRef?: Ref | null;
  afterRef?: Ref | null;
}
interface RowChange {
  table: string;
  id: string;
  kind: "create" | "update" | "delete";
  subject: Ref;
  fields: FieldChange[];
}
interface Preview {
  simulated: boolean;
  ok?: boolean;
  error?: string;
  changes: RowChange[];
  source?: Ref | null;
  event?: Ref | null;
}

/** Un texte s'il existe, sinon rien (clés construites d'après le nom des colonnes). */
const maybe = (key: string): string | null => (hasText(key) ? t(key) : null);

const refText = (r: Ref | null | undefined): string => (!r ? "" : r.eventType ? `${eventName(r.eventType, r.eventLabel ?? null)} — ${r.name}` : r.name);

function columnLabel(table: string, column: string): string {
  return maybe(`preview.col.${table}.${column}`) ?? maybe(`preview.col.${column}`) ?? column;
}

/** Colonnes dont la valeur est un code, et où trouver son libellé. */
const CODES: Record<string, (v: string) => string | null> = {
  "*.sex": (v) => maybe(`edit.sex.${v}`),
  "sources.kind": (v) => maybe(`source.kind.${v}`),
  "sources.nature": (v) => maybe(`source.nature.${v}`),
  "citations.evidence": (v) => maybe(`evidence.${v}`),
  "family_children.relation": (v) => maybe(`link.childRelation.${v}`),
  "events.type": (v) => eventName(v, null),
  "research_tasks.event_type": (v) => eventName(v, null),
};
const DATES = new Set(["date_gedcom", "document_date_gedcom"]);
/** Colonnes oui / non (0 ou 1 dans la base). */
const FLAG = /^(is_|no_|keep_case$|title_auto$|died_for_france$|father_unfindable$|mother_unfindable$|signed$)/;

function valueText(table: string, column: string, value: unknown, ref?: Ref | null): string {
  if (ref) return refText(ref);
  if (value === null || value === undefined || value === "") return "—";
  const v = String(value);
  if (FLAG.test(column) && (v === "0" || v === "1")) return t(v === "1" ? "preview.yes" : "preview.no");
  if (DATES.has(column)) return dateText(v) ?? v;
  const code = CODES[`${table}.${column}`] ?? CODES[`*.${column}`];
  return (code && code(v)) || v;
}

export function ProposalPreview({ id }: { id: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Preview>("POST", `/api/proposals/${id}/preview`, {})
      .then(setPreview)
      .catch((e: unknown) => setError(errorText(e)));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!preview) return <p className="hint">{t("preview.loading")}</p>;
  if (!preview.simulated) {
    return (
      <div className="proposal-diff">
        <p>
          {preview.source
            ? t("preview.imageInSource", { source: preview.source.name })
            : preview.event
              ? t("preview.imageForEvent", { event: refText(preview.event) })
              : t("preview.imageNoTarget")}
        </p>
      </div>
    );
  }
  if (!preview.ok) {
    return (
      <div className="proposal-diff">
        <p className="error">
          {t("preview.wouldFail")} {errorText({ code: preview.error ?? "unknown", details: {} })}
        </p>
        <p className="hint">{t("preview.wouldFailHint")}</p>
      </div>
    );
  }
  if (preview.changes.length === 0) return <p className="hint proposal-diff">{t("preview.nothing")}</p>;
  return (
    <div className="proposal-diff">
      {preview.changes.map((c) => (
        <section key={`${c.table}/${c.id}`}>
          <h4>
            <span className={`diff-kind ${c.kind}`}>{t(`preview.${c.kind}` as TextKey)}</span> {maybe(`preview.table.${c.table}`) ?? c.table} : {refText(c.subject)}
          </h4>
          {c.kind === "delete" ? (
            <p className="hint">{t("preview.deleted")}</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>{t("preview.field")}</th>
                  {c.kind === "update" && <th>{t("preview.before")}</th>}
                  <th>{c.kind === "update" ? t("preview.after") : t("preview.value")}</th>
                </tr>
              </thead>
              <tbody>
                {c.fields.map((f) => (
                  <tr key={f.column}>
                    <th>{columnLabel(c.table, f.column)}</th>
                    {c.kind === "update" && <td className="diff-before">{valueText(c.table, f.column, f.before, f.beforeRef)}</td>}
                    <td className="diff-after">{valueText(c.table, f.column, f.after, f.afterRef)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </div>
  );
}
