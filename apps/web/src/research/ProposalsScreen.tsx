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
 * Supprimer un foyer recensé (delete_household) ouvre de même ce qui partirait, à confirmer.
 * Une conclusion (create_conclusion, update_conclusion) se lit en entier sur la carte
 * (ProposedConclusion) et s'accepte une par une : c'est un jugement à relire.
 * Un lot laisse ces cinq sortes de propositions de côté.
 *
 * Des pastilles filtrent par genre (recensements, images…, proposalKinds.ts) ; « Tout
 * cocher » ne prend que ce qui est affiché.
 *
 * La liste suit l'ordre où accepter (calculé par le serveur, proposal-order.ts). Une
 * proposition qui en attend une autre dit laquelle, et ne s'accepte pas avant.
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
import { IconCheck, IconClock, IconEye, IconEyeOff, IconListCheck, IconPhoto, IconRobot, IconTrash, IconUser, IconX } from "@tabler/icons-react";
import { ProposalPreview } from "./ProposalPreview.tsx";
import { ProposalAct, proposedLink, type ProposalActInfo } from "./ProposalAct.tsx";
import { ProposedConclusion, type ProposedConclusionInfo } from "./ProposedConclusion.tsx";
import { DuplicateCompare } from "./DuplicateCompare.tsx";
import { HouseholdRemoval } from "../acts/DeleteHousehold.tsx";
import { existingSourceText, type ExistingSource } from "../sources/existing.ts";
import { PurgeDone } from "./PurgeDone.tsx";
import { api } from "../api.ts";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { PROPOSAL_KINDS, proposalKind, readKind, saveKind, type ProposalKind } from "./proposalKinds.ts";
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
  /** La conclusion proposée, en entier, et celle qu'elle remplacerait ; null pour une autre opération. */
  conclusion: ProposedConclusionInfo | null;
  /** Sources qui sont peut-être déjà l'acte que la proposition créerait. */
  existing: ExistingSource[];
  /** Propositions à décider avant celle-ci ; « rejected » : refusée, ce qu'elle devait créer n'existera pas. */
  waitsFor: { id: string; summary: string; rejected: boolean }[];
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
  return typeof p.body.personId === "string" ? p.body.personId : (p.conclusion?.personId ?? null);
}

/** Suppressions qui se confirment à part, après avoir vu ce qui partirait. */
const CONFIRMED = ["delete_source", "delete_household"];
/** Jugements à relire un par un, jamais dans un lot. */
const CONCLUSIONS = ["create_conclusion", "update_conclusion"];
/** Le foyer visé par delete_household. */
const householdOf = (p: Proposal) => decodeURIComponent(/^\/api\/census\/([^/]+)/.exec(p.path)?.[1] ?? "");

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

