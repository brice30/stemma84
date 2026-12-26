/**
 * Lecture de GEDCOM 7.0.
 *
 * Plutôt que deux imports, un fichier 7.0 est ramené à la forme 5.5.1 que lit
 * import.ts (arbre de balises), puis importé par le même code. Ce que 5.5.1 ne
 * connaît pas garde son contenu sous une balise à soulignement (_UID, _NO,
 * _ASSO…) : l'import la garde, et l'export en 7.0 lui rend son nom
 * (v7-write.ts). Voir docs/gedcom.md.
 *
 * inlineMedia sert aux deux versions : les images décrites à part (« 0 @O1@
 * OBJE ») sont recopiées à l'endroit qui les cite.
 */
import { child, childValue, pointer, type GedcomNode } from "./parse.ts";
import { extensionOfMime, ROLE_WORDS } from "./v7-common.ts";

/** Le fichier s'annonce-t-il en version 7 ? (en-tête HEAD.GEDC.VERS) */
export function isGedcom7(text: string): boolean {
  const head = text.slice(0, 100_000).split(/[\r\n]+0\s/)[0]!;
  const gedc = /(?:^|[\r\n])\s*1 GEDC\b[^\r\n]*((?:[\r\n]+\s*[2-9] [^\r\n]*)*)/.exec(head);
  return gedc !== null && /[\r\n]\s*2 VERS 7/.test(gedc[1]!);
}

const node = (tag: string, value: string, line: number, children: GedcomNode[] = []): GedcomNode => ({ level: 1, tag, value, children, line });
const isVoid = (value: string) => value.trim() === "@VOID@";

