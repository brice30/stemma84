/**
 * Rattrapage des recherches (écran Recherches → « Rattraper ») : les
 * recherches encore ouvertes dont l'acte a déjà une source citée, d'avant que
 * les recherches ne se ferment seules.
 *
 * D'abord la liste, sans rien changer : qui, quel acte, quelle source, et ce
 * qui la situe. Toutes sont cochées ; celles qu'on décoche restent ouvertes.
 * Puis, sur confirmation, une sauvegarde est faite et les recherches cochées passent « trouvées » (POST /api/research/reconcile). Les
 * recherches dont l'acte ne peut être désigné sans doute (deux mariages sans
 * date, une date qui contredit l'acte) sont comptées à part et laissées telles
 * quelles. Aucune recherche n'est supprimée.
 */
import { useEffect, useState } from "react";
import { IconCheck, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { eventLabel, People } from "./ResearchScreen.tsx";

interface Item {
  id: string;
  eventType: string;
  eventDateText: string | null;
  expectedDateText: string | null;
  people: { id: string; name: string }[];
  sourceTitle: string;
  reference: string | null;
}
interface Answer {
  items: Item[];
  doubtful: number;
  linked: number;
}

export function ResearchReconcile({ onClose, onDone, onOpenPerson }: { onClose: () => void; onDone: (count: number) => void; onOpenPerson: (id: string) => void }) {
  const [preview, setPreview] = useState<Answer | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  /** Recherches décochées : elles restent ouvertes. */
  const [kept, setKept] = useState<Set<string>>(new Set());
  const chosen = (preview?.items ?? []).filter((i) => !kept.has(i.id));
  const toggle = (id: string) =>
    setKept((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  useEffect(() => {
    api<Answer>("POST", "/api/research/reconcile", { dryRun: true }).then(setPreview, (e) => setError(errorText(e)));
  }, []);
  const apply = async () => {
    setBusy(true);
    setError("");
    try {
      const done = await api<Answer>("POST", "/api/research/reconcile", { dryRun: false, ids: chosen.map((i) => i.id) });
      onDone(done.items.length);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <section className="card reconcile">
      <h2>{t("research.reconcileTitle")}</h2>
      {error && <p className="error">{error}</p>}
      {!preview ? (
        !error && <p className="hint">{t("common.loading")}</p>
      ) : (
        <>
          <p>{preview.items.length === 0 ? t("research.reconcileNone") : t("research.reconcileIntro", { count: preview.items.length })}</p>
          {preview.doubtful > 0 && <p className="hint">{t("research.reconcileDoubtful", { count: preview.doubtful })}</p>}
          {preview.items.length > 0 && (
            <label className="reconcile-all">
              <input type="checkbox" checked={kept.size === 0} disabled={busy} onChange={() => setKept(kept.size === 0 ? new Set(preview.items.map((i) => i.id)) : new Set())} /> {t("research.reconcileAll")}
            </label>
          )}
          {preview.items.length > 0 && (
            <ul className="plain-list reconcile-list">
              {preview.items.map((i) => (
                <li key={i.id}>
                  <input type="checkbox" checked={!kept.has(i.id)} disabled={busy} onChange={() => toggle(i.id)} aria-label={t("research.reconcilePick", { name: [i.people.map((p) => p.name).join(" × "), eventLabel(i.eventType)].filter(Boolean).join(" · ") })} />
                  <div>
                    <People people={i.people} onOpenPerson={onOpenPerson} /> · <strong>{eventLabel(i.eventType)}</strong>
                    {(i.eventDateText ?? i.expectedDateText) && <span className="hint"> · {i.eventDateText ?? i.expectedDateText}</span>}
                    <div className="hint">
                      {i.sourceTitle}
                      {i.reference && ` (${i.reference})`}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="form-buttons">
            {preview.items.length > 0 && (
              <button type="button" className="primary" disabled={busy || chosen.length === 0} onClick={() => void apply()}>
                <IconCheck size={16} /> {busy ? t("research.reconcileRunning") : t(chosen.length === 1 ? "research.reconcileApplyOne" : "research.reconcileApply", { count: chosen.length })}
              </button>
            )}
            <button type="button" className="secondary" disabled={busy} onClick={onClose}>
              <IconX size={16} /> {t(preview.items.length > 0 ? "common.cancel" : "common.close")}
            </button>
          </div>
          {preview.items.length > 0 && <p className="hint">{t("research.reconcileBackup")}</p>}
        </>
      )}
    </section>
  );
}