export function ProposalsScreen({ canEdit, onOpenPerson, onOpenSource, onOpenCensus, onDecided }: { canEdit: boolean; onOpenSource: (id: string) => void; onOpenCensus: (proposalId: string, sourceId?: string, otherHousehold?: boolean) => void; onOpenPerson: (id: string) => void; onDecided?: () => void }) {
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
  const [kind, setKind] = useState<ProposalKind | null>(readKind);
  const changeKind = (next: ProposalKind | null) => {
    setKind(next);
    saveKind(next);
    // Rien ne reste coché hors de vue.
    setSelected(new Set());
    setLeftAside(0);
  };
  /** Suppression (acte en double, foyer) en attente de sa seconde confirmation. */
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
    if (action === "accept" && CONFIRMED.includes(p.operation) && !confirmed) {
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
    const aside = action === "accept" ? picked.filter((p) => CONFIRMED.includes(p.operation) || CONCLUSIONS.includes(p.operation) || p.operation === "enter_census" || p.existing.length > 0) : [];
    const ids = picked.filter((p) => !aside.includes(p)).map((p) => p.id);
    setLeftAside(aside.length);
    clearProposalBatch();
    if (ids.length === 0) return;
    setSelected(new Set(aside.map((p) => p.id)));
    await runProposalBatch(ids, action, onDecided);
  };

  if (!list) return <p>{t("common.loading")}</p>;
  const allOpen = list.filter((p) => p.status === "pending" || p.status === "failed");
  const matches = (p: Proposal) => kind === null || proposalKind(p) === kind;
  const open = allOpen.filter(matches);
  const counts = new Map<ProposalKind, number>();
  for (const p of allOpen) counts.set(proposalKind(p), (counts.get(proposalKind(p)) ?? 0) + 1);
  // Le genre choisi reste proposé quand il n'y en a plus, pour pouvoir en sortir.
  const kinds = PROPOSAL_KINDS.filter((k) => counts.has(k) || k === kind);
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
  const done = list.filter((p) => (p.status === "accepted" || p.status === "rejected") && matches(p));

  const card = (p: Proposal) => {
    const target = personOf(p);
    // La personne n'existe pas encore quand c'est une autre proposition qui la crée.
    const person = p.waitsFor.some((w) => w.id === target) ? null : target;
    const waiting = p.waitsFor.length > 0;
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
        {waiting && (
          <div className="proposal-waits">
            {p.waitsFor.map((w) => (
              <p key={w.id}>
                <IconClock size={16} aria-hidden="true" /> {t(w.rejected ? "proposals.waitsRejected" : "proposals.waitsFor", { summary: w.summary })}
              </p>
            ))}
          </div>
        )}
        {p.conclusion && <ProposedConclusion info={p.conclusion} onOpenSource={onOpenSource} />}
        <p className="proposal-reason">{p.reason}</p>
        <ProposalAct act={p.act} link={p.operation === "fetch_media" ? null : proposedLink(p.body)} doubt={p.doubt} open={p.status === "pending" || failed} />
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
        {previewing.has(p.id) && !waiting && (p.status === "pending" || failed) && <ProposalPreview id={p.id} />}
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
        {comparing === p.id && p.operation === "delete_household" && (
          <section className="duplicate-compare" aria-label={t("householdDelete.title")}>
            <h3>{t("householdDelete.title")}</h3>
            <HouseholdRemoval id={householdOf(p)} busy={working} onConfirm={() => void decide(p, "accept", true)} onCancel={() => setComparing(null)} />
          </section>
        )}
        {comparing === p.id && p.operation === "delete_source" && <DuplicateCompare id={p.id} busy={working} onConfirm={() => void decide(p, "accept", true)} onCancel={() => setComparing(null)} />}
        <div className="form-buttons">
          {canEdit && (p.status === "pending" || failed) && comparing !== p.id && (
            <>
              {p.operation === "enter_census" ? (
                <button className="primary" disabled={working || waiting} onClick={() => onOpenCensus(p.id, typeof p.body.sourceId === "string" ? p.body.sourceId : undefined, p.body.otherHousehold === true)}>
                  <IconListCheck size={16} /> {t("proposals.openCensus")}
                </button>
              ) : (
                <button className="primary" disabled={working || waiting || (p.existing.length > 0 && !chosen[p.id])} onClick={() => void decide(p, "accept")}>
                  <IconCheck size={16} /> {failed ? t("proposals.retry") : t("proposals.accept")}
                </button>
              )}
              <button className="secondary" disabled={working} onClick={() => void decide(p, "reject")}>
                <IconX size={16} /> {t("proposals.reject")}
              </button>
              {p.operation !== "enter_census" && !waiting && (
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
      {(kinds.length > 1 || kind !== null) && (
        <div className="proposal-kinds" role="group" aria-label={t("proposals.filter")}>
          {[null, ...kinds].map((k) => (
            <button key={k ?? "all"} type="button" className={`chip filter-chip${kind === k ? " on" : ""}`} aria-pressed={kind === k} disabled={working} onClick={() => changeKind(k)}>
              {t(`proposals.kind.${k ?? "all"}` as TextKey)} <span className="filter-count">{k ? (counts.get(k) ?? 0) : allOpen.length}</span>
            </button>
          ))}
        </div>
      )}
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
      {open.length === 0 ? <p className="card empty">{t(kind !== null && allOpen.length > 0 ? "proposals.noneOfKind" : "proposals.none")}</p> : <ul className="proposal-list">{open.map(card)}</ul>}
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
