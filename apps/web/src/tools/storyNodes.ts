/**
 * Le texte d'un récit, en balises simples (packages/core/src/story-nodes.ts) :
 * écrit d'après la réponse de /api/story, retouché dans la page, enregistré,
 * puis comparé à ce que l'arbre dit aujourd'hui.
 *
 * Pour chaque personne racontée, on garde deux empreintes : celle des faits (sans
 * les numéros, qui bougent dès qu'une source s'ajoute, ni les repères historiques)
 * dit si l'arbre a changé ; celle du texte dit si le passage a été retouché.
 */
import { storyText, type StoryElement, type StoryNode } from "@stemma84/core";
import { t } from "../i18n.ts";

/** Réponse de /api/story. */
export type Run = string | { person: string; text: string; number?: string } | { source: number } | { unsourced: true };
interface Places {
  sections: { personId: string; number: string }[];
}
export interface StorySection {
  personId: string;
  number: string;
  name: string;
  years: string;
  portraitId: string | null;
  paragraphs: { kind: "text" | "item" | "note" | "context"; runs: Run[] }[];
}
export interface Story {
  title: string;
  intro: string[];
  method: string[];
  chapters: { title: string; sections: StorySection[] }[];
  questions: { personId: string; number: string; name: string; items: string[] }[];
  sources: { number: number; id: string; text: string; url: string | null; images: { id: string; mimeType: string }[] }[];
  history: { title: string; years: string; source: string | null }[];
  people: ({ name: string; years: string } & Places)[];
  places: ({ name: string } & Places)[];
}
export const OPTIONS = ["portraits", "images", "history", "notes", "questions", "index", "living", "private"] as const;
export type Option = (typeof OPTIONS)[number];
/** Par personne : son nom, l'empreinte des faits, celle du texte. */
export type Facts = Record<string, [string, string, string]>;
/** Images d'actes imprimées au plus : au-delà, la page devient trop lourde pour une tablette. */
const MAX_IMAGES = 80;

type Kids = (StoryNode | null | false | "")[];
const el = (tag: StoryElement["tag"], more: Omit<StoryElement, "tag" | "kids">, ...kids: Kids): StoryElement => {
  const list = kids.filter((k): k is StoryNode => Boolean(k));
  return { tag, ...more, ...(list.length ? { kids: list } : {}) };
};

/** `numberOf` : le numéro d'une source dans le récit où va le passage. */
function runNodes(runs: Run[], sourceId: (n: number) => string, numberOf: (id: string) => number): StoryNode[] {
  return runs.map((r, i) => {
    if (typeof r === "string") return r;
    if ("person" in r) {
      const name = el("span", { cls: "story-link", person: r.person }, r.text);
      return r.number ? el("span", {}, name, el("span", { cls: "story-ref" }, ` (${t("story.no", { n: r.number })})`)) : name;
    }
    if ("source" in r) {
      const before = runs[i - 1];
      const id = sourceId(r.source);
      return el("sup", { cite: id }, `${typeof before === "object" && "source" in before ? "," : ""}${numberOf(id)}`);
    }
    return el("span", { cls: "story-unsourced" }, "°");
  });
}

function sectionNode(s: StorySection, portraits: boolean, sourceId: (n: number) => string, numberOf: (id: string) => number): StoryElement {
  return el(
    "section",
    { cls: "story-person", section: s.personId },
    el("h3", {}, s.number && el("span", { cls: "story-number" }, s.number), " ", el("span", { cls: "story-link", person: s.personId }, s.name), " ", s.years && el("small", {}, s.years)),
    portraits && s.portraitId ? el("img", { cls: "story-portrait", portrait: s.portraitId }) : null,
    ...s.paragraphs.map((p) => el("p", p.kind === "text" ? {} : { cls: `story-${p.kind}` }, ...runNodes(p.runs, sourceId, numberOf))),
  );
}
const sourceLine = (s: Story["sources"][number], number: number) =>
  el("p", { cls: "story-source", cite: s.id }, `${number}. `, el("span", { cls: "story-link", source: s.id }, s.text), s.url && el("span", { cls: "story-url" }, ` ${s.url}`));

