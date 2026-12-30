/** Affiche le texte d'un récit (storyNodes.ts), et le relit dans la page une fois retouché. */
import { createElement, memo, useEffect, useState, type ReactNode } from "react";
import { cleanStoryNodes, STORY_IDS, STORY_TAGS, type StoryNode } from "@stemma84/core";
import { api } from "../api.ts";
import { portraitUrl } from "../people/Portrait.tsx";
import { fileUrl } from "../sources/SourceImages.tsx";

/** Images d'actes demandées l'une après l'autre : le serveur en réduit peu à la fois. */
let imageQueue: Promise<unknown> = Promise.resolve();
export const imagesLoaded = () => imageQueue;

/** Image d'un acte, réduite à la taille d'une page : des dizaines d'originaux satureraient une tablette. */
function ActImage({ id, alt }: { id: string; alt: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let live = true;
    imageQueue = imageQueue.then(async () => {
      if (!live) return;
      const small = await api<{ mimeType: string; data: string }>("GET", `/api/media/${id}/preview?max=1600`).catch(() => null);
      if (live) setSrc(small ? `data:${small.mimeType};base64,${small.data}` : fileUrl(id));
      // Laisse l'image se poser dans la page avant la suivante, et avant l'impression.
      await new Promise((done) => setTimeout(done));
    });
    return () => {
      live = false;
    };
  }, [id]);
  // Présente dès le départ, même vide : elle compte dans un récit enregistré avant son arrivée.
  return <img src={src} alt={alt} data-media={id} />;
}

export interface StoryLinks {
  onOpenPerson: (id: string) => void;
  onOpenSource: (id: string) => void;
}

/** `links` : null pendant les retouches, où un clic place le curseur. */
export const StoryText = memo(function StoryText({ nodes, links }: { nodes: StoryNode[]; links: StoryLinks | null }) {
  const show = (list: StoryNode[]): ReactNode[] =>
    list.map((n, i) => {
      if (typeof n === "string") return n;
      if (n.tag === "img") return n.portrait ? <img key={i} className={n.cls} data-portrait={n.portrait} src={portraitUrl(n.portrait)} alt="" /> : <ActImage key={i} id={n.media!} alt={n.alt ?? ""} />;
      const { person, source } = n;
      return createElement(
        n.tag,
        {
          key: i,
          className: n.cls,
          ...Object.fromEntries(STORY_IDS.flatMap((k) => (n[k] ? [[`data-${k}`, n[k]]] : []))),
          onClick: links && (person ? () => links.onOpenPerson(person) : source ? () => links.onOpenSource(source) : undefined),
        },
        ...(n.tag === "br" ? [] : show(n.kids ?? [])),
      );
    });
  return <>{show(nodes)}</>;
});

const TAGS = new Set<string>(STORY_TAGS);
/** Le texte tel qu'il est dans la page, retouches comprises. */
export function readStory(page: Element): StoryNode[] {
  const read = (parent: Node): StoryNode[] =>
    [...parent.childNodes].flatMap((n): StoryNode[] => {
      if (n.nodeType === Node.TEXT_NODE) return n.nodeValue ? [n.nodeValue] : [];
      if (!(n instanceof HTMLElement)) return [];
      const tag = n.tagName.toLowerCase();
      // Balise inconnue (collage) : son texte seulement.
      if (!TAGS.has(tag)) return read(n);
      const ids = Object.fromEntries(STORY_IDS.flatMap((k) => (n.dataset[k] ? [[k, n.dataset[k]]] : [])));
      return [{ tag, ...(n.className ? { cls: n.className } : {}), ...ids, ...(tag === "img" ? { alt: n.getAttribute("alt") ?? "" } : { kids: read(n) }) } as StoryNode];
    });
  return cleanStoryNodes(read(page)) ?? [];
}
