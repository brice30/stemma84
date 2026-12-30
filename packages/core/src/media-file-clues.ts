/**
 * Lecture d'un nom de fichier d'image d'acte, pour le rattacher à sa source.
 *
 * Les noms rencontrés sont de deux sortes :
 * - ceux de Stemma84 (docs/nommage-des-medias.md) :
 *   « naissances/AD30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg » ;
 * - ceux des archives en ligne, complétés à la main par le généalogiste :
 *   « FRAD030_5E_12345_0071_naissance DUPONT Jean Pierre.jpg ».
 *
 * On en tire des indices, jamais une certitude : département, vue, type d'acte,
 * nom et prénoms, et le nom « compacté » (lettres et chiffres seulement) où
 * l'on cherchera la cote d'une source. Le dossier compte aussi (« naissances/ »).
 */
import { fold } from "./entry-format.ts";

export interface MediaFileClues {
  /** « 30 », « 2A », « 971 » ; null si le nom ne le dit pas. */
  departmentCode: string | null;
  /** Numéro de vue sans zéros devant (« 71 », « 12-13 »), ou null. */
  view: string | null;
  /** Types d'événements GEDCOM possibles, du plus probable au moins probable. */
  eventTypes: string[];
  /** NOM tel qu'écrit (majuscules), ou null. */
  surname: string | null;
  /** Prénoms tels qu'écrits, séparés par des espaces, ou null. */
  given: string | null;
  /** Nom du fichier sans extension, replié, réduit aux lettres et chiffres. */
  compact: string;
}

/** Mots qui disent le type d'acte, une fois repliés (sans accents, minuscules). */
const TYPE_WORDS: Readonly<Record<string, string>> = {
  naissance: "BIRT",
  naissances: "BIRT",
  bapteme: "BAPM",
  baptemes: "BAPM",
  mariage: "MARR",
  mariages: "MARR",
  bans: "MARB",
  publication: "MARB",
  contrat: "MARC",
  divorce: "DIV",
  deces: "DEAT",
  inhumation: "BURI",
  sepulture: "BURI",
  recensement: "CENS",
  recensements: "CENS",
  matricule: "MILI",
  militaire: "MILI",
  testament: "WILL",
  succession: "PROB",
};

/** Un acte de naissance montre aussi le baptême, un décès l'inhumation… : types voisins à essayer ensuite. */
const NEIGHBOURS: Readonly<Record<string, readonly string[]>> = {
  BIRT: ["BAPM", "CHR"],
  BAPM: ["BIRT", "CHR"],
  MARR: ["MARB", "MARC"],
  MARB: ["MARR"],
  MARC: ["MARR"],
  DEAT: ["BURI"],
  BURI: ["DEAT"],
};

const DEPARTMENT = /^(?:FR)?A[DM]0?(\d{2}|2[AB]|97\d)$/i;
/** Un mot en capitales (le NOM) : lettres, accents, tiret, apostrophe. */
const UPPER = /^[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ'’-]+$/;
/** Un prénom : une capitale puis des minuscules, éventuellement composé (« Jean-Pierre »). */
const GIVEN = /^[A-ZÀ-ÖØ-Þ][a-zß-öø-ÿ'’]+(?:-[A-ZÀ-ÖØ-Þ][a-zß-öø-ÿ'’]+)*$/;

/** La vue nommée : « Média 282 » (visionneuse du Jura), « vue 12 », « vues 12-13 », « image 45 ». Texte replié. */
const NAMED_VIEW = /(?:^|[^a-z])(?:media|vues?|image)[\s_.-]*(?:n[°o]?[\s_.]*)?(\d{1,5})(?!\d)(?:-(\d{1,5})(?!\d))?/;

/**
 * Le numéro de vue d'un nom de fichier (sans extension), ou null.
 *
 * Nommée (« Média 282 »), elle l'emporte. Sinon c'est le dernier nombre de 3 à 5
 * chiffres avant le type d'acte, APRÈS la cote, et qui n'en fait pas partie :
 *   AD30_5E1234_0071_naissance…        71
 *   FRAD012_EC_000540_4E123456_017…    17
 *   ad071-5e-326-02-0014_naissance…    14
 *   ad06_02E_0189_00271_deces…         271 (0189 suit « 02E » : c'est la cote)
 *   3E 6496 - Lot 1.jpg                rien
 */
