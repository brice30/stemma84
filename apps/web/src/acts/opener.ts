/**
 * Ouvre l'écran « Saisir un acte » depuis n'importe où : une source, la
 * visionneuse d'images (fiche d'une personne, Médias, Sources).
 *
 * App.tsx donne la fonction, ou null quand le compte ne peut pas s'en servir
 * (lecteur, accès limité à une branche) : le bouton n'est alors pas montré.
 */
type Opener = (sourceId?: string) => void;
let opener: Opener | null = null;
export const setActOpener = (open: Opener | null): void => void (opener = open);
export const actOpener = (): Opener | null => opener;

/** Un foyer recensé à modifier, dans l'écran de vérification. */
export interface HouseholdToEdit {
  key: string;
  sourceId: string | null;
  /** Saisi fiche par fiche, et sa source a déjà un autre foyer. */
  other: boolean;
}
let householdOpener: ((h: HouseholdToEdit) => void) | null = null;
export const setHouseholdOpener = (open: typeof householdOpener): void => void (householdOpener = open);
export const openHousehold = (): typeof householdOpener => householdOpener;