export function storyNodes(story: Story, options: Record<Option, boolean>, date: string): StoryNode[] {
  const idOf = (n: number) => story.sources.find((s) => s.number === n)?.id ?? String(n);
  const numbers = new Map(story.sources.map((s) => [s.id, s.number]));
  const numberOf = (id: string) => numbers.get(id) ?? Number(id);
  const where = (sections: Places["sections"]) => sections.map((s) => s.number).filter(Boolean).join(", ");
  const alone = story.chapters.length === 1 && story.chapters[0]!.sections[0]!.number === "";
  const figures = story.sources.flatMap((s) => s.images.filter((m) => m.mimeType !== "application/pdf" && m.mimeType !== "image/tiff").map((m) => ({ ...m, source: s })));
  const annex = (title: string, ...kids: Kids) => el("section", { cls: "story-annex" }, el("h2", {}, title), ...kids);
  const indexLine = (name: string, years: string, sections: Places["sections"]) => el("p", {}, `${name} `, years && el("small", {}, `(${years.trim()})`), " ", el("span", { cls: "story-ref" }, `· ${where(sections)}`));
  return [
    el("header", { cls: "story-head" }, el("h1", {}, story.title), el("p", { cls: "story-date" }, t("story.writtenOn", { date }))),
    story.intro.length ? el("p", {}, story.intro.join(" ")) : "",
    el("p", { cls: "story-method" }, story.method.join(" ")),
    ...story.chapters.map((c) => el("section", { cls: "story-chapter" }, !alone && el("h2", {}, c.title), ...c.sections.map((s) => sectionNode(s, options.portraits, idOf, numberOf)))),
    story.questions.length ? annex(t("story.questions"), ...story.questions.map((q) => el("p", {}, el("strong", {}, `${q.number ? `${q.number} · ` : ""}${q.name}`), ` — ${q.items.join(" ")}`))) : "",
    story.sources.length ? annex(t("story.sources"), ...story.sources.map((s) => sourceLine(s, s.number))) : "",
    story.history.length ? annex(t("story.history"), ...story.history.map((h) => el("p", { cls: "story-source" }, `${h.years} · ${h.title}`, h.source && el("span", { cls: "story-url" }, ` — ${h.source}`)))) : "",
    options.images && figures.length
      ? annex(
          t("story.images"),
          figures.length > MAX_IMAGES && el("p", { cls: "story-method" }, t("story.imagesCut", { n: MAX_IMAGES, total: figures.length })),
          ...figures.slice(0, MAX_IMAGES).map((m) => el("figure", {}, el("img", { media: m.id, alt: m.source.text }), el("figcaption", {}, `${m.source.number}. ${m.source.text}`))),
        )
      : "",
    options.index && !alone
      ? annex(
          t("story.peopleIndex"),
          el("div", { cls: "story-index" }, ...story.people.map((p) => indexLine(p.name, p.years, p.sections))),
          story.places.length > 0 && el("h2", {}, t("story.placesIndex")),
          story.places.length > 0 && el("div", { cls: "story-index" }, ...story.places.map((p) => indexLine(p.name, "", p.sections))),
        )
      : "",
  ].filter((n) => n !== "");
}

