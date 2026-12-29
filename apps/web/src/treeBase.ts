/**
 * Arbre affiché, lu dans l'adresse de la page : "" pour le premier,
 * « /arbres/cousins » pour un autre (apps/server/src/trees/host.ts). Toutes les
 * adresses de l'API passent par apiUrl : une page ne parle qu'à son arbre.
 */
export const baseOf = (pathname: string): string => /^\/arbres\/[a-z0-9-]+(?=\/|$)/.exec(pathname)?.[0] ?? "";
export const TREE_BASE = baseOf(typeof location === "undefined" ? "/" : location.pathname);
export const apiUrl = (url: string): string => `${TREE_BASE}${url}`;
