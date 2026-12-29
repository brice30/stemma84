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
 * « Aperçu » montre, avant d'accepter, ce que la proposition changerait champ
 * par champ (avant / après), ou qu'elle échouerait : elle est jouée à blanc sur
 * une copie de l'arbre, rien n'est enregistré (ProposalPreview).
 *
 * Supprimer un acte en double (delete_source) demande deux confirmations :
 * « Accepter » ouvre la comparaison des deux actes (DuplicateCompare), où un
 * second bouton supprime. Quand une image créerait un acte peut-être déjà dans
 * l'arbre (existing), il faut dire sur la carte lequel prendre avant d'accepter.
 * Un foyer de recensement (enter_census) ne s'accepte pas ici : « Ouvrir et vérifier »
 * ouvre la page de saisie préremplie, et c'est son enregistrement qui l'accepte.
 * Un lot laisse ces trois sortes de propositions de côté.
 *
 * Chaque proposition montre ce qu'elle fait (phrase de l'IA), pourquoi (l'acte
 * ou le raisonnement), l'acte lui-même (vignette, lien, visionneuse avec la
 * transcription ; ProposalAct) et ce qui reste douteux dans la lecture, qui l'a faite (nom du jeton) et le détail des champs.
 * Accepter l'applique par l'API avec votre compte, comme une saisie à la main :
 * si la saisie est refusée (date illisible…), la proposition passe « à revoir »
 * avec l'erreur, et peut être réessayée ou refusée.
 */
import { apiUrl } from "../treeBase.ts";
import { useCallback, useEffect, useState } from "react";
import { IconCheck, IconEye, IconEyeOff, IconListCheck, IconPhoto, IconRobot, IconTrash, IconUser, IconX } from "@tabler/icons-react";
import { ProposalPreview } from "./ProposalPreview.tsx";
import { ProposalAct, type ProposalActInfo } from "./ProposalAct.tsx";
import { DuplicateCompare } from "./DuplicateCompare.tsx";
import { existingSourceText, type ExistingSource } from "../sources/existing.ts";
import { PurgeDone } from "./PurgeDone.tsx";
import { api } from "../api.ts";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { clearProposalBatch, runProposalBatch, useProposalBatch, decideProposal } from "./proposalBatch.ts";

/** Choix « créer un nouvel acte ». */
const NEW = "new";

