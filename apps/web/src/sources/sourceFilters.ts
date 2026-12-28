import { NO_ACT } from "./actTypes.ts";
import type { SourceSummary } from "./forms.tsx";

/**
 * Filtres du catalogue des sources. Chaque critère se choisit « avec » ou
 * « sans » (transcrites ou non, avec images ou sans…) ; plusieurs critères se
 * combinent : une source doit les remplir tous. Le type d'acte s'y ajoute :
 * plusieurs types à la fois donnent les sources de l'un ou de l'autre. Le choix est gardé pendant la
 * session de l'onglet, pour le retrouver en revenant d'une fiche.
 */
export const CRITERIA = {
  transcription: (s: SourceSummary) => s.hasTranscription,
  image: (s: SourceSummary) => s.images > 0,
  notes: (s: SourceSummary) => s.hasNotes,
  callNumber: (s: SourceSummary) => Boolean(s.callNumber),
  cited: (s: SourceSummary) => s.citations > 0,
  private: (s: SourceSummary) => s.isPrivate,
  recent: (s: SourceSummary) => s.recent,
} as const;
export type Criterion = keyof typeof CRITERIA;
/** true : la source doit remplir le critère ; false : elle ne doit pas le remplir. */
export type Filters = Partial<Record<Criterion, boolean>> & { types?: string[] };
export const typeOf = (s: SourceSummary) => s.actType ?? NO_ACT;
export const CRITERION_KEYS = Object.keys(CRITERIA) as Criterion[];
export const FILTERS_KEY = "stemma84.sourceFilters";
export const matches = (s: SourceSummary, filters: Filters) =>
  (!filters.types?.length || filters.types.includes(typeOf(s))) &&
  CRITERION_KEYS.every((k) => filters[k] === undefined || CRITERIA[k](s) === filters[k]);
/** Filtres à appliquer à la prochaine ouverture du catalogue (depuis le tableau de bord). */
export const presetFilters = (filters: Filters) => sessionStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
export const readFilters = (): Filters => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(FILTERS_KEY) ?? "{}") as Record<string, unknown>;
    const types = Array.isArray(saved.types) ? saved.types.filter((x): x is string => typeof x === "string") : [];
    return { ...Object.fromEntries(CRITERION_KEYS.filter((k) => typeof saved[k] === "boolean").map((k) => [k, saved[k]])), ...(types.length ? { types } : {}) };
  } catch {
    return {};
  }
};
