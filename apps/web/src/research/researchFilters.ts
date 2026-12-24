/**
 * Filtres de l'écran Recherches qui ne sont pas de simples égalités.
 *
 * - « Sans date ni lieu » : ni date attendue, ni commune, ni département. Ces
 *   recherches (souvent importées) ne disent pas où chercher : elles ne comptent
 *   pas dans le total principal de l'écran.
 * - « Trop récent pour être en ligne » : les registres récents ne sont pas mis
 *   en ligne par les archives (délais de communication). Seuils par défaut :
 *   naissance de moins de 100 ans, mariage de moins de 75 ans, décès de moins
 *   de 25 ans ; réglables, et gardés sur l'appareil.
 */
export interface RecentLimits {
  birth: number;
  marriage: number;
  death: number;
}
export const DEFAULT_LIMITS: RecentLimits = { birth: 100, marriage: 75, death: 25 };
const KEY = "stemma84.research.recentLimits";

export function readLimits(): RecentLimits {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<RecentLimits>;
    const ok = (v: unknown, d: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 200 ? v : d);
    return { birth: ok(saved.birth, DEFAULT_LIMITS.birth), marriage: ok(saved.marriage, DEFAULT_LIMITS.marriage), death: ok(saved.death, DEFAULT_LIMITS.death) };
  } catch {
    return { ...DEFAULT_LIMITS };
  }
}
export const saveLimits = (l: RecentLimits) => localStorage.setItem(KEY, JSON.stringify(l));

const KIND: Record<string, keyof RecentLimits> = { BIRT: "birth", BAPM: "birth", CHR: "birth", MARR: "marriage", MARB: "marriage", MARC: "marriage", DEAT: "death", BURI: "death" };

interface Searchable {
  eventType: string | null;
  expectedDate: string | null;
  expectedDateSort: string | null;
  whereToSearch: string | null;
  departmentCode: string | null;
}

export const withoutDateOrPlace = (r: Searchable) => !r.expectedDate?.trim() && !r.whereToSearch?.trim() && !r.departmentCode?.trim();

/** L'acte a moins d'années que le seuil de son type (une date inconnue n'est jamais trop récente). */
export function tooRecent(r: Searchable, limits: RecentLimits, year = new Date().getFullYear()): boolean {
  const kind = r.eventType ? KIND[r.eventType] : undefined;
  const y = Number(r.expectedDateSort?.slice(0, 4));
  if (!kind || !y) return false;
  return year - y < limits[kind];
}
