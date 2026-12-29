/**
 * Feuille de route : les recherches à faire rangées par dépôt d'archives, puis
 * commune, puis registre, et rapprochées du journal des dépouillements.
 * Calculs seuls (testés), sans affichage.
 */

export interface RoadmapTask {
  id: string;
  status: string;
  priority: number;
  eventType: string | null;
  expectedDateSort: string | null;
  /** La date telle qu'elle est écrite : « vers 1798 » n'a pas de clé de tri. */
  expectedDate?: string | null;
  departmentCode: string | null;
  commune: string | null;
  register: string | null;
  repository: { id: string | null; name: string | null } | null;
}

export interface LogEntry {
  commune: string;
  departmentCode: string | null;
  acts: string[];
  yearFrom: number;
  yearTo: number;
  result: "found" | "nothing" | "partial";
}

/** Le type de registre du journal qui répond à un type d'acte ; null : aucun. */
export function actCategory(eventType: string | null): string | null {
  const categories: Record<string, string> = {
    BIRT: "birth", BAPM: "birth",
    MARR: "marriage", MARB: "marriage", MARC: "marriage", DIV: "marriage",
    DEAT: "death", BURI: "death",
    CENS: "census", MILI: "military", WILL: "notary", PROB: "notary",
  };
  return (eventType && categories[eventType]) || null;
}

/** « Saint-Fictif » et « saint fictif » sont la même commune. */
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[-'’\s]+/g, " ").trim();

/** La commune d'une recherche : « Saint-Fictif, église » ne garde que la commune. */
const communeKey = (commune: string | null) => fold((commune ?? "").split(",")[0]!);

/**
 * Ce que le journal dit d'une recherche :
 *   - done : le registre de l'année attendue a été dépouillé ;
 *   - partial : commencé, à reprendre ;
 *   - tables : seules les tables décennales de cette année ont été vues ;
 *   - other : d'autres années de ce registre (ou année attendue inconnue).
 */
export type Coverage = { level: "done" | "partial" | "tables" | "other"; entries: LogEntry[] } | null;

export function coverage(task: RoadmapTask, log: LogEntry[]): Coverage {
  const act = actCategory(task.eventType);
  const commune = communeKey(task.commune);
  if (!act || !commune) return null;
  const here = log.filter(
    (e) => communeKey(e.commune) === commune && (!e.departmentCode || !task.departmentCode || fold(e.departmentCode) === fold(task.departmentCode)),
  );
  const written = /\b(1\d{3}|20\d{2})\b/.exec(task.expectedDate ?? "")?.[1];
  const year = Number(task.expectedDateSort?.slice(0, 4) || written) || null;
  const inYear = (e: LogEntry) => year !== null && e.yearFrom <= year && year <= e.yearTo;
  const same = here.filter((e) => e.acts.includes(act));
  const done = same.filter((e) => inYear(e) && e.result !== "partial");
  if (done.length) return { level: "done", entries: done };
  const partial = same.filter(inYear);
  if (partial.length) return { level: "partial", entries: partial };
  // Les tables décennales ne couvrent que les naissances, mariages et décès.
  const tables = ["birth", "marriage", "death"].includes(act) ? here.filter((e) => e.acts.includes("tables") && inYear(e)) : [];
  if (tables.length) return { level: "tables", entries: tables };
  return same.length ? { level: "other", entries: same } : null;
}

export interface RegisterGroup<T> {
  /** Le registre saisi ; sinon le type de registre (category), ou rien. */
  register: string | null;
  category: string | null;
  tasks: T[];
}
export interface CommuneGroup<T> {
  commune: string | null;
  departmentCode: string | null;
  registers: RegisterGroup<T>[];
}
export interface RepositoryGroup<T> {
  key: string;
  name: string | null;
  /** Sans nom : les Archives départementales de ce département, s'il est connu. */
  departmentCode: string | null;
  count: number;
  communes: CommuneGroup<T>[];
}

export const repositoryKey = (t: RoadmapTask) => t.repository?.id ?? (t.repository?.name ? `n:${t.repository.name}` : `d:${t.departmentCode ?? ""}`);

/** Par ordre alphabétique, ce qui n'est pas précisé à la fin. */
const byLabel = (a: string | null, b: string | null) => (a && b ? a.localeCompare(b, "fr", { numeric: true }) : a ? -1 : b ? 1 : 0);

/** Les recherches ouvertes (à faire, en cours), rangées pour une visite aux archives. */
export function roadmap<T extends RoadmapTask>(tasks: T[]): RepositoryGroup<T>[] {
  const open = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const groupBy = <X>(list: X[], key: (x: X) => string) => {
    const groups = new Map<string, X[]>();
    for (const x of list) groups.set(key(x), [...(groups.get(key(x)) ?? []), x]);
    return [...groups];
  };
  return groupBy(open, repositoryKey)
    .map(([key, mine]) => ({
      key,
      name: mine[0]!.repository?.name ?? null,
      departmentCode: mine[0]!.repository?.name ? null : mine[0]!.departmentCode,
      count: mine.length,
      communes: groupBy(mine, (t) => `${communeKey(t.commune)}|${t.departmentCode ?? ""}`)
        .map(([, there]) => ({
          commune: there[0]!.commune?.split(",")[0]!.trim() || null,
          departmentCode: there[0]!.departmentCode,
          registers: groupBy(there, (t) => (t.register ? `r:${fold(t.register)}` : `c:${actCategory(t.eventType) ?? ""}`))
            .map(([, rows]) => ({
              register: rows[0]!.register,
              category: rows[0]!.register ? null : actCategory(rows[0]!.eventType),
              tasks: [...rows].sort((a, b) => byLabel(a.expectedDateSort, b.expectedDateSort) || a.priority - b.priority),
            }))
            .sort((a, b) => byLabel(a.register ?? a.category, b.register ?? b.category)),
        }))
        .sort((a, b) => byLabel(a.commune, b.commune)),
    }))
    .sort((a, b) => byLabel(a.name ?? a.departmentCode, b.name ?? b.departmentCode));
}
