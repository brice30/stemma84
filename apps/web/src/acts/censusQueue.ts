/**
 * L'enchaînement des foyers proposés par l'IA : lequel vérifier après celui-ci, ceux
 * remis à plus tard, et le dernier enregistré, pour l'annuler et le retrouver tel quel.
 * L'ordre vient du serveur (census/queue.ts) : par famille, puis par année.
 */
import { api } from "../api.ts";
import type { ActForm } from "./form.ts";
import type { ActPage } from "./pages.ts";

export interface QueuedCensus {
  id: string;
  sourceId: string | null;
  other: boolean;
  year: number | null;
  place: string | null;
}
export const readQueue = (): Promise<QueuedCensus[]> => api<QueuedCensus[]>("GET", "/api/census/queue");

/** Remis à plus tard : jusqu'à la fin de la visite, ils ne reviennent pas d'eux-mêmes. */
export const later = new Set<string>();

/** Le suivant dans l'ordre de `shown`, parmi ceux qui attendent encore (`open`) ; après le dernier, on reprend au début. */
export function nextCensus(shown: QueuedCensus[], open: QueuedCensus[], current: string, skipped: ReadonlySet<string>): QueuedCensus | null {
  const waiting = new Map(open.filter((q) => q.id !== current && !skipped.has(q.id)).map((q) => [q.id, q]));
  const at = shown.findIndex((q) => q.id === current);
  for (const q of [...shown.slice(at + 1), ...shown.slice(0, Math.max(0, at))]) if (waiting.has(q.id)) return waiting.get(q.id)!;
  return [...waiting.values()][0] ?? null;
}

export interface LastSaved {
  item: QueuedCensus;
  label: string;
  revisionId: string;
  form: ActForm;
  links: Record<string, boolean>;
  births: Record<string, boolean>;
  pages: ActPage[];
  /** La saisie vient d'être annulée : la page se rouvre avec ses réponses. */
  reopened: boolean;
}
let last: LastSaved | null = null;
export const lastSaved = (): LastSaved | null => last;
export const keepLastSaved = (saved: LastSaved | null): void => void (last = saved);