function viewInName(base: string): string | null {
  const named = NAMED_VIEW.exec(fold(base));
  if (named) {
    const [from, to] = [Number(named[1]), Number(named[2] ?? 0)];
    return to > from && to - from <= 20 ? `${from}-${to}` : String(from);
  }
  const all = base.split(/[\s_-]+/).filter(Boolean);
  const type = all.findIndex((t) => TYPE_WORDS[fold(t)]);
  for (const tokens of type > 0 ? [all.slice(0, type), all] : [all]) {
    const call = tokens.findLastIndex((t) => /[A-Za-z]/.test(t) && /\d/.test(t) && !DEPARTMENT.test(t));
    const found: { at: number; text: string }[] = [];
    tokens.forEach((text, at) => {
      if (at <= call || !/^\d{3,5}$/.test(text)) return;
      const before = tokens[at - 1] ?? "";
      // « 3E 6496 », « 5MI_00299 » : la suite de la cote ; « Lot 100 » n'est pas une vue non plus.
      if (/^\d+[A-Za-z]{1,3}$/.test(before) || /^lot$/i.test(before)) return;
      found.push({ at, text });
    });
    const last = found.at(-1);
    if (!last) continue;
    // « …_0003_1851 » : une année juste après la vue.
    const previous = found.at(-2);
    const year = /^1[5-9]\d\d$/.test(last.text) && previous?.at === last.at - 1 && /^0\d{3}$/.test(previous.text);
    return String(Number(year ? previous!.text : last.text));
  }
  return null;
}

export function readMediaFileName(relativePath: string): MediaFileClues {
  const parts = relativePath.split(/[\\/]+/).filter(Boolean);
  const file = parts.pop() ?? "";
  const base = file.replace(/\.[A-Za-z0-9]{2,5}$/, "");
  const tokens = base.split(/[\s_]+/).filter(Boolean);

  let departmentCode: string | null = null;
  for (const token of [...tokens, ...parts, ...base.split(/[\s_-]+/)]) {
    const m = DEPARTMENT.exec(token);
    if (m) {
      departmentCode = m[1]!.toUpperCase();
      break;
    }
  }

  const view = viewInName(base);

  const types: string[] = [];
  const typeAt: number[] = [];
  tokens.forEach((t, i) => {
    const type = TYPE_WORDS[fold(t)];
    if (type) {
      types.push(type);
      typeAt.push(i);
    }
  });
  for (const folder of parts) {
    const type = TYPE_WORDS[fold(folder)];
    if (type) types.push(type);
  }
  const eventTypes = [...new Set(types.flatMap((t) => [t, ...(NEIGHBOURS[t] ?? [])]))];

  // Le nom : le premier mot en capitales après le type d'acte (ou n'importe où s'il n'y en a pas),
  // suivi des prénoms. Les codes (« AD30 », « 5E1234 », « FRAD030 ») ont des chiffres : ils sont écartés.
  const start = typeAt.length ? typeAt[0]! + 1 : 0;
  let surname: string | null = null;
  let given: string | null = null;
  for (let i = start; i < tokens.length; i++) {
    if (!UPPER.test(tokens[i]!) || DEPARTMENT.test(tokens[i]!)) continue;
    const surnameParts = [tokens[i]!];
    let j = i + 1;
    while (j < tokens.length && UPPER.test(tokens[j]!)) surnameParts.push(tokens[j++]!);
    const givenParts: string[] = [];
    while (j < tokens.length && GIVEN.test(tokens[j]!)) givenParts.push(tokens[j++]!);
    surname = surnameParts.join(" ");
    given = givenParts.length ? givenParts.join(" ").replace(/-/g, " ") : null;
    break;
  }

  return { departmentCode, view, eventTypes, surname, given, compact: fold(base).replace(/[^a-z0-9]/g, "") };
}

/**
 * La vue lue dans le nom d'un fichier, quand on peut s'y fier : le nom porte un
 * code de dépôt (« AD30 », « FRAD030 ») ou une cote (lettres et chiffres mêlés,
 * « 5E1234 »), et une vue (« AD30_5E1234_0071.jpg », voir viewInName).
 * « IMG_0042.jpg » ou « scan_0012.jpg » (numéros d'appareil ou de scanner) ne donnent rien. Sert à nommer une
 * image ajoutée sans vue (voir apps/server/src/routes/media.ts).
 */
export function viewFromFileName(fileName: string | null | undefined): string | null {
  if (!fileName) return null;
  const clues = readMediaFileName(fileName);
  if (!clues.view) return null;
  const base = (fileName.split(/[\\/]+/).pop() ?? "").replace(/\.[A-Za-z0-9]{2,5}$/, "");
  const tokens = base.split(/[\s_-]+/);
  const callLike = tokens.some((t) => /[A-Za-z]/.test(t) && /\d/.test(t) && !/^\d{4}$/.test(t));
  return clues.departmentCode || callLike ? clues.view : null;
}

/** Les vues d'une source : « 71 », « 71, 73 », « 13-18 » ou « 13 à 18 » couvrent les vues dites. */
export function viewMatches(sourceView: string | null, view: string | null): boolean {
  if (!sourceView || !view) return true;
  // Un fichier de deux vues (« 12-13 ») se reconnaît à la première.
  const n = Number.parseInt(view, 10);
  const ranges = [...sourceView.matchAll(/(\d+)(?:\s*(?:-|à|a)\s*(\d+))?/g)];
  return ranges.length === 0 || ranges.some((r) => n >= Number(r[1]) && n <= Number(r[2] ?? r[1]));
}
