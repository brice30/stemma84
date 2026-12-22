/**
 * Mise en forme simple des notes.
 *
 * Une note est du texte, avec quelques marques faciles à taper et à relire,
 * même dans un autre logiciel (l'export GEDCOM les garde telles quelles) :
 *   **gras**   *italique*   [texte du lien](https://…)   une adresse https://… seule
 *   - élément de liste       1. élément numéroté       # Intertitre
 * Une ligne vide sépare deux paragraphes ; un retour à la ligne est gardé.
 *
 * Les notes importées d'un autre logiciel (Heredis écrit du HTML dans ses
 * notes) sont converties dans cette forme pour l'affichage et la modification :
 * on n'affiche jamais de HTML tel quel. Voir docs/saisie.md, « Les notes ».
 */

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong"; children: Inline[] }
  | { kind: "em"; children: Inline[] }
  | { kind: "link"; href: string; children: Inline[] };

export type Block =
  | { kind: "paragraph"; lines: Inline[][] }
  | { kind: "heading"; content: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] };

const URL_END = /[.,;:!?'")\]]+$/;

/** Gras, italique, liens et adresses dans une ligne. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pattern =
    /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>]+)|\*\*(?!\s)(.+?)(?<!\s)\*\*|(?<![\w*])\*(?![\s*])(.+?)(?<![\s*])\*(?![\w*])|(?<![\w_])_(?![\s_])(.+?)(?<![\s_])_(?![\w_])/g;
  let last = 0;
  const push = (t: string) => {
    if (!t) return;
    const prev = out.at(-1);
    if (prev?.kind === "text") prev.text += t;
    else out.push({ kind: "text", text: t });
  };
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    push(text.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1] !== undefined) out.push({ kind: "link", href: m[2]!, children: parseInline(m[1]) });
    else if (m[3] !== undefined) {
      // La ponctuation qui suit une adresse (« voir https://… . ») n'en fait pas partie.
      const tail = URL_END.exec(m[3])?.[0] ?? "";
      const href = tail ? m[3].slice(0, -tail.length) : m[3];
      out.push({ kind: "link", href, children: [{ kind: "text", text: href }] });
      last -= tail.length;
      pattern.lastIndex = last;
    } else if (m[4] !== undefined) out.push({ kind: "strong", children: parseInline(m[4]) });
    else out.push({ kind: "em", children: parseInline(m[5] ?? m[6]!) });
  }
  push(text.slice(last));
  return out;
}

/** Paragraphes, listes et intertitres. */
export function parseNote(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: Inline[][] | null = null;
  let list: Extract<Block, { kind: "list" }> | null = null;
  const close = () => {
    paragraph = null;
    list = null;
  };
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d{1,3}[.)]\s+(.*)$/.exec(line);
    const heading = /^#{1,3}\s+(.*)$/.exec(line);
    if (!line.trim()) close();
    else if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        list = { kind: "list", ordered, items: [] };
        blocks.push(list);
      }
      paragraph = null;
      list.items.push(parseInline((bullet ?? numbered)![1]!));
    } else if (heading) {
      close();
      blocks.push({ kind: "heading", content: parseInline(heading[1]!) });
    } else {
      list = null;
      if (!paragraph) {
        paragraph = [];
        blocks.push({ kind: "paragraph", lines: paragraph });
      }
      paragraph.push(parseInline(line));
    }
  }
  return blocks;
}

/** Texte d'un lien qui n'est qu'une adresse : le site seul, l'adresse complète restant au survol. */
export function shortUrl(href: string): string {
  try {
    const url = new URL(href);
    const rest = url.pathname.length > 1 || url.search ? "/…" : "";
    return url.hostname.replace(/^www\./, "") + rest;
  } catch {
    return href;
  }
}

// ---------------------------------------------------------------------------
// HTML des notes importées

const HTML_TAG = /<\/?(p|div|br|ul|ol|li|b|strong|i|em|u|a|span|font|h[1-6])\b[^>]*>/i;

