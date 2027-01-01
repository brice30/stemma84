/**
 * Écriture en GEDCOM 7.0.
 *
 * export.ts écrit l'arbre une seule fois, à la façon 5.5.1 ; cette fonction en
 * fait un fichier 7.0 en suivant les tables de la norme (v7-schema.ts) :
 *   - une valeur est réécrite sous la forme demandée (listes en majuscules,
 *     calendriers, âges, chemins…) ; ce qui ne se traduit pas va dans PHRASE
 *     quand la norme le prévoit ;
 *   - une balise de la norme placée où elle n'est pas prévue (la date d'une
 *     source) prend un soulignement et est déclarée dans l'en-tête (SCHMA), avec
 *     l'adresse du terme qu'elle reprend : tout logiciel peut la relire ;
 *   - ce qui n'existe pas en 7.0 est gardé sous « _ORIG_… ».
 * Le résultat est donc valide par construction, même avec des balises gardées
 * d'un ancien import. v7-read.ts fait le chemin inverse. Voir docs/gedcom.md.
 */
import { parseAgeInput, readAge } from "../ages.ts";
import type { GedcomNode } from "./parse.ts";
import { child, childValue, pointer } from "./parse.ts";
import { V7_CHILDREN, V7_ENUMS, V7_STRUCTURES } from "./v7-schema.ts";
import { mimeOfExtension } from "./v7-common.ts";

const TERMS = "https://gedcom.io/terms/v7/";
/** Page qui décrit les balises propres à Stemma84 et celles de Heredis qu'il écrit. */
const OWN_TERMS = "https://github.com/brice30/stemma84/blob/main/docs/gedcom.md#";
const OWN_TAGS = new Set(["_STEMMA", "_RECH", "_FNA", "_UST", "_FIL", "_ETI", "_SUBMAP", "_QUAL", "_EVID", "_CLS", "_ULS", "_PRIM", "_LOC"]);

interface Structure {
  payload: string;
  children: Map<string, { structure: string; count: string }>;
  values: string[];
}

const structures = new Map<string, Structure>();
/** Règle d'une structure de la norme (mise en mémoire au premier usage). */
function structure(name: string): Structure | undefined {
  const known = structures.get(name);
  if (known || !V7_STRUCTURES[name]) return known;
  const [payload = "none", set = "", values = ""] = V7_STRUCTURES[name]!.split("|");
  const children = new Map<string, { structure: string; count: string }>();
  for (const item of set ? V7_CHILDREN[Number(set)]!.split(" ") : []) {
    const m = /^(\w+)(?::([\w-]+))?([?!*+])$/.exec(item)!;
    children.set(m[1]!, { structure: m[2] ?? m[1]!, count: m[3]! });
  }
  const out = { payload, children, values: values ? V7_ENUMS[values]!.split(" ") : [] };
  structures.set(name, out);
  return out;
}

const MONTHS: Record<string, string[]> = {
  "": ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"],
  FRENCH_R: ["VEND", "BRUM", "FRIM", "NIVO", "PLUV", "VENT", "GERM", "FLOR", "PRAI", "MESS", "THER", "FRUC", "COMP"],
  HEBREW: ["TSH", "CSH", "KSL", "TVT", "SHV", "ADR", "ADS", "NSN", "IYR", "SVN", "TMZ", "AAV", "ELL"],
};

