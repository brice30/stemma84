/**
 * Suivi → Propositions de l'IA : les modifications proposées par un assistant
 * (serveur MCP), à accepter ou refuser une par une.
 *
 * Chaque proposition montre ce qu'elle fait (phrase de l'IA), pourquoi (l'acte
 * ou le raisonnement), qui l'a faite (nom du jeton) et le détail des champs.
 * Accepter l'applique par l'API avec votre compte, comme une saisie à la main :
 * si la saisie est refusée (date illisible…), la proposition passe « à revoir »
 * avec l'erreur, et peut être réessayée ou refusée.
 */
import { useCallback, useEffect, useState } from "react";
import { IconCheck, IconRobot, IconUser, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";

interface Proposal {
  id: string;
  tokenName: string | null;
  operation: string;
  method: string;
  path: string;
  body: Record<string, unknown>;
  summary: string;
  reason: string;
  status: "pending" | "accepted" | "rejected" | "failed";
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  result: unknown;
}

/** La personne concernée, quand on peut la retrouver : cible de l'opération ou champ personId. */
function personOf(p: Proposal): string | null {
  const target = /^\/api\/persons\/([^/]+)/.exec(p.path)?.[1];
  if (target) return decodeURIComponent(target);
  return typeof p.body.personId === "string" ? p.body.personId : null;
}

/** Valeur d'un champ, lisible (objets imbriqués : « clé : valeur, … »). */
function show(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k} : ${show(v)}`)
      .join(", ");
  }
  return String(value);
}

export function ProposalsScreen({ canEdit, onOpenPerson, onDecided }: { canEdit: boolean; onOpenPerson: (id: string) => void; onDecided?: () => void }) {
  const [list, setList] = useState<Proposal[] | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const load = useCallback(() => {
    api<Proposal[]>("GET", "/api/proposals").then(setList, () => setList([]));
  }, []);
  useEffect(load, [load]);

  const decide = async (p: Proposal, action: "accept" | "reject") => {
    setBusy(p.id);
    setErrors((e) => ({ ...e, [p.id]: "" }));
    try {
      await api("POST", `/api/proposals/${p.id}/${action}`, {});
    } catch (e) {
      setErrors((all) => ({ ...all, [p.id]: errorText(e) }));
    } finally {
      setBusy(null);
      load();
      onDecided?.();
    }
  };

  if (!list) return <p>{t("common.loading")}</p>;
  const open = list.filter((p) => p.status === "pending" || p.status === "failed");
  const done = list.filter((p) => p.status === "accepted" || p.status === "rejected");

  const card = (p: Proposal) => {
    const person = personOf(p);
    const failed = p.status === "failed";
    const resultError = failed ? (p.result as { error?: string } | null)?.error : undefined;
    return (
      <li key={p.id} className={`card proposal proposal-${p.status}`}>
        <div className="proposal-head">
          <strong>{p.summary}</strong>
          <span className={`proposal-status status-${p.status}`}>{t(`proposals.status.${p.status}` as TextKey)}</span>
        </div>
        <p className="proposal-reason">{p.reason}</p>
        <p className="hint">
          <IconRobot size={14} /> {t("proposals.by", { name: p.tokenName ?? t("proposals.unknownToken"), date: formatDateTime(p.createdAt) })}
          {p.decidedAt && <> · {t("proposals.decided", { name: p.decidedBy ?? "", date: formatDateTime(p.decidedAt) })}</>}
        </p>
        <details>
          <summary>{t("proposals.details")}</summary>
          <table className="table proposal-fields">
            <tbody>
              <tr>
                <th>{t("proposals.operation")}</th>
                <td>{t(`proposals.op.${p.operation}` as TextKey)}</td>
              </tr>
              {Object.entries(p.body).map(([k, v]) => (
                <tr key={k}>
                  <th>{k}</th>
                  <td>{show(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        {failed && (
          <p className="error">
            {t("proposals.failedBecause")} {errorText({ code: resultError ?? "unknown" })}
          </p>
        )}
        {errors[p.id] && <p className="error">{errors[p.id]}</p>}
        <div className="form-buttons">
          {canEdit && (p.status === "pending" || failed) && (
            <>
              <button className="primary" disabled={busy !== null} onClick={() => void decide(p, "accept")}>
                <IconCheck size={16} /> {failed ? t("proposals.retry") : t("proposals.accept")}
              </button>
              <button className="secondary" disabled={busy !== null} onClick={() => void decide(p, "reject")}>
                <IconX size={16} /> {t("proposals.reject")}
              </button>
            </>
          )}
          {person && (
            <button className="secondary" onClick={() => onOpenPerson(person)}>
              <IconUser size={16} /> {t("proposals.openPerson")}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <>
      <h1>
        {t("nav.proposals")} <HelpButton topic="proposals" />
      </h1>
      <p className="hint">{t("proposals.intro")}</p>
      {open.length === 0 ? <p className="card empty">{t("proposals.none")}</p> : <ul className="proposal-list">{open.map(card)}</ul>}
      {done.length > 0 && (
        <>
          <button className="link" onClick={() => setShowDone((v) => !v)}>
            {showDone ? t("proposals.hideDone") : t("proposals.showDone", { count: done.length })}
          </button>
          {showDone && <ul className="proposal-list">{done.map(card)}</ul>}
        </>
      )}
    </>
  );
}
