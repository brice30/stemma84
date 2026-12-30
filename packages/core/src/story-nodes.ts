/**
 * Le texte d'un récit de famille, tel qu'il est enregistré : un petit arbre de
 * balises permises, jamais du HTML. Rien d'autre que ce qui est décrit ici ne
 * passe, à l'enregistrement (serveur) comme à l'ouverture (navigateur) : un récit
 * venu d'un autre appareil ne peut ni lancer un script ni charger une image d'ailleurs.
 */
export const STORY_TAGS = [
  "header", "section", "div", "h1", "h2", "h3", "p", "span", "small", "strong", "b", "em", "i", "u", "sup", "sub", "br", "ul", "ol", "li", "figure", "figcaption", "img",
] as const;
export type StoryTag = (typeof STORY_TAGS)[number];

export interface StoryElement {
  tag: StoryTag;
  /** Classes « story-… » seulement. */
  cls?: string;
  /** Section consacrée à cette personne. */
  section?: string;
  /** Lien vers une fiche ou une source. */
  person?: string;
  source?: string;
  /** Renvoi à une source, ou sa ligne à la fin : le numéro se retrouve ainsi. */
  cite?: string;
  /** Images : portrait, ou image d'un acte. */
  portrait?: string;
  media?: string;
  alt?: string;
  kids?: StoryNode[];
}
export type StoryNode = string | StoryElement;
export const STORY_IDS = ["section", "person", "source", "cite", "portrait", "media"] as const;

const TAGS = new Set<string>(STORY_TAGS);
const MAX_NODES = 300_000;
const MAX_DEPTH = 30;

/** Le texte reçu, réduit à ce qui est permis ; null s'il n'a pas la forme d'un récit. */
export function cleanStoryNodes(value: unknown): StoryNode[] | null {
  let count = 0;
  let wrong = false;
  const clean = (v: unknown, depth: number): StoryNode[] => {
    if (!Array.isArray(v) || depth > MAX_DEPTH) {
      wrong = true;
      return [];
    }
    return v.flatMap((n: unknown): StoryNode[] => {
      if (wrong || ++count > MAX_NODES) {
        wrong = true;
        return [];
      }
      if (typeof n === "string") return n ? [n] : [];
      if (typeof n !== "object" || n === null || !TAGS.has((n as StoryElement).tag)) {
        wrong = true;
        return [];
      }
      const from = n as Record<string, unknown>;
      const out: StoryElement = { tag: from.tag as StoryTag };
      if (typeof from.cls === "string") {
        const cls = from.cls.split(/\s+/).filter((c) => /^story-[a-z]{1,30}$/.test(c)).join(" ");
        if (cls) out.cls = cls;
      }
      for (const key of STORY_IDS) if (typeof from[key] === "string" && /^[\w-]{1,64}$/.test(from[key])) out[key] = from[key];
      if (typeof from.alt === "string" && from.alt) out.alt = from.alt.slice(0, 500);
      if (out.tag === "img") return out.portrait || out.media ? [out] : [];
      if (from.kids !== undefined && out.tag !== "br") {
        const kids = clean(from.kids, depth + 1);
        if (kids.length) out.kids = kids;
      }
      return [out];
    });
  };
  const nodes = clean(value, 0);
  return wrong ? null : nodes;
}

export const storyText = (nodes: StoryNode[]): string => nodes.map((n) => (typeof n === "string" ? n : storyText(n.kids ?? []))).join("");
