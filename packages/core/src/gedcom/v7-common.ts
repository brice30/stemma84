/**
 * Ce que la lecture (v7-read.ts) et l'écriture (v7-write.ts) de GEDCOM 7.0
 * partagent : rôles, types de fichiers, phrases ajoutées en clair.
 */

/** Rôle d'un participant (table event_participants) -> liste ROLE de GEDCOM 7. */
export const ROLE_OF_PARTICIPANT: Record<string, string> = {
  witness: "WITN",
  godfather: "GODP",
  godmother: "GODP",
  officiant: "OFFICIATOR",
  declarant: "OTHER",
  other: "OTHER",
};
/** GEDCOM 7 n'a pas de rôle « déclarant » : écrit OTHER, précisé par cette phrase. */
export const DECLARANT = "Déclarant";

/** Rôles de GEDCOM 7 en clair, pour une personne citée qui n'est pas dans l'arbre. */
export const ROLE_WORDS: Record<string, string> = {
  CHIL: "Enfant", CLERGY: "Ministre du culte", FATH: "Père", FRIEND: "Ami", GODP: "Parrain ou marraine", HUSB: "Époux",
  MOTH: "Mère", MULTIPLE: "Né en même temps", NGHBR: "Voisin", OFFICIATOR: "Officiant", PARENT: "Parent", SPOU: "Conjoint",
  WIFE: "Épouse", WITN: "Témoin",
};

/** Ligne des détails d'un événement qui garde la date telle que l'acte l'écrit (DATE.PHRASE). */
export const DATE_PHRASE = "Date dans l'acte :";

/** Extension de fichier <-> type de média. La première extension d'un type est celle qu'on écrit. */
const TYPES: [string, string][] = [
  ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"], ["png", "image/png"], ["webp", "image/webp"], ["gif", "image/gif"],
  ["tif", "image/tiff"], ["tiff", "image/tiff"], ["bmp", "image/bmp"], ["pdf", "application/pdf"], ["txt", "text/plain"],
  ["htm", "text/html"], ["html", "text/html"], ["mp3", "audio/mpeg"], ["wav", "audio/wav"], ["mp4", "video/mp4"], ["webm", "video/webm"],
];
export const mimeOfExtension = (ext: string) => TYPES.find(([e]) => e === ext.toLowerCase())?.[1];
export const extensionOfMime = (mime: string) => TYPES.find(([, m]) => m === mime.toLowerCase().split(";")[0]!.trim())?.[0];
