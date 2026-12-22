/**
 * Suppression qu'on peut annuler : l'élément disparaît tout de suite de la fiche,
 * un bandeau « … supprimé · Annuler » reste quelques secondes, puis la suppression
 * part au serveur. Elle part aussi aussitôt si une autre suppression commence,
 * si l'on change de fiche ou si l'on quitte la page.
 *
 * Remplace la fenêtre « Supprimer ? » pour les gestes rapides (glissement).
 */
import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

/** Temps laissé pour annuler (ms). */
const UNDO_DELAY = 6000;

export interface PendingDelete {
  /** Identifiant de l'élément masqué en attendant. */
  id: string;
  /** Adresse DELETE de l'API. */
  url: string;
  /** Texte du bandeau (« Note supprimée »…). */
  message: string;
}

export function useUndoDelete(onDone: () => void) {
  const [pending, setPending] = useState<PendingDelete | null>(null);
  const current = useRef<PendingDelete | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const done = useRef(onDone);
  done.current = onDone;

  /** Envoie la suppression en attente, s'il y en a une. */
  const commit = () => {
    const p = current.current;
    if (!p) return;
    current.current = null;
    clearTimeout(timer.current);
    setPending(null);
    api("DELETE", p.url).then(
      () => done.current(),
      (e) => {
        alert(errorText(e));
        done.current();
      },
    );
  };
  const remove = (p: PendingDelete) => {
    commit();
    current.current = p;
    setPending(p);
    timer.current = setTimeout(commit, UNDO_DELAY);
  };
  const undo = () => {
    clearTimeout(timer.current);
    current.current = null;
    setPending(null);
  };
  useEffect(() => {
    window.addEventListener("pagehide", commit);
    return () => {
      window.removeEventListener("pagehide", commit);
      commit();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const bar = pending && (
    <div className="undo-bar" role="status">
      <span>{pending.message}</span>
      <button type="button" className="link" onClick={undo}>
        {t("undo.cancel")}
      </button>
    </div>
  );
  return { hiddenId: pending?.id ?? null, remove, commit, bar };
}
