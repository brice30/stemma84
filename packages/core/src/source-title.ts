/**
 * Titre standard d'une source : « Acte de naissance - DUPONT Jean Pierre »,
 * « Acte de mariage - DUPONT Jean et MARTIN Marie ».
 *
 * Deux éléments :
 * 1. Le document. Il est d'abord lu dans le titre existant, dont les variantes
 *    sont reconnues et remises au format standard (« Baptême » et « acte de
 *    bapteme » deviennent « Acte de baptême », « Acte de décés » devient « Acte
 *    de décès »). C'est le titre qui dit ce qu'est la source : un acte de
 *    baptême est souvent cité pour prouver une naissance, et un acte de décès
 *    pour dater une naissance. Quand le titre ne dit rien, le type de
 *    l'événement cité donne le document.
 * 2. Les personnes : celles de la citation qui correspond au document (le
 *    baptême pour un acte de baptême), sinon de la première citation d'un acte.
 *    Une personne, ou les deux membres d'un couple.
 *
 * Quand plusieurs citations de ce type nomment des personnes différentes (deux
 * mariages qui citent le même acte de mariage), l'une est sans doute une
 * erreur. On retient celle dont les noms figurent dans le titre d'origine de la
 * source, sinon dans son titre actuel ; si rien ne permet de choisir, la
 * fonction renvoie null et le titre existant est gardé. Le contrôle des données
 * signale ces sources (« source citée par des événements sans rapport »).
 * Sans conflit, c'est la plus ancienne citation qui compte (ordre de saisie).
 *
 * Quand le document ou les personnes manquent (événement « divers », citation
 * sur une personne seulement, source pas encore citée), la fonction renvoie
 * null et le titre existant est gardé. Le type de la source (état civil,
 * paroissial…) n'est pas utilisé : il est souvent approximatif dans les arbres
 * importés. Voir docs/saisie.md, « Le titre des sources ».
 */
import { suggestSourceTitle } from "./model.ts";

/** Nom du document qui prouve chaque type d'événement. Français pour l'instant. */
export const DOCUMENT_WORDS: Readonly<Record<string, string>> = {
  BIRT: "Acte de naissance",
  BAPM: "Acte de baptême",
  CHR: "Acte de baptême",
  MARR: "Acte de mariage",
  MARB: "Publication des bans",
  MARC: "Contrat de mariage",
  DIV: "Jugement de divorce",
  DEAT: "Acte de décès",
  BURI: "Acte de sépulture",
  CENS: "Recensement",
  MILI: "Registre matricule",
  WILL: "Testament",
  PROB: "Déclaration de succession",
};

/** Événements que chaque document prouve en premier : on y prend les personnes. */
const DOCUMENT_EVENTS: Readonly<Record<string, readonly string[]>> = {
  "Acte de naissance": ["BIRT", "BAPM", "CHR"],
  "Acte de baptême": ["BAPM", "CHR", "BIRT"],
  "Acte de mariage": ["MARR", "MARB", "MARC"],
  "Publication des bans": ["MARB", "MARR"],
  "Contrat de mariage": ["MARC", "MARR"],
  "Jugement de divorce": ["DIV"],
  "Acte de décès": ["DEAT", "BURI"],
  "Acte de sépulture": ["BURI", "DEAT"],
  Recensement: ["CENS"],
  "Registre matricule": ["MILI"],
  Testament: ["WILL", "PROB"],
  "Déclaration de succession": ["PROB", "WILL"],
};

