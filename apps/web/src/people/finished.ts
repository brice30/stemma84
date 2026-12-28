/**
 * Événements à proposer comme terminés : la recherche est encore « à faire » ou
 * « en cours », alors qu'un même acte cité donne déjà l'image et le permalien.
 */
interface Finishable {
  researchState: string;
  citations: { url: string | null; evidence: string; images: unknown[] }[];
}
export const looksFinished = (e: Finishable) =>
  (e.researchState === "to_do" || e.researchState === "in_progress") && e.citations.some((c) => c.evidence !== "negative" && Boolean(c.url?.trim()) && c.images.length > 0);
