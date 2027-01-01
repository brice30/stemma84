/**
 * Genres des images d'un lieu. La liste n'est qu'une aide à la saisie : le genre est
 * un texte libre, gardé tel quel. Un genre de la liste est gardé sous son nom
 * français, quelle que soit la langue où il a été tapé, et affiché dans celle de
 * l'interface.
 */
import { fold } from "./entry-format.ts";

/** Du plus précis au plus vague : « carte postale » se cherche avant « carte ». */
const KINDS: { fr: string; en: string; words: string[] }[] = [
  { fr: "Carte postale", en: "Postcard", words: ["carte postale", "cartes postales", "postcard", "cpa"] },
  { fr: "Cadastre", en: "Land registry map", words: ["cadastre", "cadastral", "cadastrale", "land registry"] },
  { fr: "Vue aérienne", en: "Aerial view", words: ["vue aerienne", "photo aerienne", "aerial"] },
  { fr: "Carte ancienne", en: "Old map", words: ["carte", "map", "cassini", "etat major"] },
  { fr: "Plan", en: "Plan", words: ["plan"] },
  { fr: "Gravure", en: "Engraving", words: ["gravure", "lithographie", "engraving"] },
  { fr: "Photo", en: "Photo", words: ["photo", "photographie", "photograph"] },
  { fr: "Affiche", en: "Poster", words: ["affiche", "poster"] },
  { fr: "Article de presse", en: "Press article", words: ["article", "journal", "presse", "newspaper"] },
];

/** Genres proposés, dans la langue demandée. */
export const placeImageKinds = (lang: "fr" | "en"): string[] => KINDS.map((k) => k[lang]);

/** Le genre tel qu'il est gardé : celui de la liste quand on l'a tapé, dans une langue ou l'autre ; sinon le texte même. */
export function storedPlaceImageKind(typed: string): string {
  const wanted = fold(typed.trim());
  return KINDS.find((k) => fold(k.fr) === wanted || fold(k.en) === wanted)?.fr ?? typed.trim();
}

/** Le genre tel qu'il s'affiche ; un genre hors de la liste reste comme il a été écrit. */
export const placeImageKindLabel = (kind: string, lang: "fr" | "en"): string => KINDS.find((k) => k.fr === kind)?.[lang] ?? kind;

/**
 * Genre et année lus dans le nom du fichier (« cadastre_1832_section_B.jpg »), pour les
 * proposer. `own` : les genres déjà employés dans l'arbre, cherchés avant ceux de la liste.
 * L'année n'est donnée que s'il n'y en a qu'une, seule entre deux séparateurs.
 */
export function guessPlaceImage(fileName: string, own: string[] = []): { kind: string; year: string } {
  const name = ` ${fold(fileName.replace(/\.\w{2,5}$/, "")).split(/[^a-z0-9]+/).filter(Boolean).join(" ")} `;
  const found = (text: string) => {
    const words = fold(text).split(/[^a-z0-9]+/).filter(Boolean).join(" ");
    return words.length >= 3 && name.includes(` ${words} `);
  };
  const listed = new Set(KINDS.map((k) => k.fr));
  const kind = own.filter((k) => !listed.has(k)).sort((a, b) => b.length - a.length).find(found) ?? KINDS.find((k) => k.words.some(found))?.fr ?? "";
  const years = [...new Set(name.match(/(?<= )(1[4-9]|20)\d\d(?= )/g) ?? [])];
  return { kind, year: years.length === 1 ? years[0]! : "" };
}