/** Façons courantes d'écrire chaque document (sans accents, en minuscules, sans « acte de »). */
const DOCUMENT_SPELLINGS: Readonly<Record<string, string>> = {
  naissance: "Acte de naissance",
  bapteme: "Acte de baptême",
  mariage: "Acte de mariage",
  "publication des bans": "Publication des bans",
  "publication de mariage": "Publication des bans",
  bans: "Publication des bans",
  "contrat de mariage": "Contrat de mariage",
  divorce: "Jugement de divorce",
  "jugement de divorce": "Jugement de divorce",
  deces: "Acte de décès",
  sepulture: "Acte de sépulture",
  inhumation: "Acte de sépulture",
  enterrement: "Acte de sépulture",
  recensement: "Recensement",
  matricule: "Registre matricule",
  "registre matricule": "Registre matricule",
  "fiche matricule": "Registre matricule",
  testament: "Testament",
  succession: "Déclaration de succession",
  "declaration de succession": "Déclaration de succession",
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Document reconnu au début d'un titre (avant le premier « - »), au format
 * standard, ou null. « Baptême - X » → « Acte de baptême », « Acte de décés » → « Acte de décès ».
 */
export function documentFromTitle(title: string | null | undefined): string | null {
  if (!title) return null;
  const head = fold(title.split(/\s+-\s+/)[0] ?? "").replace(/^acte (de |d')/, "");
  return DOCUMENT_SPELLINGS[head] ?? null;
}

/** Type d'événement que prouve d'abord un document : « Acte de décès » → DEAT. */
export const eventTypeOfDocument = (document: string | null | undefined): string | null => (document ? (DOCUMENT_EVENTS[document]?.[0] ?? null) : null);
/** L'événement est-il de ceux que ce document prouve (le baptême ou la naissance pour un acte de naissance) ? */
export const documentProves = (document: string, eventType: string | null): boolean => Boolean(eventType && DOCUMENT_EVENTS[document]?.includes(eventType));

/** Une citation d'une source : l'événement cité (ou null) et ses personnes. */
export interface CitationSubject {
  eventType: string | null;
  people: { surname: string; given?: string }[];
  /** Identifiants des personnes, dans l'ordre de people (pour les signaler). */
  personIds?: string[];
  /** Type de preuve de la citation : « direct », « indirect »… (pour le contrôle des données). */
  evidence?: string;
}

/** Clé des personnes d'une citation : deux citations des mêmes personnes ont la même. */
const peopleKey = (c: CitationSubject) =>
  c.people
    .map((p) => `${fold(p.surname)}|${fold(p.given ?? "")}`)
    .sort()
    .join("+");

/** Mots d'un texte, sans accents ni majuscules. */
const words = (text: string | null | undefined) => new Set(fold(text ?? "").split(/[^a-z0-9]+/).filter(Boolean));

/**
 * Accord entre une citation et un titre : 2 points par nom de famille présent
 * dans le titre, 1 par prénom. 0 quand le titre ne nomme personne de la citation.
 */
function titleScore(c: CitationSubject, title: Set<string>): number {
  let score = 0;
  for (const p of c.people) {
    const surname = fold(p.surname).split(/[^a-z0-9]+/).filter(Boolean);
    if (surname.length && surname.every((w) => title.has(w))) score += 2;
    for (const w of fold(p.given ?? "").split(/[^a-z0-9]+/).filter(Boolean)) if (title.has(w)) score += 1;
  }
  return score;
}

/** La citation qui s'accorde le mieux au titre, ou null s'il n'y en a pas une seule. */
function bestForTitle(candidates: CitationSubject[], title: string | null | undefined): CitationSubject | null {
  const w = words(title);
  if (!w.size) return null;
  const scored = candidates.map((c) => ({ c, score: titleScore(c, w) })).sort((a, b) => b.score - a.score);
  const [first, second] = scored;
  return first && first.score > 0 && (!second || second.score < first.score) ? first.c : null;
}

/**
 * Le document et la citation qui servent au titre, ou null quand le document
 * ne peut pas être déterminé. `citation` est null quand plusieurs citations du
 * document nomment des personnes différentes et que ni le titre d'origine
 * (`original`) ni le titre actuel ne permettent de choisir. `conflict` donne
 * alors (ou même quand le titre a permis de choisir) une citation par groupe de
 * personnes, dans l'ordre de saisie ; il est vide sans conflit.
 * Les citations sont données dans l'ordre de saisie (la plus ancienne d'abord).
 */
export function sourceTitleParts(
  title: string | null | undefined,
  citations: CitationSubject[],
  original?: string | null,
): { document: string; citation: CitationSubject | null; conflict: CitationSubject[] } | null {
  const named = citations.filter((c) => c.people.some((p) => p.surname.trim() || p.given?.trim()));
  const ofDocument = named.filter((c) => c.eventType && DOCUMENT_WORDS[c.eventType]);
  const document =
    documentFromTitle(title) ?? documentFromTitle(original) ?? (ofDocument[0] ? DOCUMENT_WORDS[ofDocument[0].eventType!]! : null);
  if (!document) return null;
  const events = DOCUMENT_EVENTS[document] ?? [];
  // Citations du type d'événement que le document prouve en premier (le mariage pour un acte de mariage).
  const type = events.find((e) => named.some((c) => c.eventType === e));
  if (!type) return ofDocument[0] ? { document, citation: ofDocument[0], conflict: [] } : null;
  const groups = new Map<string, CitationSubject>();
  for (const c of named) if (c.eventType === type && !groups.has(peopleKey(c))) groups.set(peopleKey(c), c);
  const distinct = [...groups.values()];
  if (distinct.length === 1) return { document, citation: distinct[0]!, conflict: [] };
  const citation = bestForTitle(distinct, original) ?? bestForTitle(distinct, title);
  return { document, citation, conflict: distinct };
}

/** Titre standard, ou null quand il ne peut pas être calculé (le titre existant est alors gardé). */
export function standardSourceTitle(
  title: string | null | undefined,
  citations: CitationSubject[],
  original?: string | null,
): string | null {
  const parts = sourceTitleParts(title, citations, original);
  if (!parts?.citation) return null;
  const people = parts.citation.people
    .map((p) => ({ surname: p.surname.trim(), given: p.given?.trim() }))
    .filter((p) => p.surname || p.given);
  return suggestSourceTitle(parts.document, people);
}
