/**
 * Supprimer un acte en double proposé par l'IA (delete_source) : la première
 * confirmation, « Accepter », n'ouvre que cette comparaison ; la seconde, le
 * bouton rouge, supprime. Les différences entre les deux actes ressortent.
 *
 * Le serveur refuse de supprimer un acte qui contient encore quelque chose, et
 * le vérifie de nouveau à la seconde confirmation.
 */
import { useEffect, useRef, useState } from "react";
import { IconTrash, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { apiUrl } from "../treeBase.ts";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { eventLabel } from "./ResearchScreen.tsx";

interface Summary {
  id: string;
  title: string;
  kind: string;
  actType: string | null;
  documentDate: string | null;
  repository: string | null;
  callNumber: string | null;
  view: string | null;
  recordNumber: string | null;
  url: string | null;
  images: number;
  firstImageId: string | null;
  citations: { eventType: string | null; people: string[] }[];
  mentions: string[];
  hasTranscription: boolean;
  hasNotes: boolean;
  createdAt: string;
  origin: "app" | "proposal" | "sync" | null;
}
interface Remaining {
  images: number;
  citations: number;
  transcription: boolean;
  notes: boolean;
  research: number;
  conclusions: number;
  households: number;
  deeds: number;
}
interface Comparison {
  remove: Summary | null;
  keep: Summary | null;
  refusal: { error: string; remaining?: Remaining } | null;
}

const yesNo = (value: boolean) => t(value ? "duplicate.yes" : "duplicate.no");
const citationText = (c: Summary["citations"][number]) =>
  [c.eventType ? eventLabel(c.eventType) : null, c.people.join(" × ")].filter(Boolean).join(" : ");

/** Une ligne par renseignement : ce qu'elle dit de chaque acte. */
const ROWS: [TextKey, (s: Summary) => string][] = [
  ["duplicate.title", (s) => s.title],
  ["duplicate.type", (s) => (s.actType && s.actType !== "PRESS" ? eventLabel(s.actType) : t(`source.kind.${s.kind}` as TextKey))],
  ["duplicate.date", (s) => s.documentDate ?? ""],
  ["duplicate.repository", (s) => s.repository ?? ""],
  ["duplicate.callNumber", (s) => s.callNumber ?? ""],
  ["duplicate.view", (s) => s.view ?? ""],
  ["duplicate.recordNumber", (s) => s.recordNumber ?? ""],
  ["duplicate.link", (s) => s.url ?? ""],
  ["duplicate.images", (s) => String(s.images)],
  ["duplicate.citations", (s) => [String(s.citations.length), ...s.citations.map(citationText)].join("\n")],
  ["duplicate.mentions", (s) => s.mentions.join(", ")],
  ["duplicate.transcription", (s) => yesNo(s.hasTranscription)],
  ["duplicate.notes", (s) => yesNo(s.hasNotes)],
  ["duplicate.created", (s) => formatDateTime(s.createdAt)],
  ["duplicate.origin", (s) => t(`duplicate.origin.${s.origin ?? "unknown"}` as TextKey)],
];

/** Ce qui reste dans l'acte à supprimer, en clair. */
const remainingText = (r: Remaining) =>
  [
    r.images && t("duplicate.left.images", { count: r.images }),
    r.citations && t("duplicate.left.citations", { count: r.citations }),
    r.transcription && t("duplicate.left.transcription"),
    r.notes && t("duplicate.left.notes"),
    r.research && t("duplicate.left.research", { count: r.research }),
    r.conclusions && t("duplicate.left.conclusions", { count: r.conclusions }),
    r.households && t("duplicate.left.households", { count: r.households }),
    r.deeds && t("duplicate.left.deeds"),
  ]
    .filter(Boolean)
    .join(", ");

export function DuplicateCompare({ id, busy, onConfirm, onCancel }: { id: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const [data, setData] = useState<Comparison | null>(null);
  const [error, setError] = useState("");
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    api<Comparison>("GET", `/api/proposals/${id}/duplicate`).then(setData, (e: unknown) => setError(errorText(e)));
  }, [id]);
  // Accolades nécessaires : scrollIntoView renvoie une promesse dans les navigateurs récents, que React prendrait pour un nettoyage.
  useEffect(() => {
    box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [data]);

  const cell = (s: Summary | null, text: (s: Summary) => string) => (s ? text(s) || "—" : "—");
  return (
    <section className="duplicate-compare" ref={box} aria-label={t("duplicate.heading")}>
      <h3>{t("duplicate.heading")}</h3>
      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="hint">{t("common.loading")}</p>}
      {data && (
        <>
          <table className="table">
            <thead>
              <tr>
                <td />
                <th className="removed">{t("duplicate.remove")}</th>
                <th className="kept">{t("duplicate.keep")}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td />
                {[data.remove, data.keep].map((s, i) => (
                  <td key={i}>
                    {s?.firstImageId ? <img src={apiUrl(`/api/media/${s.firstImageId}/thumb`)} alt={t("proposals.actAlt", { title: s.title })} /> : <span className="hint">{t("duplicate.noImage")}</span>}
                  </td>
                ))}
              </tr>
              {ROWS.map(([label, text]) => {
                const [a, b] = [cell(data.remove, text), cell(data.keep, text)];
                return (
                  <tr key={label} className={a === b ? "" : "differs"}>
                    <th>{t(label)}</th>
                    <td>{a}</td>
                    <td>{b}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.refusal ? (
            <p className="error">
              {data.refusal.remaining ? t("duplicate.notEmpty", { left: remainingText(data.refusal.remaining) }) : errorText({ code: data.refusal.error, details: {} })}
              {data.refusal.remaining && data.refusal.remaining.households > 0 && ` ${t("duplicate.householdFirst")}`}
            </p>
          ) : (
            <p>{t("duplicate.warning")}</p>
          )}
        </>
      )}
      <div className="form-buttons">
        {data && !data.refusal && (
          <button className="danger" disabled={busy} onClick={onConfirm}>
            <IconTrash size={16} /> {t("duplicate.confirm")}
          </button>
        )}
        <button className="secondary" disabled={busy} onClick={onCancel}>
          <IconX size={16} /> {t("duplicate.cancel")}
        </button>
      </div>
    </section>
  );
}