/** La note est-elle du HTML (notes de Heredis) ? */
export function isHtml(text: string | null | undefined): boolean {
  return Boolean(text && HTML_TAG.test(text));
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë", agrave: "à", acirc: "â", auml: "ä", ccedil: "ç",
  icirc: "î", iuml: "ï", ocirc: "ô", ouml: "ö", ugrave: "ù", ucirc: "û", uuml: "ü", oelig: "œ", aelig: "æ",
  Eacute: "É", Egrave: "È", Ecirc: "Ê", Agrave: "À", Ccedil: "Ç", laquo: "«", raquo: "»", rsquo: "’", lsquo: "‘",
  hellip: "…", ndash: "–", mdash: "—", deg: "°",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : whole;
    }
    return NAMED[code] ?? whole;
  });
}

/** HTML d'une note importée → texte mis en forme (gras, italique, listes, liens). */
export function htmlToNote(html: string): string {
  let out = "";
  const lists: ("ul" | "ol")[] = [];
  /** Début du texte d'une balise ouverte (gras, italique, lien), pour la refermer proprement. */
  const open: { tag: string; at: number; href?: string }[] = [];
  const newline = (count: 1 | 2) => {
    out = out.replace(/[ \t]+$/, "");
    if (!out) return;
    const have = /\n*$/.exec(out)![0].length;
    if (have < count) out += "\n".repeat(count - have);
  };
  const wrap = (tag: string, before: string, after = before) => {
    const i = open.map((o) => o.tag).lastIndexOf(tag);
    if (i < 0) return;
    const { at, href } = open[i]!;
    open.splice(i);
    const inner = out.slice(at);
    const body = inner.trim();
    if (!body) return;
    const lead = /^\s*/.exec(inner)![0];
    const trail = /\s*$/.exec(inner)![0];
    if (tag === "a") {
      if (!href) return;
      out = out.slice(0, at) + lead + (body === href ? href : `[${body}](${href})`) + trail;
    } else out = out.slice(0, at) + lead + before + body + after + trail;
  };
  const tokens = /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|([^<]+)|</gi;
  // Ni script ni style : leur contenu n'est pas du texte de la note.
  html = html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "");
  for (let m = tokens.exec(html); m; m = tokens.exec(html)) {
    if (m[4] !== undefined || m[0] === "<") {
      const text = decodeEntities(m[4] ?? "<").replace(/\s+/g, " ");
      out += /\n$/.test(out) || !out ? text.replace(/^ /, "") : text;
      continue;
    }
    if (!m[2]) continue;
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    const inItem = lists.length > 0;
    if (tag === "br") newline(1);
    else if (tag === "p" || tag === "div" || /^h[1-6]$/.test(tag)) {
      // Dans un élément de liste, un paragraphe ne coupe pas la ligne.
      if (!inItem) newline(2);
      if (/^h[1-6]$/.test(tag) && !closing && !inItem) out += "# ";
    } else if (tag === "ul" || tag === "ol") {
      if (closing) lists.pop();
      else lists.push(tag);
      newline(lists.length === 0 || closing ? 2 : 1);
    } else if (tag === "li" && !closing) {
      newline(1);
      out += `${"  ".repeat(Math.max(0, lists.length - 1))}${lists.at(-1) === "ol" ? "1." : "-"} `;
    } else if (tag === "b" || tag === "strong") {
      if (closing) wrap("b", "**");
      else open.push({ tag: "b", at: out.length });
    } else if (tag === "i" || tag === "em") {
      if (closing) wrap("i", "*");
      else open.push({ tag: "i", at: out.length });
    } else if (tag === "a") {
      if (closing) wrap("a", "");
      else {
        const href = /href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[3] ?? "");
        const value = decodeEntities(href?.[2] ?? href?.[3] ?? href?.[4] ?? "").trim();
        open.push({ tag: "a", at: out.length, href: /^https?:\/\//i.test(value) ? value : undefined });
      }
    }
  }
  return out
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, "").replace(/^ (?!\s*[-\d])/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Texte d'une note prêt à afficher ou à modifier : le HTML importé est converti. */
export function noteSource(text: string | null | undefined): string {
  if (!text) return "";
  return isHtml(text) ? htmlToNote(text) : text;
}

/** Texte d'une note sans ses marques, pour un résumé sur une ligne. */
export function plainNote(text: string | null | undefined): string {
  return noteSource(text)
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(?<![\w*])\*(?![\s*])(.+?)(?<![\s*])\*(?![\w*])/g, "$1")
    .replace(/^\s*([-*•]|\d{1,3}[.)]|#{1,3})\s+/gm, "");
}
