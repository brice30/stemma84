/**
 * Métiers écrits à la suite dans un même champ (« Menuisier, Cultivateur, Meunier »,
 * « Couturière - Cultivatrice ») : Stemma84 garde un événement Profession par métier.
 *
 * Séparent deux métiers : la virgule, le point-virgule, le retour à la ligne, le tiret
 * entre espaces, « + », la barre oblique entre deux mots, et « puis ».
 * Ne séparent pas : le trait d'union (« Sage-femme »), « et » (« Employé des postes et
 * télégraphes »), ce qui est entre parenthèses, ni ce qui précise le métier d'avant
 * (« Domestique, chez un notaire », « Gendarme, retraité »).
 */
import { fold } from "./entry-format.ts";

const SEPARATOR = /(\s*[,;\r\n+]+\s*|\s+[-–—]\s+|(?<=\p{L}{3})\s*\/\s*(?=\p{L}{3})|\s+puis\s+)(?![^(]*\))/iu;
/** Début d'une précision, et non d'un autre métier. */
const PRECISION = /^(?:(?:à|au|aux|de|du|des|en|chez|dans|sur|sous|pour|par|avec|le|la|les)\s|[dl]['’]|retraitée?$)/iu;

/** Les métiers d'un texte, sans doublon ; un seul élément quand il n'y en a qu'un. */
export function splitOccupations(text: string | null | undefined): string[] {
  const whole = (text ?? "").trim();
  if (!whole) return [];
  // Le motif a un groupe : les séparateurs sont gardés, un élément sur deux.
  const pieces = whole.split(SEPARATOR);
  const found: string[] = [];
  for (let i = 0; i < pieces.length; i += 2) {
    const piece = pieces[i]!.trim().replace(/^(?:et|puis|ensuite)\s+/iu, found.length ? "" : "$&");
    if (!/\p{L}/u.test(piece)) continue;
    if (found.length && PRECISION.test(piece)) found[found.length - 1] += `${pieces[i - 1]!.replace(/\s*[\r\n]+\s*/g, " ")}${piece}`;
    else found.push(piece);
  }
  const seen = new Set<string>();
  const unique = found.filter((o) => !seen.has(fold(o)) && seen.add(fold(o)));
  return unique.length ? unique : [whole];
}
