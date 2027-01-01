/**
 * Les lignes d'un recensement dont la fiche ne fait pas de doute : l'écran de
 * vérification les coche d'avance, et ne pose de question que pour les autres.
 *
 * L'avis de l'IA ne suffit jamais. Une ligne est sûre quand tout cela est vrai :
 *   - elle n'est pas signalée mal lue, et c'est le chef ou quelqu'un de sa famille ;
 *   - le nom et un prénom sont les mêmes, ou se prononcent pareil (une femme peut porter
 *     le nom de son mari) ; le sexe concorde ; la personne n'est pas morte avant ;
 *   - sa naissance est connue, et l'âge écrit concorde (TOLERANCE) ;
 *   - le lien écrit est dans l'arbre, avec quelqu'un d'autre du foyer ;
 *   - une seule fiche remplit ces conditions, et l'IA n'en désigne pas une autre ;
 *   - elle n'est pas déjà dans un autre foyer la même année ;
 *   - le foyer s'appuie sur au moins deux liens de l'arbre, ou sur un lien entre deux
 *     personnes déjà enregistrées ensemble dans un autre recensement.
 */
import type { DatabaseSync } from "node:sqlite";
import { birthFromAge, compareGivenNames, compareNames, parseAgeInput, parseGedcomDate } from "@stemma84/core";
import { surnameVariants } from "../persons/surnames.ts";
import { readTree, type Candidate, type Named } from "./matching.ts";

/** Écart admis entre la naissance de l'arbre et celle que donne la liste. */
const TOLERANCE = (age: number) => (age < 15 ? 1 : age < 60 ? 2 : 3);

const yearsOf = (date: string | null): [number, number] | null => {
  const d = parseGedcomDate(date);
  if (!d || d.earliest === null || d.latest === null) return null;
  const year = (day: number) => new Date(day * 86400000).getUTCFullYear();
  return [year(d.earliest), year(d.latest)];
};

/** Les années de naissance possibles d'après la ligne : l'année écrite, ou l'âge (deux années). */
function writtenBirth(p: Named, date: string, censusYear: number): [number, number] | null {
  if (p.birthDate) return yearsOf(p.birthDate);
  const years = /^(\d{1,3})y$/.exec(parseAgeInput(p.age) ?? "")?.[1];
  if (years !== undefined) return [censusYear - Number(years) - 1, censusYear - Number(years)];
  return yearsOf(birthFromAge(p.age, date));
}

export function sureRecords(db: DatabaseSync, date: string | null, people: Named[], suggestions: Record<string, Candidate[]>, doubtful: ReadonlySet<string>): Record<string, string> {
  const censusYear = yearsOf(date)?.[0];
  if (!date || censusYear === undefined) return {};
  const tree = readTree(db);
  const variants = surnameVariants(db);
  const linked = (kind: "partners" | "parents" | "children", a: string, b: string) => tree[kind].get(a)?.has(b) ?? false;
  const sameSurname = (written: string, known: string) => ["same", "sound"].includes(compareNames(written, known) ?? "") || variants.key(written) === variants.key(known);

  const fits = (p: Named, id: string): boolean => {
    const k = tree.persons.get(id);
    if (!k || !p.given || !p.surname || !k.given) return false;
    if (p.sex !== "U" && k.sex !== "U" && p.sex !== k.sex) return false;
    if (!["same", "sound"].includes(compareGivenNames(p.given, k.given).likeness ?? "")) return false;
    const husbands = k.sex === "F" ? [...(tree.partners.get(id) ?? [])].map((x) => tree.persons.get(x)?.surname ?? "") : [];
    if (![k.surname, ...husbands].some((s) => s && sameSurname(p.surname!, s))) return false;
    if (k.death !== null && k.death < censusYear) return false;
    const born = writtenBirth(p, date, censusYear);
    if (k.birth === null || born === null) return false;
    const gap = k.birth < born[0] ? born[0] - k.birth : Math.max(0, k.birth - born[1]);
    return gap <= TOLERANCE(censusYear - born[1]);
  };

  // Ce que chaque ligne peut être : la fiche choisie, ou celles qui remplissent toutes les conditions.
  const family = people.filter((p) => p.role !== "other");
  const possible = new Map(family.map((p) => [p.key, p.personId ? [p.personId] : (suggestions[p.key] ?? []).map((c) => c.id).filter((id) => fits(p, id))]));
  /** Le lien que la liste écrit est-il dans l'arbre, entre ces deux fiches ? */
  const holds = (a: Named, x: string, b: Named, y: string): boolean => {
    if (x === y) return false;
    const roles = `${a.role}-${b.role}`;
    if (roles === "head-spouse" || roles === "spouse-head") return linked("partners", x, y);
    if (b.role === "child" && (a.role === "head" || a.role === "spouse")) return linked("children", x, y);
    if (a.role === "child" && (b.role === "head" || b.role === "spouse")) return linked("parents", x, y);
    // Belle-mère, gendre, petit-fils… : tout lien direct avec quelqu'un du foyer.
    return (a.role === "family" || b.role === "family") && (linked("partners", x, y) || linked("parents", x, y) || linked("children", x, y));
  };
  // Une fiche que plus rien ne relie au foyer en enlève d'autres : jusqu'à ce que plus rien ne bouge.
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of family) {
      if (p.personId) continue;
      const before = possible.get(p.key)!;
      const after = before.filter((id) => family.some((o) => o.key !== p.key && possible.get(o.key)!.some((y) => holds(p, id, o, y))));
      if (after.length === before.length) continue;
      possible.set(p.key, after);
      changed = true;
    }
  }

  // Retenir une seule fiche par ligne, et une seule ligne par fiche.
  const uses = new Map<string, number>();
  for (const p of family) for (const id of possible.get(p.key)!) uses.set(id, (uses.get(id) ?? 0) + 1);
  const kept = new Map<string, string>();
  for (const p of family) {
    const [id, ...others] = possible.get(p.key)!;
    if (id && others.length === 0 && uses.get(id) === 1 && (p.personId || !p.hintId || p.hintId === id)) kept.set(p.key, id);
  }
  // Une ligne retenue ne peut pas s'appuyer sur une ligne qui ne l'est pas.
  const supports = (key: string) => {
    const p = family.find((x) => x.key === key)!;
    return family.filter((o) => o.key !== key && kept.has(o.key) && holds(p, kept.get(key)!, o, kept.get(o.key)!));
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of family)
      if (kept.has(p.key) && !p.personId && supports(p.key).length === 0) {
        kept.delete(p.key);
        changed = true;
      }
  }
  const links = new Set([...kept.keys()].flatMap((key) => supports(key).map((o) => [key, o.key].sort().join(" "))));
  const households = db.prepare("SELECT l.household_id AS id, h.date_sort AS date FROM census_lines l JOIN census_households h ON h.id = l.household_id AND h.deleted_at IS NULL WHERE l.person_id = ? AND l.deleted_at IS NULL");
  const seen = new Map([...new Set(kept.values())].map((id) => [id, households.all(id) as { id: string; date: string }[]]));
  const together = [...links].some((pair) => {
    const [a, b] = pair.split(" ").map((key) => seen.get(kept.get(key!)!)!);
    return a!.some((h) => b!.some((o) => o.id === h.id));
  });
  if (links.size < 2 && !together) return {};
  return Object.fromEntries(
    family
      .filter((p) => !p.personId && kept.has(p.key) && !doubtful.has(p.key) && !seen.get(kept.get(p.key)!)!.some((h) => Number(h.date.slice(0, 4)) === censusYear))
      .map((p) => [p.key, kept.get(p.key)!]),
  );
}