/** Une date de la base (écrite à la façon 5.5.1) en 7.0 ; ce qui ne se traduit pas va dans la phrase. */
export function dateTo7(input: string): { value: string; phrase?: string } {
  const text = input.trim().replace(/\s+/g, " ");
  if (!text) return { value: "" };
  const interpreted = /^INT (.+?) ?\((.*)\)$/i.exec(text);
  if (interpreted) {
    const inner = dateTo7(interpreted[1]!);
    return inner.value ? { value: inner.value, phrase: interpreted[2] } : { value: "", phrase: text };
  }
  const alone = /^\((.*)\)$/.exec(text);
  if (alone) return { value: "", phrase: alone[1] };

  let calendar = "";
  let dual = false;
  let t = text
    .toUpperCase()
    .replace(/@#DGREGORIAN@ ?/g, "")
    .replace(/@#DFRENCH R@/g, "FRENCH_R")
    .replace(/@#DJULIAN@/g, "JULIAN")
    .replace(/@#DHEBREW@/g, "HEBREW");
  // « @#DFRENCH R@ ABT FRIM 2 » : le calendrier se place devant la date, pas devant ABT.
  t = t.replace(/^(FRENCH_R|JULIAN|HEBREW) (ABT|CAL|EST|BEF|AFT|BET|FROM|TO) /, "$2 $1 ");
  const simple = (s: string): string | null => {
    const m = /^(?:(FRENCH_R|JULIAN|HEBREW) )?(?:(?:(\d{1,2}) )?([A-Z]{3,4}) )?(\d{1,4})(\/\d{2,4})?( B\.? ?C\.?E?\.?)?$/.exec(s.trim());
    if (!m) return null;
    // « BET @#DFRENCH R@ 2 AND 3 » : le calendrier républicain écrit une fois vaut pour les deux années, comme à la lecture.
    calendar = m[1] ?? (calendar === "FRENCH_R" && Number(m[4]) <= 14 ? calendar : "");
    const months = MONTHS[calendar] ?? MONTHS[""]!;
    if (m[3] && !months.includes(m[3])) return null;
    if (m[5]) dual = true;
    if (m[6] && calendar && calendar !== "JULIAN") return null;
    return [calendar, m[2] && String(Number(m[2])), m[3], String(Number(m[4])), m[6] && "BCE"].filter(Boolean).join(" ");
  };
  const forms: [RegExp, string][] = [
    [/^BET (.+) AND (.+)$/, "BET $1 AND $2"],
    [/^FROM (.+) TO (.+)$/, "FROM $1 TO $2"],
    [/^(?=(?:ABT|CAL|EST|BEF|AFT|FROM|TO) )(\w+) (.+)$/, "$0 $1"],
    [/^(.+)$/, "$1"],
  ];
  for (const [pattern, shape] of forms) {
    const m = pattern.exec(t);
    if (!m) continue;
    const parts = shape.startsWith("$0") ? [simple(m[2]!)] : m.slice(1).map(simple);
    if (parts.some((p) => p === null)) return { value: "", phrase: text };
    const value = shape.startsWith("$0") ? `${m[1]} ${parts[0]}` : shape.replace(/\$(\d)/g, (_, i: string) => parts[Number(i) - 1]!);
    // Année double (« 1699/00 ») : 7.0 ne connaît que la première, l'écriture d'origine est gardée.
    return dual ? { value, phrase: text } : { value };
  }
  return { value: "", phrase: text };
}

const KEYWORD_AGES: Record<string, string> = { STILLBORN: "0y", INFANT: "< 1y", CHILD: "< 8y" };

/** Un âge de la fiche en 7.0 ; ce qui ne se compte pas (« majeur ») va dans la phrase. */
export function ageTo7(input: string): { value: string; phrase?: string } {
  const stored = parseAgeInput(input);
  if (KEYWORD_AGES[stored]) return { value: KEYWORD_AGES[stored]!, phrase: stored };
  const age = readAge(stored);
  if (!age) return { value: "", phrase: input.trim() };
  const parts = stored.toLowerCase().match(/\d+[ymd]/g)!.join(" ");
  return { value: age.prefix === "<" || age.prefix === ">" ? `${age.prefix} ${parts}` : parts };
}

/** Un chemin de fichier en adresse : « Acte n°1.jpg » -> « Acte%20n%C2%B01.jpg », « C:\x.jpg » -> « file:///C:/x.jpg ». */
export function fileTo7(path: string): string {
  if (/^[a-z][a-z0-9+.-]+:/i.test(path)) return path.replace(/\s/g, "%20");
  const segments = path.replace(/\\/g, "/").split("/");
  const encoded = segments.map((x, i) => (i === 0 && /^[A-Za-z]:$/.test(x) ? x : encodeURIComponent(x))).join("/");
  return /^[A-Za-z]:\//.test(encoded) ? `file:///${encoded}` : encoded.startsWith("/") ? `file://${encoded}` : encoded;
}

/** « Jean /DUPONT/ » : au plus un nom entre deux barres. */
function nameTo7(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  const first = text.indexOf("/");
  if (first < 0) return text || "//";
  const last = text.lastIndexOf("/");
  if (last === first) return `${text}/`;
  return `${text.slice(0, first)}/${text.slice(first + 1, last).replace(/\//g, "-")}/${text.slice(last + 1)}`;
}

interface Out {
  tag: string;
  value: string;
  /** La valeur est un renvoi vers une fiche, à ne pas confondre avec un texte. */
  link?: boolean;
  xref?: string;
  children: Out[];
}
const out = (tag: string, value = "", children: Out[] = []): Out => ({ tag, value, children });

/** Balises gardées avec un soulignement par la lecture, à qui 7.0 rend leur nom. */
const RESTORED = new Set(["UID", "EXID", "NO", "SDATE", "PHRASE", "TRAN", "MIME", "CROP", "INIL", "CREA", "ASSO"]);

/** Rôle d'une personne associée écrit en toutes lettres (RELA de 5.5.1). */
function withRole(n: GedcomNode): GedcomNode {
  const rela = childValue(n, "RELA");
  if (child(n, "ROLE") || !rela) return n;
  return { ...n, children: [...n.children.filter((c) => c.tag !== "RELA"), { ...child(n, "RELA")!, tag: "ROLE" }] };
}

export function toGedcom7(records: GedcomNode[]): string {
  const recordTags = new Map(records.filter((r) => r.xref).map((r) => [r.xref!, r.tag]));
  const extensionTags = new Set<string>();
  const collect = (n: GedcomNode): void => {
    if (n.tag.startsWith("_")) extensionTags.add(n.tag);
    n.children.forEach(collect);
  };
  records.forEach(collect);
  const schema = new Map<string, string>();
  /** Nom donné à une balise de la norme hors de sa place. */
  const relocated = (tag: string): string => {
    const name = extensionTags.has(`_${tag}`) && !RESTORED.has(tag) ? `_STD_${tag}` : `_${tag}`;
    schema.set(name, `${TERMS}${tag}`);
    return name;
  };
  const media = new Map<string, Out>();

  /** Valeur d'une structure de la norme ; null : impossible à écrire sous cette forme. */
  const payload = (rule: Structure, value: string): { value: string; phrase?: string; note?: string; link?: boolean } | null => {
    const phrased = rule.children.has("PHRASE");
    const text = value.trim();
    switch (rule.payload) {
      case "text":
        return { value };
      case "none":
        return { value: "" };
      case "yes":
        return text === "" || text === "Y" ? { value: text } : { value: "Y", note: value };
      case "date": {
        return dateTo7(value);
      }
      case "day": {
        const d = dateTo7(value);
        return /^\d+ [A-Z]{3} \d+$/.test(d.value) && !d.phrase ? { value: d.value } : null;
      }
      case "period": {
        const d = dateTo7(value);
        if (/^(FROM|TO) /.test(d.value)) return d;
        const range = /^BET (.+) AND (.+)$/.exec(d.value);
        return range ? { value: `FROM ${range[1]} TO ${range[2]}`, phrase: text } : { value: "", phrase: text };
      }
      case "age":
        return ageTo7(value);
      case "enum": {
        const code = text.toUpperCase().replace(/[\s-]+/g, "_");
        if (rule.values.includes(code)) return { value: code };
        return rule.values.includes("OTHER") && phrased ? { value: "OTHER", phrase: text } : null;
      }
      case "enums": {
        const codes = text.toUpperCase().split(",").map((x) => x.trim()).filter((x) => rule.values.includes(x));
        return codes.length ? { value: codes.join(", ") } : null;
      }
      case "integer":
        return /^\d+$/.test(text) ? { value: text } : null;
      case "file":
        return text ? { value: fileTo7(text) } : null;
      case "media":
        return { value: /^[\w.+-]+\/[\w.+-]+/.test(text) ? text : (mimeOfExtension(text) ?? "application/octet-stream") };
      case "name":
        return { value: nameTo7(value) };
      case "language":
        return /^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/.test(text) ? { value: text } : null;
      case "uri":
        return /^\S+$/.test(text) ? { value: text } : null;
      case "time":
        return /^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?Z?$/.test(text) ? { value: text } : null;
      case "latitude":
      case "longitude": {
        const m = /^([NSEW])(\d+(?:\.\d+)?)$/.exec(text);
        const lat = rule.payload === "latitude";
        return m && (lat ? "NS" : "EW").includes(m[1]!) && Number(m[2]) <= (lat ? 90 : 180) ? { value: text } : null;
      }
      default: {
        // « @INDI » : renvoi vers une fiche de ce type.
        const id = pointer(text);
        if (id && recordTags.get(id) === rule.payload.slice(1)) return { value: `@${id}@`, link: true };
        return id || !text ? { value: "@VOID@", link: true } : null;
      }
    }
  };

  /** Fiche de l'image (une par fichier), et le lien qui la remplace. */
  const mediaLink = (n: GedcomNode): Out | null => {
    const files = n.children.filter((c) => c.tag === "FILE" && c.value.trim());
    if (files.length === 0) return null;
    const key = files.map((f) => f.value).join("\n");
    let record = media.get(key);
    if (!record) {
      const title = childValue(n, "TITL");
      const fileNodes = files.map((f): GedcomNode => {
        const form = child(f, "FORM") ?? child(n, "FORM");
        const extension = /\.(\w+)$/.exec(f.value)?.[1] ?? "";
        const medium = childValue(form, "TYPE") ?? childValue(form, "MEDI");
        const formNode: GedcomNode = { ...n, tag: "FORM", value: form?.value || extension, children: medium ? [{ ...n, tag: "MEDI", value: medium, children: [] }] : [] };
        return { ...f, children: [formNode, ...(title ? [{ ...n, tag: "TITL", value: title, children: [] }] : [])] };
      });
      const notes = n.children.filter((c) => c.tag === "NOTE" && !pointer(c.value));
      record = { ...out("OBJE", "", convertAll([...fileNodes, ...notes], "record-OBJE")), xref: `O${media.size + 1}` };
      media.set(key, record);
    }
    const rest = n.children.filter((c) => !["FILE", "FORM", "TITL", "NOTE"].includes(c.tag));
    return { tag: "OBJE", value: `@${record.xref}@`, link: true, children: convertAll(rest, "OBJE") };
  };

  /** Une structure de la norme, sous le nom `tag` ; null si elle ne peut pas s'écrire. */
  const typed = (n: GedcomNode, tag: string, name: string): Out | null => {
    const rule = structure(name)!;
    if (n.tag === "OBJE" && rule.payload === "@OBJE") {
      const link = mediaLink(n);
      return link && { ...link, tag };
    }
    const p = payload(rule, n.value);
    let source = n;
    if (!p) {
      // Source écrite sur place : 7.0 veut une fiche, ou « @VOID@ » et une description.
      if (rule.payload !== "@SOUR") return null;
      source = { ...n, children: [...n.children.filter((c) => c.tag !== "PAGE"), { ...n, tag: "PAGE", value: [n.value.trim(), childValue(n, "PAGE")].filter(Boolean).join(", "), children: [] }] };
    }
    const converted: Out = { tag, value: p?.value ?? "@VOID@", children: convertAll(source.children, name) };
    if (p?.link || !p) converted.link = true;
    if (p?.phrase) {
      const phrase = converted.children.find((c) => c.tag === "PHRASE");
      if (!phrase) converted.children.unshift(out("PHRASE", p.phrase));
      else if (!phrase.value.includes(p.phrase)) phrase.value = `${p.phrase} ; ${phrase.value}`;
    }
    if (p?.note) converted.children.push(out("NOTE", p.note));
    // Un renvoi vers rien, sans rien de plus à dire, ne sert à rien.
    if (converted.link && converted.value === "@VOID@" && converted.children.length === 0) return out("");
    for (const [childTag, c] of rule.children) {
      if (!"!+".includes(c.count) || converted.children.some((x) => x.tag === childTag)) continue;
      if (childTag === "TYPE") converted.children.unshift(out("TYPE"));
      else if (childTag === "FORM") converted.children.unshift(out("FORM", "application/octet-stream"));
      else if (childTag === "ROLE") converted.children.unshift(out("ROLE", "OTHER"));
      else if (childTag === "NAME") converted.children.unshift(out("NAME", "?"));
      else return null;
    }
    return converted;
  };

  const extension = (n: GedcomNode, tag: string): Out => {
    if (OWN_TAGS.has(tag)) schema.set(tag, `${OWN_TERMS}${tag.toLowerCase()}`);
    const id = pointer(n.value);
    return { tag, value: n.value, link: id !== undefined && recordTags.has(id), children: convertAll(n.children, null, tag) };
  };

  /** Les sous-balises d'une structure (`parent`), ou d'une balise hors norme (null). */
  const convertAll = (nodes: GedcomNode[], parent: string | null, extensionParent = ""): Out[] => {
    const rule = parent ? structure(parent) : undefined;
    const counts = new Map<string, number>();
    const result: Out[] = [];
    for (const raw of nodes) {
      const bare = raw.tag.replace(/^_/, "");
      let n = RESTORED.has(bare) && (rule?.children.has(bare) ?? false) ? { ...raw, tag: bare } : raw;
      if (n.tag === "ASSO") n = withRole(n);
      // Renvoi vers une note à part, gardé d'un ancien import : la note n'est plus là.
      if (n.tag === "NOTE" && pointer(n.value)) continue;
      if (n.tag.startsWith("_")) {
        result.push(extension(n, n.tag));
        continue;
      }
      const allowed = rule?.children.get(n.tag);
      const free = allowed && ("*+".includes(allowed.count) || !counts.get(n.tag));
      let converted: Out | null = null;
      if (allowed && free) converted = typed(n, n.tag, allowed.structure);
      else if (structure(n.tag)) {
        converted = typed(n, rule ? relocated(n.tag) : n.tag, n.tag);
      } else if (extensionParent === "_STEMMA") converted = extension(n, `_${n.tag}`);
      if (converted?.tag === "") continue;
      if (converted) {
        counts.set(converted.tag, (counts.get(converted.tag) ?? 0) + 1);
        result.push(converted);
      } else result.push(extension(n, `_ORIG_${n.tag}`));
    }
    return result;
  };

  /** La transcription d'une source est directement sous elle, et non sous DATA. */
  const liftText = (n: GedcomNode): GedcomNode => {
    if (n.tag !== "SOUR") return n;
    const children = n.children.flatMap((c) => {
      if (c.tag !== "DATA") return [c];
      const rest = c.children.filter((x) => x.tag !== "TEXT");
      return [...c.children.filter((x) => x.tag === "TEXT"), ...(rest.length ? [{ ...c, children: rest }] : [])];
    });
    return { ...n, children };
  };

  const converted = records
    .filter((r) => r.tag !== "HEAD" && r.tag !== "TRLR" && structure(`record-${r.tag}`))
    .map((r): Out => ({ ...out(r.tag, "", convertAll(liftText(r).children, `record-${r.tag}`)), xref: r.xref }));
  // Fiches de lieu (images d'un lieu) : une extension, gardée à part.
  for (const r of records.filter((r) => r.tag === "_LOC")) converted.push({ ...extension(r, "_LOC"), link: false, xref: r.xref });
  const head = records.find((r) => r.tag === "HEAD");
  const header = convertAll((head?.children ?? []).filter((c) => !["GEDC", "CHAR", "SCHMA", "DEST", "FILE"].includes(c.tag)), "HEAD");
  header.unshift(out("GEDC", "", [out("VERS", "7.0")]));
  if (schema.size) header.splice(1, 0, out("SCHMA", "", [...schema].sort().map(([tag, uri]) => out("TAG", `${tag} ${uri}`))));

  const lines: string[] = [];
  const write = (n: Out, level: number): void => {
    // Caractères interdits par la norme (codes de contrôle), qu'un copier-coller peut apporter.
    const clean = n.value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffe\uffff]/g, "");
    const [first = "", ...rest] = clean.split("\n").map((x) => (n.link ? x : x.replace(/^@/, "@@")));
    const start = [level, n.xref && `@${n.xref}@`, n.tag].filter((x) => x !== undefined).join(" ");
    lines.push(first ? `${start} ${first}` : start);
    for (const x of rest) lines.push(x ? `${level + 1} CONT ${x}` : `${level + 1} CONT`);
    for (const c of n.children) write(c, level + 1);
  };
  for (const r of [out("HEAD", "", header), ...converted, ...media.values(), out("TRLR")]) write(r, 0);
  return `${lines.join("\r\n")}\r\n`;
}
