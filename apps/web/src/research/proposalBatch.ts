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
 *
 * Une proposition décidée entre-temps ailleurs (autre onglet, autre appareil,
 * ou réponse perdue d'un envoi qui a pourtant abouti) n'est pas un échec :
 * elle est comptée à part (« skipped »). Les autres échecs gardent leur texte,
 * que l'écran montre même quand la proposition n'a pas de carte « à revoir ».
 */
import { useSyncExternalStore } from "react";
import { api, ApiError } from "../api.ts";
import { errorText } from "../i18n.ts";

/** Attentes avant chaque nouvel essai, après une coupure (téléphone en 4G/5G, Wi-Fi qui décroche). */
const RETRY_DELAYS = [2000, 5000, 10000];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Accepte ou refuse une proposition, en réessayant seul après une coupure.
 *   - « ok » : appliquée ; y compris quand un essai précédent, dont la réponse
 *     s'est perdue, l'avait déjà appliquée (le serveur répond alors « déjà décidée ») ;
 *   - « skipped » : déjà décidée ailleurs avant le premier envoi ;
 *   - sinon l'erreur, à montrer.
 * « already_deciding » (le serveur applique encore l'envoi perdu) : on attend et on redemande.
 */
export async function decideProposal(id: string, action: "accept" | "reject", body: Record<string, unknown> = {}): Promise<{ outcome: "ok" | "skipped" } | { outcome: "error"; error: unknown }> {
  let resent = false;
  for (let attempt = 0; ; attempt++) {
    try {
      await api("POST", `/api/proposals/${id}/${action}`, body);
      return { outcome: "ok" };
    } catch (e) {
      const code = e instanceof ApiError ? e.code : null;
      if (code === "already_decided") return { outcome: resent ? "ok" : "skipped" };
      // Pas de réponse (fetch échoue), passerelle du NAS qui ne joint pas le serveur (502, 503, 504),
      // ou envoi perdu que le serveur applique encore.
      const transient =
        code === null ? e instanceof TypeError : code === "already_deciding" || ["http_502", "http_503", "http_504"].includes(code);
      if (!transient || attempt >= RETRY_DELAYS.length) return { outcome: "error", error: e };
      resent = true;
      await wait(RETRY_DELAYS[attempt]!);
    }
  }
}

export interface BatchState {
  action: "accept" | "reject";
  total: number;
  done: number;
  failed: number;
  /** Déjà décidées ailleurs pendant le lot : ni réussies ici, ni en échec. */
  skipped: number;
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
  set({ action, total: ids.length, done: 0, failed: 0, skipped: 0, errors: {}, finished: false, remaining: [...ids] });
  window.addEventListener("beforeunload", warn);
  try {
    for (const id of ids) {
      const result = await decideProposal(id, action);
      const skipped = result.outcome === "skipped";
      const error = result.outcome === "error" ? errorText(result.error) : "";
      const s = state!;
      set({
        ...s,
        done: s.done + 1,
        skipped: s.skipped + (skipped ? 1 : 0),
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