interface Proposal {
  id: string;
  tokenName: string | null;
  /** La personne dont c'est l'IA, quand ce n'est pas la vôtre. */
  author?: string | null;
  operation: string;
  method: string;
  path: string;
  body: Record<string, unknown>;
  summary: string;
  reason: string;
  /** Ce que l'IA n'a pas pu lire avec certitude, ou null. */
  doubt: string | null;
  /** L'acte d'où vient la proposition, quand on le connaît. */
  act: ProposalActInfo | null;
  /** Sources qui sont peut-être déjà l'acte que la proposition créerait. */
  existing: ExistingSource[];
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
  if (Array.isArray(value)) return value.map(show).join(" ; ");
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
  const url = apiUrl(`/api/media/import/file?path=${encodeURIComponent(file)}`);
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

export function ProposalsScreen({ canEdit, onOpenPerson, onOpenCensus, onDecided }: { canEdit: boolean; onOpenCensus: (proposalId: string, sourceId?: string, otherHousehold?: boolean) => void; onOpenPerson: (id: string) => void; onDecided?: () => void }) {
  const [list, setList] = useState<Proposal[] | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [purging, setPurging] = useState(false);
  // Propositions dont l'aperçu est ouvert (chargé à l'ouverture).
  const [previewing, setPreviewing] = useState<Set<string>>(new Set());
  const togglePreview = (id: string) =>
    setPreviewing((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** Suppression d'un doublon en attente de sa seconde confirmation. */
  const [comparing, setComparing] = useState<string | null>(null);
  /** Acte choisi quand il existe peut-être déjà : sa source, ou NEW pour en créer une. */
  const [chosen, setChosen] = useState<Record<string, string>>({});
  /** Propositions à décider une par une, cochées mais laissées de côté par « Accepter la sélection ». */
  const [leftAside, setLeftAside] = useState(0);
  /** Décision groupée : menée en arrière-plan (proposalBatch.ts), elle continue si l'on change d'écran. */
  const batch = useProposalBatch();
  const progress = batch && !batch.finished ? batch : null;
  const batchResult = batch?.finished ? { ok: batch.done - batch.failed - batch.skipped, failed: batch.failed, skipped: batch.skipped, action: batch.action } : null;
  const batchErrors = batch?.errors ?? {};
  const load = useCallback(() => {
    api<Proposal[]>("GET", "/api/proposals").then(setList, () => setList([]));
  }, []);
  // La liste suit l'avancement du lot (en revenant sur l'écran aussi).
  useEffect(load, [load, batch?.done]);

  const decide = async (p: Proposal, action: "accept" | "reject", confirmed = false) => {
    if (action === "accept" && p.operation === "delete_source" && !confirmed) {
      setErrors((e) => ({ ...e, [p.id]: "" }));
      setComparing(p.id);
      return;
    }
    const choice = p.existing.length ? chosen[p.id] : undefined;
    setBusy(p.id);
    setErrors((e) => ({ ...e, [p.id]: "" }));
    try {
      // Réessaie seul après une coupure ; renvoyer une proposition déjà appliquée n'est pas une erreur.
      const result = await decideProposal(p.id, action, action === "reject" ? {} : confirmed ? { confirmed: true } : choice ? (choice === NEW ? { newSource: true } : { sourceId: choice }) : {});
      if (result.outcome === "error") setErrors((all) => ({ ...all, [p.id]: errorText(result.error) }));
    } finally {
      setComparing(null);
      setLeftAside(0);
      setBusy(null);
      load();
      onDecided?.();
    }
  };

  /** Retire de l'historique une proposition décidée (rien ne change dans l'arbre). */
  const remove = async (p: Proposal) => {
    if (!confirm(t("proposals.removeConfirm"))) return;
    try {
      await api("DELETE", `/api/proposals/${p.id}`, {});
    } catch (e) {
      setErrors((all) => ({ ...all, [p.id]: errorText(e) }));
    }
    load();
  };

  /** Accepte ou refuse les propositions cochées, l'une après l'autre. */
  const decideSelected = async (action: "accept" | "reject") => {
    const picked = (list ?? []).filter((p) => selected.has(p.id) && (p.status === "pending" || p.status === "failed"));
    // Supprimer un acte, ou en créer un qui existe peut-être déjà, se décide un par un : ces propositions restent cochées et en attente.
    const aside = action === "accept" ? picked.filter((p) => p.operation === "delete_source" || p.operation === "enter_census" || p.existing.length > 0) : [];
    const ids = picked.filter((p) => !aside.includes(p)).map((p) => p.id);
    setLeftAside(aside.length);
    clearProposalBatch();
    if (ids.length === 0) return;
    setSelected(new Set(aside.map((p) => p.id)));
    await runProposalBatch(ids, action, onDecided);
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
        <ProposalAct act={p.act} doubt={p.doubt} open={p.status === "pending" || failed} />
        <p className="hint">
          <IconRobot size={14} /> {t("proposals.by", { name: (p.tokenName ?? t("proposals.unknownToken")) + (p.author ? ` (${p.author})` : ""), date: formatDateTime(p.createdAt) })}
          {p.decidedAt && <> · {t("proposals.decided", { name: p.decidedBy ?? "", date: formatDateTime(p.decidedAt) })}</>}
        </p>
        {p.operation === "attach_media" &&
          (p.status === "pending" || failed) &&
          (Array.isArray(p.body.files) ? p.body.files : [p.body.file])
            .filter((f): f is string => typeof f === "string")
            .map((f) => <ImportPreview key={f} file={f} />)}
        {p.operation === "fetch_media" &&
          (p.status === "pending" || failed) &&
          (Array.isArray(p.body.urls) ? p.body.urls : [p.body.url])
            .filter((u): u is string => typeof u === "string" && /^https?:\/\//i.test(u))
            .map((u) => (
              <p key={u} className="proposal-remote">
                <a href={u} target="_blank" rel="noreferrer">
                  <IconPhoto size={16} /> {t("proposals.showOnline", { site: new URL(u).hostname })}
                </a>
              </p>
            ))}
        {p.operation === "reuse_image" && (p.status === "pending" || failed) && typeof p.body.mediaId === "string" && (
          <a href={apiUrl(`/api/media/${p.body.mediaId}/file`)} target="_blank" rel="noreferrer">
            <IconPhoto size={16} /> {t("proposals.showImage")}
          </a>
        )}
        {previewing.has(p.id) && (p.status === "pending" || failed) && <ProposalPreview id={p.id} />}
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
        {(errors[p.id] || batchErrors[p.id]) && !failed && <p className="error">{errors[p.id] || batchErrors[p.id]}</p>}
        {canEdit && p.existing.length > 0 && (
          <fieldset className="proposal-existing" disabled={working}>
            <legend>{t("existing.title")}</legend>
            <p className="hint">{t("existing.hint")}</p>
            {[...p.existing.map((s) => [s.sourceId, t("existing.use", { source: existingSourceText(s) })]), [NEW, t("existing.createNew")]].map(([value, label]) => (
              <label key={value}>
                <input type="radio" name={`existing-${p.id}`} checked={chosen[p.id] === value} onChange={() => setChosen((c) => ({ ...c, [p.id]: value! }))} />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        {comparing === p.id && <DuplicateCompare id={p.id} busy={working} onConfirm={() => void decide(p, "accept", true)} onCancel={() => setComparing(null)} />}
        <div className="form-buttons">
          {canEdit && (p.status === "pending" || failed) && comparing !== p.id && (
            <>
              {p.operation === "enter_census" ? (
                <button className="primary" disabled={working} onClick={() => onOpenCensus(p.id, typeof p.body.sourceId === "string" ? p.body.sourceId : undefined, p.body.otherHousehold === true)}>
                  <IconListCheck size={16} /> {t("proposals.openCensus")}
                </button>
              ) : (
                <button className="primary" disabled={working || (p.existing.length > 0 && !chosen[p.id])} onClick={() => void decide(p, "accept")}>
                  <IconCheck size={16} /> {failed ? t("proposals.retry") : t("proposals.accept")}
                </button>
              )}
              <button className="secondary" disabled={working} onClick={() => void decide(p, "reject")}>
                <IconX size={16} /> {t("proposals.reject")}
              </button>
              {p.operation !== "enter_census" && (
                <button className="secondary" onClick={() => togglePreview(p.id)} title={t("proposals.previewHint")}>
                  {previewing.has(p.id) ? <IconEyeOff size={16} /> : <IconEye size={16} />} {previewing.has(p.id) ? t("proposals.hidePreview") : t("proposals.preview")}
                </button>
              )}
            </>
          )}
          {person && (
            <button className="secondary" onClick={() => onOpenPerson(person)}>
              <IconUser size={16} /> {t("proposals.openPerson")}
            </button>
          )}
          {canEdit && (p.status === "accepted" || p.status === "rejected") && (
            <button className="danger" disabled={working} onClick={() => void remove(p)} title={t("proposals.removeHint")}>
              <IconTrash size={16} /> {t("proposals.remove")}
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
      {leftAside > 0 && <p className="notice">{t(leftAside === 1 ? "proposals.leftAsideOne" : "proposals.leftAside", { count: leftAside })}</p>}
      {batchResult && (
        <div className="batch-result">
          <p className="notice">
            {t(batchResult.action === "accept" ? "proposals.batchAccepted" : "proposals.batchRejected", { count: batchResult.ok })}
            {batchResult.skipped > 0 && <> {t("proposals.batchSkipped", { count: batchResult.skipped })}</>}
          </p>
          {batchResult.failed > 0 && <p className="error">{t(batchResult.failed === 1 ? "proposals.batchFailedOne" : "proposals.batchFailed", { count: batchResult.failed })}</p>}
          {/* Chaque échec avec sa raison, qu'il ait une carte « à revoir » ou non (refus avant application, réseau). */}
          {Object.entries(batchErrors).map(([id, message]) => (
              <p key={id} className="error">
                {list.find((p) => p.id === id)?.summary ?? t("proposals.batchUnknown")} — {message}
              </p>
            ))}
        </div>
      )}
      {open.length === 0 ? <p className="card empty">{t("proposals.none")}</p> : <ul className="proposal-list">{open.map(card)}</ul>}
      {done.length > 0 && (
        <>
          <p className="proposal-history">
            <button className="link" onClick={() => setShowDone((v) => !v)}>
              {showDone ? t("proposals.hideDone") : t("proposals.showDone", { count: done.length })}
            </button>
            {canEdit && !purging && (
              <button type="button" className="secondary small" onClick={() => setPurging(true)} title={t("purge.hintProposals")}>
                <IconTrash size={14} /> {t("purge.open")}
              </button>
            )}
          </p>
          {purging && (
            <PurgeDone
              endpoint="/api/proposals"
              labels="proposals"
              onClose={() => setPurging(false)}
              onDone={() => {
                setPurging(false);
                load();
              }}
            />
          )}
          {showDone && <ul className="proposal-list">{done.map(card)}</ul>}
        </>
      )}
    </>
  );
}
