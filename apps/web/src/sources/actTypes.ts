/** Types d'actes (naissance, baptême, mariage…) proposés dans les filtres de Médias et de Sources : ordre et noms. */
import { hasText, t } from "../i18n.ts";

/** « Sans acte » : aucun acte reconnu (portrait, source sans événement…). */
export const NO_ACT = "none";
const TYPE_ORDER = ["BIRT", "BAPM", "MARB", "MARC", "MARR", "DIV", "DEAT", "BURI"];
export const typeRank = (type: string) => (TYPE_ORDER.includes(type) ? TYPE_ORDER.indexOf(type) : type === NO_ACT ? 99 : 50);
export const typeLabel = (type: string): string => {
  if (type === NO_ACT) return t("media.noAct");
  if (type === "PRESS") return t("source.kind.press");
  // Un acte que ne dit aucun événement : le genre de sa source (acte notarié, militaire…).
  const key: string = type.startsWith("kind:") ? `source.kind.${type.slice(5)}` : `event.${type}`;
  return hasText(key) ? t(key) : type;
};
/** Types présents dans une liste et leur nombre, dans l'ordre des filtres. */
export function countTypes(types: Iterable<string>): [string, number][] {
  const n = new Map<string, number>();
  for (const x of types) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort(([a], [b]) => typeRank(a) - typeRank(b) || typeLabel(a).localeCompare(typeLabel(b)));
}
