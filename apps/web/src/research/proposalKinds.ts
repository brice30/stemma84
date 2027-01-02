/**
 * Filtre des propositions de l'IA par genre. Tout ce qui vient d'un recensement
 * (foyer à saisir, événement, image ou source d'un recensement) est rangé
 * ensemble ; le reste l'est selon ce que la proposition touche. Les suppressions et
 * retraits (REMOVALS) suivent toujours leur opération, même pour un recensement :
 * ils ne se mêlent pas aux foyers à vérifier.
 */
export const PROPOSAL_KINDS = ["census", "persons", "events", "images", "sources", "research", "conclusions", "notes", "places", "other"] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

const KIND_OF: Record<string, ProposalKind> = {
  enter_census: "census",
  create_person: "persons",
  update_person: "persons",
  add_relative: "persons",
  create_event: "events",
  update_event: "events",
  add_participant: "events",
  update_participant: "events",
  remove_participant: "events",
  attach_media: "images",
  fetch_media: "images",
  reorder_images: "images",
  move_image: "images",
  remove_image: "images",
  reuse_image: "images",
  create_source: "sources",
  update_source: "sources",
  cite_source: "sources",
  delete_citation: "sources",
  delete_source: "sources",
  delete_household: "sources",
  enter_deed: "sources",
  create_repository: "sources",
  update_repository: "sources",
  create_research: "research",
  update_research: "research",
  delete_research: "research",
  create_search_log: "research",
  update_search_log: "research",
  create_correction: "research",
  create_conclusion: "conclusions",
  update_conclusion: "conclusions",
  create_note: "notes",
  update_note: "notes",
  create_place: "places",
  update_place: "places",
};

/** Une conclusion reste une conclusion, même tirée d'un recensement. */
const CONCLUSIONS = new Set(["create_conclusion", "update_conclusion"]);
const REMOVALS = new Set(["delete_citation", "remove_image", "delete_source", "delete_household"]);

export function proposalKind(p: { operation: string; body: Record<string, unknown>; act: { kind?: string } | null }): ProposalKind {
  if (!REMOVALS.has(p.operation) && !CONCLUSIONS.has(p.operation) && (p.act?.kind === "census" || p.body.type === "CENS" || (p.operation === "create_source" && p.body.kind === "census"))) return "census";
  return KIND_OF[p.operation] ?? "other";
}

// Gardé le temps de la visite : vérifier un foyer ouvre une autre page, dont on revient ensuite.
const KEY = "stemma84.proposals.kind";
export function readKind(): ProposalKind | null {
  try {
    return PROPOSAL_KINDS.find((k) => k === sessionStorage.getItem(KEY)) ?? null;
  } catch {
    return null;
  }
}
export function saveKind(kind: ProposalKind | null): void {
  try {
    if (kind) sessionStorage.setItem(KEY, kind);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Stockage fermé : le filtre vaut pour cette fois.
  }
}