/** Balises de 7.0 absentes de 5.5.1 : gardées avec un soulignement devant. */
const ONLY_IN_7 = new Set(["UID", "EXID", "NO", "SDATE", "PHRASE", "TRAN", "MIME", "CROP", "INIL"]);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Une note mise en forme (text/html) en texte simple : paragraphes et retours à la ligne gardés. */
export function plainText(html: string): string {
  return html
    .replace(/\s*\n\s*/g, " ")
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\s*\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, "\n")
    .replace(/<\/?[a-z][^<>]*>/gi, "")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec?: string, hex?: string, name?: string) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? all;
      const code = dec ? Number(dec) : Number.parseInt(hex!, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** « FRENCH_R 13 FRIM 2 » -> « @#DFRENCH R@ 13 FRIM 2 » ; « 44 BCE » -> « 44 B.C. ». */
export function dateFrom7(value: string): string {
  return value
    .replace(/\bGREGORIAN\s+/g, "")
    .replace(/\bFRENCH_R\b/g, "@#DFRENCH R@")
    .replace(/\bJULIAN\b/g, "@#DJULIAN@")
    .replace(/\bHEBREW\b/g, "@#DHEBREW@")
    .replace(/\s+BCE\b/g, " B.C.")
    .trim();
}

/** « > 25y 3m » -> « >25y 3m » ; les semaines sont comptées en jours, comme dans la fiche. */
function ageFrom7(value: string): string {
  const m = /^([<>])?\s*(.*)$/.exec(value.trim())!;
  const parts = m[2]!.split(/\s+/).filter(Boolean);
  const weeks = parts.find((p) => /^\d+w$/.test(p));
  if (!weeks) return `${m[1] ?? ""}${parts.join(" ")}`;
  const days = Number.parseInt(weeks, 10) * 7 + Number.parseInt(parts.find((p) => /^\d+d$/.test(p)) ?? "0", 10);
  return `${m[1] ?? ""}${[...parts.filter((p) => /^\d+[ym]$/.test(p)), `${days}d`].join(" ")}`;
}

/** Balises et valeurs renommées par l'en-tête (HEAD.SCHMA.TAG), quand elles désignent un terme de la norme. */
function aliases(head: GedcomNode | undefined): { tags: Map<string, string>; values: Map<string, string> } {
  const tags = new Map<string, string>();
  const values = new Map<string, string>();
  for (const t of child(head, "SCHMA")?.children.filter((c) => c.tag === "TAG") ?? []) {
    const m = /^(_[A-Z0-9_]+)\s+https?:\/\/gedcom\.io\/terms\/v7\/([\w-]+)$/.exec(t.value.trim());
    if (!m || tags.has(m[1]!)) continue;
    const value = /^(?:enum|month|cal)-(?:ADOP-|INDI-)?(.+)$/.exec(m[2]!);
    if (value) values.set(m[1]!, value[1]!);
    else tags.set(m[1]!, m[2]!.replace(/-exact$/, "").split("-").pop()!);
  }
  return { tags, values };
}

/** Les balises d'un fichier 7.0 sous la forme 5.5.1 que lit import.ts. */
export function fromGedcom7(records: GedcomNode[]): GedcomNode[] {
  const { tags, values } = aliases(records.find((r) => r.tag === "HEAD"));
  const rename = (n: GedcomNode): GedcomNode => ({
    ...n,
    tag: tags.get(n.tag) ?? n.tag,
    value: values.size && !["NOTE", "SNOTE", "TEXT"].includes(n.tag) ? n.value.replace(/_[A-Z0-9_]+/g, (w) => values.get(w) ?? w) : n.value,
    children: n.children.map(rename),
  });
  const renamed = tags.size || values.size ? records.map((r) => (r.tag === "HEAD" ? r : rename(r))) : records;
  const shared = new Map(renamed.filter((r) => r.tag === "SNOTE" && r.xref).map((r) => [r.xref!, r]));

  /** Une note : le texte simple, ses traductions à la suite, et ses sources (rendues à part). */
  const note = (n: GedcomNode, line: number): { note: GedcomNode; sources: GedcomNode[] } => {
    const text = (x: GedcomNode) => (/^text\/html/i.test(childValue(x, "MIME") ?? "") ? plainText(x.value) : x.value);
    const translations = n.children.filter((c) => c.tag === "TRAN" && c.value.trim()).map((c) => {
      const lang = childValue(c, "LANG");
      return `${lang ? `[${lang}] ` : ""}${text(c)}`;
    });
    // Une traduction qui n'est que la même note dans un autre format n'est pas répétée.
    const main = text(n);
    const more = translations.filter((x) => x.replace(/^\[[^\]]+\] /, "").trim() !== main.trim());
    return { note: node("NOTE", [main, ...more].join("\n\n"), line), sources: n.children.filter((c) => c.tag === "SOUR") };
  };

  const convert = (n: GedcomNode, parent: GedcomNode): GedcomNode[] => {
    const kids = (list = n.children) => list.flatMap((c) => convert(c, n));
    const phrase = childValue(n, "PHRASE")?.replace(/\s*\n\s*/g, " ").trim();
    switch (n.tag) {
      case "NOTE":
      case "SNOTE": {
        const target = n.tag === "SNOTE" ? shared.get(pointer(n.value) ?? "") : n;
        if (!target) return [];
        const read = note(target, n.line);
        // Les sources d'une note n'ont pas de place en 5.5.1 : elles vont à ce que la note commente.
        const lifted = parent.level === 0 && (parent.tag === "INDI" || parent.tag === "FAM") ? read.sources.flatMap((s) => convert(s, parent)) : [];
        return [read.note, ...lifted];
      }
      case "DATE": {
        const value = dateFrom7(n.value);
        // Une date sans valeur mais décrite : la description, gardée telle quelle.
        if (!value && phrase) return [{ ...n, value: phrase, children: kids(n.children.filter((c) => c.tag !== "PHRASE")) }];
        return [{ ...n, value, children: kids() }];
      }
      case "AGE": {
        const value = ageFrom7(n.value);
        if (!phrase) return [{ ...n, value }];
        if (!value || /^(STILLBORN|INFANT|CHILD)$/.test(phrase)) return [{ ...n, value: phrase, children: [] }];
        return [{ ...n, value, children: [] }, ...(parent.tag === "HUSB" || parent.tag === "WIFE" ? [] : [node("NOTE", `Âge dans l'acte : ${phrase}`, n.line)])];
      }
      case "RESN": {
        const list = n.value.toLowerCase();
        return [{ ...n, value: list.includes("confidential") ? "confidential" : list.includes("privacy") ? "privacy" : list }];
      }
      case "TYPE":
        // Le type d'un nom est une liste : en toutes lettres pour « autre ».
        if (parent.tag === "NAME") return [{ ...n, value: n.value.toUpperCase() === "OTHER" && phrase ? phrase : n.value.toLowerCase(), children: [] }];
        break;
      case "PEDI":
        return [{ ...n, value: n.value.toLowerCase(), children: [] }];
      case "FAMS":
      case "FAMC":
        if (isVoid(n.value)) return [];
        break;
      case "HUSB":
      case "WIFE":
      case "CHIL":
        if (parent.level === 0) {
          const role = n.tag === "HUSB" ? "Époux" : n.tag === "WIFE" ? "Épouse" : "Enfant";
          const text = phrase ? [node("NOTE", `${role} : ${phrase}`, n.line)] : [];
          return isVoid(n.value) ? text : [{ ...n, children: [] }, ...text];
        }
        break;
      case "ASSO": {
        const role = childValue(n, "ROLE")?.toUpperCase() ?? "OTHER";
        const rolePhrase = childValue(child(n, "ROLE"), "PHRASE");
        if (isVoid(n.value)) {
          // Une personne qui n'est pas dans l'arbre : écrite en clair dans la note.
          const comments = n.children.flatMap((c) => (c.tag === "NOTE" || c.tag === "SNOTE" ? convert(c, n) : [])).map((c) => c.value);
          const text = [`${rolePhrase ?? ROLE_WORDS[role] ?? "Personne citée"} : ${phrase ?? "?"}`, ...comments].join("\n");
          return phrase || comments.length ? [node("NOTE", text, n.line)] : [];
        }
        return [{ ...n, tag: "_ASSO", children: kids() }];
      }
      case "OBJE":
        if (isVoid(n.value)) return [];
        break;
      case "FILE": {
        // Chemin écrit comme une adresse (« Acte%20n%C2%B01.jpg ») : rendu lisible pour un fichier local.
        let value = n.value;
        if (!/^[a-z][a-z0-9+.-]+:/i.test(value)) {
          try {
            value = decodeURIComponent(value);
          } catch {
            // Un « % » qui n'en est pas un : chemin gardé tel quel.
          }
        }
        return [{ ...n, value, children: kids() }];
      }
      case "FORM":
        if (parent.tag === "FILE") {
          const medium = child(n, "MEDI")?.value.toLowerCase();
          return [{ ...n, value: extensionOfMime(n.value) ?? n.value, children: medium ? [node("TYPE", medium, n.line)] : [] }];
        }
        break;
      case "SOUR":
        if (parent.tag !== "HEAD") {
          // Le passage cité se lit dans la note de la citation.
          const quoted = (child(n, "DATA")?.children ?? []).filter((c) => c.tag === "TEXT" && c.value.trim()).map((c) => ({ ...note(c, c.line).note }));
          const page = childValue(n, "PAGE");
          if (!isVoid(n.value)) return [{ ...n, children: [...kids(), ...quoted] }];
          // Source sans fiche (@VOID@) : décrite par sa page ou par le texte cité, sinon rien à garder.
          const title = page ?? quoted[0]?.value.split("\n")[0];
          return title ? [{ ...n, value: title, children: [...kids(n.children.filter((c) => c.tag !== "PAGE")), ...quoted] }] : [];
        }
        break;
      case "TEXT":
        return [{ ...n, value: note(n, n.line).note.value, children: [] }];
      case "REPO":
        return [{ ...n, value: isVoid(n.value) ? "" : n.value, children: kids() }];
      case "MEDI":
        return [{ ...n, value: phrase && n.value.toUpperCase() === "OTHER" ? phrase : n.value.toLowerCase(), children: [] }];
      case "CREA":
        return [{ ...n, tag: "_CREA", children: kids() }];
    }
    if (isVoid(n.value)) return [];
    // Écrit par Stemma84 (v7-write.ts) : une balise d'origine sans équivalent en 7.0, et les siennes propres.
    if (n.tag.startsWith("_ORIG_")) return [{ ...n, tag: n.tag.slice(6), children: kids() }];
    if (n.tag === "_STEMMA") return [{ ...n, children: n.children.map((c) => ({ ...c, tag: c.tag.replace(/^_/, "") })) }];
    return [{ ...n, tag: ONLY_IN_7.has(n.tag) ? `_${n.tag}` : n.tag, children: kids() }];
  };

  return renamed
    .filter((r) => r.tag !== "SNOTE")
    .map((r) => (r.tag === "HEAD" ? r : { ...r, children: r.children.flatMap((c) => convert(c, r)) }));
}

