/**
 * Suivi → Propositions de l'IA : les modifications proposées par un assistant
 * (serveur MCP), à accepter ou refuser une par une, ou plusieurs à la fois :
 * on coche des propositions (ou « Tout cocher ») puis « Accepter la sélection ».
 * Elles sont appliquées l'une après l'autre ; celles qui échouent passent
 * « à revoir » sans arrêter les autres.
 *
 * Une image du dossier d'import à rattacher (attach_media) peut être vue avant
 * d'accepter : l'aperçu n'est chargé qu'à la demande, pour ne pas lire des
 * centaines de fichiers d'un coup.
 *
 * Chaque proposition montre ce qu'elle fait (phrase de l'IA), pourquoi (l'acte
 * ou le raisonnement), qui l'a faite (nom du jeton) et le détail des champs.
 * Accepter l'applique par l'API avec votre compte, comme une saisie à la main :
 * si la saisie est refusée (date illisible…), la proposition passe « à revoir »
 * avec l'erreur, et peut être réessayée ou refusée.
 */
import { useCallback, useEffect, useState } from "react";
import { IconCheck, IconPhoto, IconRobot, IconUser, IconX } from "@tabler/icons-react";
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

/** Aperçu d'un fichier du dossier d'import, chargé quand on le demande. */
function ImportPreview({ file }: { file: string }) {
  const [shown, setShown] = useState(false);
  const url = `/api/media/import/file?path=${encodeURIComponent(file)}`;
  // TIFF : la plupart des navigateurs ne l'affichent pas, on l'ouvre comme un fichier.
  const tiff = /\.tiff?$/i.test(file);
  if (/\.pdf$/i.test(file) || tiff) {
    return (
      <p>
        <a href={url} target="_blank" rel="noreferrer">
          <IconPhoto size={16} /> {t("proposals.openFile")}
        </a>
        {tiff && <span className="hint"> {t("proposals.tiffHint")}</span>}
      </p>
    );
  }
  const bmp = /\.bmp$/i.test(file) && <p className="hint">{t("proposals.bmpHint")}</p>;
  return shown ? (
    <>
      <a href={url} target="_blank" rel="noreferrer" className="proposal-preview">
        <img src={url} alt={file} />
      </a>
      {bmp}
    </>
  ) : (
    <>
      <p>
        <button className="link" onClick={() => setShown(true)}>
          <IconPhoto size={16} /> {t("proposals.showImage")}
        </button>
      </p>
      {bmp}
    </>
  );
}

export function ProposalsScreen({ canEdit, onOpenPerson, onDecided }: { canEdit: boolean; onOpenPerson: (id: string) => void; onDecided?: () => void }) {
  const [list, setList] = useState<Proposal[] | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** Décision groupée en cours : combien sont faites sur combien. */
  const [progress, setProgress] = useState<{ done: number; total: number; failed: number } | null>(null);
  const [batchResult, setBatchResult] = useState<{ ok: number; failed: number; action: "accept" | "reject" } | null>(null);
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

  /** Accepte ou refuse les propositions cochées, l'une après l'autre. */
  const decideSelected = async (action: "accept" | "reject") => {
    const ids = (list ?? []).filter((p) => selected.has(p.id) && (p.status === "pending" || p.status === "failed")).map((p) => p.id);
    if (ids.length === 0) return;
    setBatchResult(null);
    let failed = 0;
    setProgress({ done: 0, total: ids.length, failed: 0 });
    for (const [i, id] of ids.entries()) {
      try {
        await api("POST", `/api/proposals/${id}/${action}`, {});
      } catch (e) {
        failed++;
        setErrors((all) => ({ ...all, [id]: errorText(e) }));
      }
      setProgress({ done: i + 1, total: ids.length, failed });
    }
    setProgress(null);
    setSelected(new Set());
    setBatchResult({ ok: ids.length - failed, failed, action });
    load();
    onDecided?.();
  };

  if (!list) return <p>{t("common.loading")}</p>;
  const open = list.filter((p) => p.status === "pending" || p.status === "failed");
  const working = busy !== null || progress !== null;
  const allChecked = open.length > 0 && open.every((p) => selected.has(p.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const count = open.filter((p) => selected.has(p.id)).length;
  const done = list.filter((p) => p.status === "accepted" || p.status === "rejected");

  const card = (p: Proposal) => {
    const person = personOf(p);
    const failed = p.status === "failed";
    const resultError = failed ? (p.result as { error?: string } | null)?.error : undefined;
    return (
      <li key={p.id} className={`card proposal proposal-${p.status}`}>
        <div className="proposal-head">
          {canEdit && (p.status === "pending" || failed) ? (
            <label className="proposal-pick">
              <input type="checkbox" checked={selected.has(p.id)} disabled={working} onChange={() => toggle(p.id)} />
              <strong>{p.summary}</strong>
            </label>
          ) : (
            <strong>{p.summary}</strong>
          )}
          <span className={`proposal-status status-${p.status}`}>{t(`proposals.status.${p.status}` as TextKey)}</span>
        </div>
        <p className="proposal-reason">{p.reason}</p>
        <p className="hint">
          <IconRobot size={14} /> {t("proposals.by", { name: p.tokenName ?? t("proposals.unknownToken"), date: formatDateTime(p.createdAt) })}
          {p.decidedAt && <> · {t("proposals.decided", { name: p.decidedBy ?? "", date: formatDateTime(p.decidedAt) })}</>}
        </p>
        {p.operation === "attach_media" && typeof p.body.file === "string" && (p.status === "pending" || failed) && <ImportPreview file={p.body.file} />}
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
            {t("proposals.failedBecause")} {errorText({ code: resultError ?? "unknown", details: {} })}
          </p>
        )}
        {/* Une proposition « à revoir » montre déjà l'erreur enregistrée : pas de doublon. */}
        {errors[p.id] && !failed && <p className="error">{errors[p.id]}</p>}
        <div className="form-buttons">
          {canEdit && (p.status === "pending" || failed) && (
            <>
              <button className="primary" disabled={working} onClick={() => void decide(p, "accept")}>
                <IconCheck size={16} /> {failed ? t("proposals.retry") : t("proposals.accept")}
              </button>
              <button className="secondary" disabled={working} onClick={() => void decide(p, "reject")}>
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
      {canEdit && open.length > 1 && (
        <div className="proposal-bar card">
          <label>
            <input
              type="checkbox"
              checked={allChecked}
              disabled={working}
              onChange={() => setSelected(allChecked ? new Set() : new Set(open.map((p) => p.id)))}
            />{" "}
            {t("proposals.checkAll", { count: open.length })}
          </label>
          <button className="primary" disabled={working || count === 0} onClick={() => void decideSelected("accept")}>
            <IconCheck size={16} /> {t("proposals.acceptSelected", { count })}
          </button>
          <button className="secondary" disabled={working || count === 0} onClick={() => void decideSelected("reject")}>
            <IconX size={16} /> {t("proposals.rejectSelected", { count })}
          </button>
          {progress && <span className="hint">{t("proposals.progress", { done: progress.done, total: progress.total })}</span>}
        </div>
      )}
      {batchResult && (
        <p className={batchResult.failed ? "error" : "hint"}>
          {t(batchResult.action === "accept" ? "proposals.batchAccepted" : "proposals.batchRejected", { count: batchResult.ok })}
          {batchResult.failed > 0 && <> {t("proposals.batchFailed", { count: batchResult.failed })}</>}
        </p>
      )}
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
