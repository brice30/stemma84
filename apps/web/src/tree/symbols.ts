/**
 * Sigles de l'arbre devant les dates : naissance, union, décès. Réglables dans
 * Réglages → Affichage (lettres, sigles généalogiques, émojis ou les siens),
 * retenus sur cet appareil.
 */
export interface TreeSymbols {
  birth: string;
  union: string;
  death: string;
}

const KEY = "stemma84.tree.symbols";

export const SYMBOL_PRESETS: { key: "symbols" | "letters" | "emojis"; value: TreeSymbols }[] = [
  { key: "symbols", value: { birth: "*", union: "⚭", death: "†" } },
  { key: "letters", value: { birth: "N", union: "M", death: "D" } },
  { key: "emojis", value: { birth: "👶", union: "💍", death: "✝️" } },
];

export function readSymbols(): TreeSymbols {
  const fallback = SYMBOL_PRESETS[0]!.value;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<TreeSymbols> | null;
    const pick = (k: keyof TreeSymbols) => (typeof saved?.[k] === "string" && saved[k]!.trim() ? saved[k]!.trim().slice(0, 8) : fallback[k]);
    return { birth: pick("birth"), union: pick("union"), death: pick("death") };
  } catch {
    return fallback;
  }
}

export function saveSymbols(value: TreeSymbols): void {
  localStorage.setItem(KEY, JSON.stringify(value));
}