/**
 * Remplace chaque lien vers une image décrite à part (« 1 OBJE @O1@ ») par
 * l'image elle-même, une par fichier. Les fiches d'images citées disparaissent
 * de la liste ; celles que rien ne cite restent (l'import les signale).
 */
export function inlineMedia(records: GedcomNode[]): GedcomNode[] {
  const media = new Map(records.filter((r) => r.tag === "OBJE" && r.xref).map((r) => [r.xref!, r]));
  if (media.size === 0) return records;
  const used = new Set<string>();
  const visit = (n: GedcomNode): GedcomNode => ({ ...n, children: n.children.flatMap(expand) });
  const expand = (n: GedcomNode): GedcomNode[] => {
    const id = n.tag === "OBJE" ? pointer(n.value) : undefined;
    const record = id ? media.get(id) : undefined;
    if (!record) return [visit(n)];
    used.add(id!);
    const files = record.children.filter((c) => c.tag === "FILE");
    return files.map((file) => {
      const title = childValue(n, "TITL") ?? childValue(file, "TITL") ?? childValue(record, "TITL");
      // 5.5.1 met FORM sous FILE, 5.5 le mettait à côté.
      const form = child(file, "FORM") ?? child(record, "FORM");
      return {
        ...n,
        value: "",
        children: [
          { ...file, children: form ? [form] : [] },
          ...(title ? [node("TITL", title, n.line)] : []),
          ...n.children.filter((c) => c.tag !== "TITL"),
          ...record.children.filter((c) => c.tag === "NOTE" || c.tag === "_PRIM"),
        ],
      };
    });
  };
  const out = records.map((r) => (r.tag === "OBJE" ? r : visit(r)));
  return out.filter((r) => !(r.tag === "OBJE" && r.xref && used.has(r.xref)));
}
