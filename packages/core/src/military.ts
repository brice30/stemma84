/**
 * Registres matricules : ce qu'on en garde sur la fiche d'une personne.
 *
 * Deux notes, à part des autres :
 *   - « Service militaire » : classe, numéro, bureau de recrutement, instruction,
 *     décision du conseil de révision, détail des services, campagnes, blessures,
 *     décorations, localités successives ;
 *   - « Description physique » : le signalement (cheveux, yeux, taille…).
 *
 * Chaque note est un texte ordinaire, lisible dans n'importe quel logiciel et
 * gardé tel quel par l'export GEDCOM : une rubrique par ligne, son nom en gras.
 *
 *   **Classe** : 1912
 *   **Détail des services** :
 *   Incorporé au 00e régiment d'infanterie le 10 octobre 1913.
 *   Passé au …
 *
 * Une rubrique sur plusieurs lignes se poursuit jusqu'à la rubrique suivante.
 * Les lignes qui ne relèvent d'aucune rubrique connue (note écrite à la main,
 * importée d'un autre logiciel) sont gardées telles quelles, à la fin.
 * Les noms de rubriques sont reconnus en français et en anglais, en gras ou non.
 */

export interface MilitaryField {
  key: string;
  fr: string;
  en: string;
  /** Rubrique de plusieurs lignes (détail des services, localités…). */
  long?: boolean;
}

export const MILITARY_NOTE = { fr: "Service militaire", en: "Military service" } as const;
export const PHYSICAL_NOTE = { fr: "Description physique", en: "Physical description" } as const;

export const SERVICE_FIELDS: readonly MilitaryField[] = [
  { key: "classe", fr: "Classe", en: "Class" },
  { key: "matricule", fr: "Numéro matricule", en: "Service number" },
  { key: "bureau", fr: "Bureau de recrutement", en: "Recruiting office" },
  { key: "instruction", fr: "Degré d'instruction", en: "Level of education" },
  { key: "revision", fr: "Décision du conseil de révision", en: "Draft board decision", long: true },
  { key: "services", fr: "Détail des services", en: "Details of service", long: true },
  { key: "campagnes", fr: "Campagnes", en: "Campaigns", long: true },
  { key: "blessures", fr: "Blessures", en: "Wounds", long: true },
  { key: "decorations", fr: "Décorations", en: "Decorations", long: true },
  { key: "localites", fr: "Localités successives", en: "Successive addresses", long: true },
];

export const PHYSICAL_FIELDS: readonly MilitaryField[] = [
  { key: "cheveux", fr: "Cheveux", en: "Hair" },
  { key: "sourcils", fr: "Sourcils", en: "Eyebrows" },
  { key: "yeux", fr: "Yeux", en: "Eyes" },
  { key: "front", fr: "Front", en: "Forehead" },
  { key: "nez", fr: "Nez", en: "Nose" },
  { key: "bouche", fr: "Bouche", en: "Mouth" },
  { key: "menton", fr: "Menton", en: "Chin" },
  { key: "visage", fr: "Visage", en: "Face" },
  { key: "teint", fr: "Teint", en: "Complexion" },
  { key: "taille", fr: "Taille", en: "Height" },
  { key: "marques", fr: "Marques particulières", en: "Distinguishing marks", long: true },
];

export type NoteLanguage = "fr" | "en";

/** Rubriques remplies, et le reste du texte que l'on ne sait pas ranger. */
export interface RubricNote {
  values: Record<string, string>;
  other: string;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "'")
    .toLowerCase()
    .trim();

/** Titre de note reconnu (« Service militaire », « description physique », en anglais aussi). */
export function isNoteTitle(title: string | null | undefined, which: { fr: string; en: string }): boolean {
  const t = fold(title ?? "");
  return t === fold(which.fr) || t === fold(which.en);
}

/** Relit une note : chaque rubrique connue, et les lignes restantes. */
export function parseRubricNote(text: string, fields: readonly MilitaryField[]): RubricNote {
  const byLabel = new Map<string, string>();
  for (const f of fields) {
    byLabel.set(fold(f.fr), f.key);
    byLabel.set(fold(f.en), f.key);
  }
  const values: Record<string, string> = {};
  const other: string[] = [];
  let current: string | null = null;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const m = /^\s*(?:\*\*([^*]+?)\*\*|([^:*]{2,60}?))\s*:\s?(.*)$/.exec(line);
    const key = m ? byLabel.get(fold(m[1] ?? m[2] ?? "")) : undefined;
    if (m && key) {
      current = key;
      values[key] = values[key] ? `${values[key]}\n${m[3]!.trim()}` : m[3]!.trim();
      continue;
    }
    if (current) {
      // Une ligne vide termine une rubrique ; le texte qui suit retourne au reste.
      if (!line.trim()) {
        current = null;
        continue;
      }
      values[current] = values[current] ? `${values[current]}\n${line.trim()}` : line.trim();
    } else other.push(line);
  }
  for (const k of Object.keys(values)) values[k] = values[k]!.trim();
  return { values: Object.fromEntries(Object.entries(values).filter(([, v]) => v)), other: other.join("\n").trim() };
}

/** Écrit une note : une rubrique par ligne, dans l'ordre fixe, puis le reste. */
export function formatRubricNote(note: RubricNote, fields: readonly MilitaryField[], lang: NoteLanguage = "fr"): string {
  const lines: string[] = [];
  for (const f of fields) {
    const value = (note.values[f.key] ?? "").trim();
    if (!value) continue;
    const label = `**${f[lang]}** :`;
    if (value.includes("\n")) lines.push(label, ...value.split("\n").map((l) => l.trim()));
    else lines.push(`${label} ${value}`);
  }
  const other = note.other.trim();
  if (other) lines.push("", other);
  return lines.join("\n").trim();
}