/** Empreinte courte d'un texte (deux FNV-1a de 32 bits). */
function hash(text: string): string {
  let [a, b] = [0x811c9dc5, 0x1b873593];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
const factsOf = (story: Story, s: StorySection) =>
  hash(
    JSON.stringify([
      s.name,
      s.years,
      s.portraitId,
      s.paragraphs.filter((p) => p.kind !== "context").map((p) => [p.kind, p.runs.map((r) => (typeof r === "string" ? r : "person" in r ? [r.person, r.text] : "source" in r ? ["§", story.sources.find((x) => x.number === r.source)?.id] : "°"))]),
    ]),
  );
/** Le navigateur change parfois les espaces en retouchant : elles ne comptent pas. */
const textHash = (section: StoryElement) => hash(storyText([section]).replace(/\s+/g, ""));

const sectionsOf = (nodes: StoryNode[]): StoryElement[] => nodes.flatMap((n) => (typeof n === "string" ? [] : n.section ? [n] : sectionsOf(n.kids ?? [])));
export const storyFacts = (story: Story, nodes: StoryNode[]): Facts => {
  const written = new Map(sectionsOf(nodes).map((s) => [s.section!, s]));
  return Object.fromEntries(story.chapters.flatMap((c) => c.sections).map((s) => [s.personId, [s.name, factsOf(story, s), textHash(written.get(s.personId)!)]]));
};

/** À la place de l'empreinte des faits : gardé alors que la personne n'est plus dans le récit. Si elle revient, son passage est comparé, pas ajouté une seconde fois. */
const KEPT = "";

export interface Change {
  personId: string;
  name: string;
  kind: "changed" | "added" | "removed";
  /** Le passage a été retouché : le remplacer perdrait ces retouches. */
  retouched: boolean;
}
/** Ce que l'arbre dit de différent. Un passage que l'utilisateur a retiré du récit n'est pas proposé. */
export function storyChanges(nodes: StoryNode[], facts: Facts, now: Story): Change[] {
  const written = new Map(sectionsOf(nodes).map((s) => [s.section!, s]));
  const today = now.chapters.flatMap((c) => c.sections);
  const ids = new Set(today.map((s) => s.personId));
  const retouched = (id: string) => textHash(written.get(id)!) !== facts[id]![2];
  return [
    ...today.flatMap((s): Change[] => {
      const known = facts[s.personId];
      // Récit d'avant la 0.48.1 : un passage gardé alors que la personne n'y était plus a perdu ses empreintes.
      if (!known) return [{ personId: s.personId, name: s.name, kind: written.has(s.personId) ? "changed" : "added", retouched: written.has(s.personId) }];
      if (!written.has(s.personId) || known[1] === factsOf(now, s)) return [];
      return [{ personId: s.personId, name: s.name, kind: "changed", retouched: retouched(s.personId) }];
    }),
    ...Object.entries(facts).flatMap(([id, f]): Change[] => (ids.has(id) || !written.has(id) || f[1] === KEPT ? [] : [{ personId: id, name: f[0], kind: "removed", retouched: retouched(id) }])),
  ];
}

/** Remplace, retire (`null`) ou garde chaque nœud, à toute profondeur. */
function mapNodes(nodes: StoryNode[], work: (n: StoryElement) => StoryNode[] | null): StoryNode[] {
  return nodes.flatMap((n) => {
    if (typeof n === "string") return [n];
    const done = work(n);
    if (done) return done;
    return n.kids ? [{ ...n, kids: mapNodes(n.kids, work) }] : [n];
  });
}
const hasSection = (n: StoryElement, id: string): boolean => n.section === id || (n.kids ?? []).some((k) => typeof k !== "string" && hasSection(k, id));

interface Written {
  nodes: StoryNode[];
  facts: Facts;
}
/** Garder son texte : l'arbre d'aujourd'hui devient la référence, et la différence n'est plus signalée. */
export function keepMine({ nodes, facts }: Written, change: Change, now: Story): Written {
  const next = { ...facts };
  const section = now.chapters.flatMap((c) => c.sections).find((s) => s.personId === change.personId);
  if (section) next[change.personId] = [section.name, factsOf(now, section), facts[change.personId]?.[2] ?? ""];
  else {
    const [name, , text] = facts[change.personId]!;
    next[change.personId] = [name, KEPT, text];
  }
  return { nodes, facts: next };
}

/** Prendre le texte d'aujourd'hui pour une personne ; ses sources gardent les numéros du récit, les nouvelles s'ajoutent à la fin. */
export function takeNew({ nodes, facts }: Written, change: Change, now: Story, options: Record<Option, boolean>): Written {
  const id = change.personId;
  if (change.kind === "removed") {
    const next = { ...facts };
    delete next[id];
    return { nodes: mapNodes(nodes, (n) => (n.section === id ? [] : null)), facts: next };
  }
  const chapter = now.chapters.find((c) => c.sections.some((s) => s.personId === id))!;
  const at = chapter.sections.findIndex((s) => s.personId === id);
  const section = chapter.sections[at]!;

  const numbers = new Map<string, number>();
  const read = (list: StoryNode[]) => {
    for (const n of list) {
      if (typeof n === "string") continue;
      const number = n.tag === "p" && n.cite ? Number.parseInt(storyText([n]), 10) : Number.NaN;
      if (number > 0) numbers.set(n.cite!, number);
      read(n.kids ?? []);
    }
  };
  read(nodes);
  const added: StoryElement[] = [];
  let last = Math.max(0, ...numbers.values());
  const numberOf = (source: string) => {
    if (!numbers.has(source)) {
      numbers.set(source, ++last);
      const found = now.sources.find((s) => s.id === source);
      if (found) added.push(sourceLine(found, last));
    }
    return numbers.get(source)!;
  };
  const fresh = sectionNode(section, options.portraits, (n) => now.sources.find((s) => s.number === n)?.id ?? String(n), numberOf);

  let next = nodes;
  if (change.kind === "changed") next = mapNodes(nodes, (n) => (n.section === id ? [fresh] : null));
  else {
    // À côté de sa voisine de chapitre ; sinon un nouveau chapitre, après celui qui précède.
    const inText = (personId: string) => nodes.some((n) => typeof n !== "string" && hasSection(n, personId));
    const before = chapter.sections.slice(0, at).findLast((s) => inText(s.personId));
    const after = chapter.sections.slice(at + 1).find((s) => inText(s.personId));
    if (before) next = mapNodes(nodes, (n) => (n.section === before.personId ? [n, fresh] : null));
    else if (after) next = mapNodes(nodes, (n) => (n.section === after.personId ? [fresh, n] : null));
    else {
      const previous = now.chapters.slice(0, now.chapters.indexOf(chapter)).flatMap((c) => c.sections).findLast((s) => inText(s.personId));
      const own = el("section", { cls: "story-chapter" }, el("h2", {}, chapter.title), fresh);
      const isChapter = (n: StoryNode) => typeof n !== "string" && n.cls === "story-chapter";
      const place = previous ? nodes.findIndex((n) => typeof n !== "string" && hasSection(n, previous.personId)) : nodes.findIndex(isChapter) - 1;
      const index = place >= 0 ? place + 1 : nodes.length;
      next = [...nodes.slice(0, index), own, ...nodes.slice(index)];
    }
  }
  if (added.length) {
    const isLine = (n: StoryNode) => typeof n !== "string" && n.tag === "p" && Boolean(n.cite);
    const list = next.findLastIndex((n) => typeof n !== "string" && (n.kids ?? []).some(isLine));
    if (list < 0) next = [...next, el("section", { cls: "story-annex" }, el("h2", {}, t("story.sources")), ...added)];
    else {
      const annex = next[list] as StoryElement;
      const end = annex.kids!.findLastIndex(isLine) + 1;
      next = next.with(list, { ...annex, kids: [...annex.kids!.slice(0, end), ...added, ...annex.kids!.slice(end)] });
    }
  }
  return { nodes: next, facts: { ...facts, [id]: [section.name, factsOf(now, section), textHash(fresh)] } };
}
