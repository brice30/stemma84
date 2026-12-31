/**
 * Listes ouvertes depuis un chiffre du tableau de bord ou par le choix d'une
 * génération : quelles personnes demander au serveur (persons/people-lists.ts),
 * le titre de la liste, et la ligne écrite sous chaque nom.
 */
import { hasText, localeTag, t, type TextKey } from "../i18n.ts";

export interface ListQuery {
  kind: string;
  value: string;
  from?: number | null;
  to?: number | null;
}
export interface ListedPerson {
  id: string;
  sosa?: number;
  times?: number;
  events?: { type: string; label: string | null; year: number | null; place: string | null }[];
  age?: number;
  censusAge?: number;
  unionYear?: number;
  gap?: number;
  elder?: boolean;
  withIds?: string[];
}
export interface PeopleList {
  order: "name" | "list";
  people: ListedPerson[];
  places?: { found: number; possible: number };
}

const nf = new Intl.NumberFormat(localeTag());
const eventName = (type: string, label: string | null) => {
  if (label) return label;
  const key = `event.${type}`;
  return hasText(key) ? t(key) : type;
};

export function listUrl(q: ListQuery): string {
  const params = new URLSearchParams({ kind: q.kind, value: q.value });
  if (q.from) params.set("from", String(q.from));
  if (q.to) params.set("to", String(q.to));
  return `/api/dashboard/people?${params}`;
}

/** « Prénom : Claude », « Naissances, 1800–1824 »… */
export function listTitle(q: ListQuery): string {
  const name = () => {
    if (q.kind === "generation") return q.value === "all" ? t("list.ancestors") : t("list.generation", { n: q.value });
    if (q.kind === "event") return eventName(q.value, null);
    if (q.kind === "births" && /^\d+$/.test(q.value)) return `${t("list.births.all")}, ${q.value}–${Number(q.value) + 49}`;
    const own = `list.${q.kind}.${q.value}`;
    return hasText(own) ? t(own) : t(`list.${q.kind}` as TextKey, { value: q.value });
  };
  const period = q.from || q.to ? `, ${q.from ?? "…"}–${q.to ?? "…"}` : "";
  return name() + period;
}

/** Pourquoi cette personne est dans la liste. `nameOf` : le nom d'une autre personne de l'arbre. */
export function listNote(p: ListedPerson, nameOf: (id: string) => string): string {
  const others = (p.withIds ?? []).map(nameOf).filter(Boolean).join(", ");
  return [
    p.sosa !== undefined && t("list.note.sosa", { n: nf.format(p.sosa) }),
    p.times !== undefined && t("list.note.times", { n: p.times }),
    ...(p.events ?? []).map((e) => [eventName(e.type, e.label), e.year, e.place].filter(Boolean).join(" ")),
    p.age !== undefined && t("list.note.age", { n: p.age }),
    p.censusAge !== undefined && t("list.note.censusAge", { n: p.censusAge }),
    p.gap !== undefined && (p.gap === 0 ? t("list.note.sameYear") : t(p.elder ? "list.note.elder" : "list.note.younger", { n: p.gap })),
    others && t("list.note.with", { name: others }),
    p.unionYear,
  ]
    .filter(Boolean)
    .join(" · ");
}
