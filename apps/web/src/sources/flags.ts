/**
 * Repères de la liste des sources : source transcrite, source qui a des images.
 * Lettres T et M par défaut, ou émojis, ou ses propres signes ; réglables dans
 * Réglages → Affichage, retenus sur cet appareil (comme les sigles de l'arbre).
 */
export interface SourceFlags {
  transcription: string;
  media: string;
}

const KEY = "stemma84.sources.flags";

export const SOURCE_FLAG_PRESETS: { key: "letters" | "emojis"; value: SourceFlags }[] = [
  { key: "letters", value: { transcription: "T", media: "M" } },
  { key: "emojis", value: { transcription: "📝", media: "🖼️" } },
];

export function readSourceFlags(): SourceFlags {
  const fallback = SOURCE_FLAG_PRESETS[0]!.value;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<SourceFlags> | null;
    const pick = (k: keyof SourceFlags) => (typeof saved?.[k] === "string" && saved[k]!.trim() ? saved[k]!.trim().slice(0, 8) : fallback[k]);
    return { transcription: pick("transcription"), media: pick("media") };
  } catch {
    return fallback;
  }
}

export function saveSourceFlags(value: SourceFlags): void {
  localStorage.setItem(KEY, JSON.stringify(value));
}
