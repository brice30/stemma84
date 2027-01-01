/**
 * Ce qu'un changement fait à l'arbre, fiche par fiche, champ par champ (avant /
 * après) : l'aperçu d'une proposition de l'IA (ProposalPreview) et une révision
 * de l'historique (HistoryScreen) l'affichent de la même façon. Le serveur
 * envoie les colonnes de la base ; elles reçoivent ici leur libellé.
 */
import { ageText, dateText, dayText, hasText, t, type TextKey } from "../i18n.ts";
import { eventName } from "../people/PersonRecord.tsx";

export interface Ref {
  name: string;
  eventType?: string;
  eventLabel?: string | null;
  /** La personne ou l'union à qui est un événement ou un nom. */
  ownerId?: string;
}
export interface FieldChange {
  column: string;
  before: unknown;
  after: unknown;
  beforeRef?: Ref | null;
  afterRef?: Ref | null;
}
export interface RowChange {
  table: string;
  id: string;
  kind: "create" | "update" | "delete" | "restore";
  subject: Ref;
  fields: FieldChange[];
}

/** Un texte s'il existe, sinon rien (clés construites d'après le nom des colonnes). */
const maybe = (key: string): string | null => (hasText(key) ? t(key) : null);

export const refText = (r: Ref | null | undefined): string => (!r ? "" : r.eventType ? `${eventName(r.eventType, r.eventLabel ?? null)} — ${r.name}` : r.name);

export const tableLabel = (table: string): string => maybe(`preview.table.${table}`) ?? table;
export function columnLabel(table: string, column: string): string {
  return maybe(`preview.col.${table}.${column}`) ?? maybe(`preview.col.${column}`) ?? column;
}

/** Colonnes dont la valeur est un code, et où trouver son libellé. */
const CODES: Record<string, (v: string) => string | null> = {
  "*.sex": (v) => maybe(`edit.sex.${v}`),
  "sources.kind": (v) => maybe(`source.kind.${v}`),
  "sources.nature": (v) => maybe(`source.nature.${v}`),
  "families.kind": (v) => maybe(`record.union.${v}`),
  "persons.signature": (v) => maybe(v === "unknown" ? "preview.unknown" : `preview.${v}`),
  "person_names.type": (v) => maybe(`preview.nameType.${v}`),
  "events.research_state": (v) => maybe(`edit.research.${v}`),
  "events.age": (v) => ageText(v),
  "census_lines.age": (v) => ageText(v),
  "deeds.deed_type": (v) => maybe(`deed.type.${v}`),
  "deed_people.deed_role": (v) => maybe(`deed.role.${v}`),
  "deed_assets.asset_kind": (v) => maybe(`deed.asset.${v}`),
  "events.husband_age": (v) => ageText(v),
  "events.wife_age": (v) => ageText(v),
  "event_participants.role": (v) => maybe(`participant.${v}`),
  "citations.quality": (v) => maybe(`quality.${v}`),
  "citations.evidence": (v) => maybe(`evidence.${v}`),
  "family_children.relation": (v) => maybe(`link.childRelation.${v}`),
  "events.type": (v) => eventName(v, null),
  "research_tasks.event_type": (v) => eventName(v, null),
  "search_log.acts": (v) => v.split(",").map((a) => maybe(`searchLog.act.${a}`) ?? a).join(", "),
  "search_log.result": (v) => maybe(`searchLog.result.${v}`),
  "research_tasks.status": (v) => maybe(`record.task.${v}`),
  "corrections.status": (v) => maybe(`corrections.status.${v}`),
  "corrections.checked_on": (v) => dayText(v),
  "conclusions.topic": (v) => maybe(`conclusion.topic.${v}`),
  "conclusions.certainty": (v) => maybe(`conclusion.certainty.${v}`),
  "conclusions.evidence": (v) => (JSON.parse(v) as { text: string }[]).map((e) => e.text).join(" ; "),
};
const DATES = new Set(["date_gedcom", "document_date_gedcom", "end_gedcom"]);
/** Colonnes oui / non (0 ou 1 dans la base). */
const FLAG = /^(is_|no_|keep_case$|title_auto$|died_for_france$|father_unfindable$|mother_unfindable$|signed$)/;

export function valueText(table: string, column: string, value: unknown, ref?: Ref | null): string {
  if (ref) return refText(ref);
  if (value === null || value === undefined || value === "") return "—";
  const v = String(value);
  if (FLAG.test(column) && (v === "0" || v === "1")) return t(v === "1" ? "preview.yes" : "preview.no");
  if (DATES.has(column)) return dateText(v) ?? v;
  const code = CODES[`${table}.${column}`] ?? CODES[`*.${column}`];
  return (code && code(v)) || v;
}


/** Les fiches touchées, chacune avec ses champs : avant / après pour une modification. */
export function ChangeList({ changes, onOpenPerson }: { changes: RowChange[]; onOpenPerson?: (id: string) => void }) {
  return (
    <div className="proposal-diff">
      {changes.map((c) => (
        <section key={`${c.table}/${c.id}`}>
          <h4>
            <span className={`diff-kind ${c.kind}`}>{t(`preview.${c.kind}` as TextKey)}</span> {tableLabel(c.table)} : {c.table === "persons" && onOpenPerson && c.kind !== "delete" ? (
              <button type="button" className="link" onClick={() => onOpenPerson(c.id)}>
                {refText(c.subject)}
              </button>
            ) : (
              refText(c.subject)
            )}
          </h4>
          {c.kind === "delete" || c.kind === "restore" ? (
            <p className="hint">{t(c.kind === "delete" ? "preview.deleted" : "preview.restored")}</p>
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
