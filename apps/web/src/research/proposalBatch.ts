/**
 * Décision groupée sur les propositions de l'IA (tout accepter, tout refuser),
 * menée hors de l'écran Propositions : elle continue quand on change d'écran,
 * et l'on peut revenir voir où elle en est. Une seule à la fois.
 *
 * Tant qu'elle tourne :
 *   - le menu montre l'avancement (« 3 / 10 ») à côté de Propositions ;
 *   - fermer ou recharger l'onglet demande confirmation (beforeunload), car
 *     la suite ne serait pas envoyée ; ce qui est déjà accepté le reste.
 * Le serveur refuse d'appliquer deux fois la même proposition en même temps
 * (apps/server/src/routes/proposals.ts).
 */
import { useSyncExternalStore } from "react";
import { api } from "../api.ts";
import { errorText } from "../i18n.ts";

export interface BatchState {
  action: "accept" | "reject";
  total: number;
  done: number;
  failed: number;
  /** Erreur par proposition (identifiant → texte). */
  errors: Record<string, string>;
  /** Terminée : le résultat reste affiché jusqu'au prochain lot. */
  finished: boolean;
  /** Propositions encore à traiter. */
  remaining: string[];
}

let state: BatchState | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};
const set = (next: BatchState | null) => {
  state = next;
  emit();
};

/** Avertissement du navigateur à la fermeture de l'onglet, pendant un lot. */
const warn = (e: BeforeUnloadEvent) => {
  e.preventDefault();
  e.returnValue = "";
};

export const batchRunning = () => state !== null && !state.finished;

/**
 * Lance le lot : les propositions une par une, dans l'ordre. `onEach` est
 * appelé après chacune (pour rafraîchir les compteurs), où que l'on soit.
 */
export async function runProposalBatch(ids: string[], action: "accept" | "reject", onEach?: () => void): Promise<void> {
  if (batchRunning() || ids.length === 0) return;
  set({ action, total: ids.length, done: 0, failed: 0, errors: {}, finished: false, remaining: [...ids] });
  window.addEventListener("beforeunload", warn);
  try {
    for (const id of ids) {
      let error = "";
      try {
        await api("POST", `/api/proposals/${id}/${action}`, {});
      } catch (e) {
        error = errorText(e);
      }
      const s = state!;
      set({
        ...s,
        done: s.done + 1,
        failed: s.failed + (error ? 1 : 0),
        errors: error ? { ...s.errors, [id]: error } : s.errors,
        remaining: s.remaining.filter((r) => r !== id),
      });
      onEach?.();
    }
  } finally {
    window.removeEventListener("beforeunload", warn);
    set({ ...state!, finished: true, remaining: [] });
  }
}

/** Oublie le résultat du dernier lot (une fois lu). */
export const clearProposalBatch = () => {
  if (state?.finished) set(null);
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** L'état du lot en cours ou du dernier terminé, pour l'écran et le menu. */
export const useProposalBatch = () => useSyncExternalStore(subscribe, () => state);
