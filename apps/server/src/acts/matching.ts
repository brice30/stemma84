/**
 * Personnes déjà dans l'arbre qui pourraient être celles que nomme un acte.
 *
 * On compare le nom et les prénoms (graphies comprises, voir core/name-match.ts),
 * le sexe, les dates et l'âge, puis la famille : les parents, le conjoint ou les
 * enfants tapés à côté. Chaque piste dit ses raisons, pour que l'utilisateur
 * décide ; rien n'est relié ici. Le même calcul sert au recensement (type CENS), où
 * le rôle est le lien avec le chef de ménage (householdKind de core).
 */
import type { DatabaseSync } from "node:sqlite";
import { birthFromAge, compareGivenNames, compareNames, parseGedcomDate, type NameLikeness } from "@stemma84/core";
import { surnameVariants } from "../persons/surnames.ts";
import { BIRTH, DEATH } from "../persons/record.ts";
import { yearOf } from "../persons/tree-figures.ts";
import { FILIATIONS, PRINCIPALS, roleSex, SUBJECTS, type ActType, type Sex } from "./entry.ts";

type Row = Record<string, unknown>;

/** Une raison, traduite par l'écran : code et valeurs. */
export interface Reason {
  code: "ai" | "name" | "sound" | "close" | "birth" | "birth_far" | "death" | "father" | "mother" | "spouse" | "child";
  year?: number;
  name?: string;
}
export interface Candidate {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birthYear: number | null;
  deathYear: number | null;
  /** Parents et conjoints connus, pour reconnaître la personne. */
  parents: string[];
  spouses: string[];
  score: number;
  reasons: Reason[];
}

/** Ce que l'écran connaît d'une personne au moment où il demande des pistes. */
export interface Named {
  key: string;
  role: string;
  personId: string | null;
  surname: string | null;
  given: string | null;
  sex: Sex;
  age: string | null;
  birthDate: string | null;
  /** Fiche que l'IA pense reconnaître : montrée en premier, jamais choisie d'office. */
  hintId?: string | null;
}

interface Known {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birth: number | null;
  death: number | null;
}

/** En dessous, la ressemblance ne vaut pas d'être montrée. */
const SHOWN = 45;
/** Au-dessus, la page de vérification prévient d'un doublon probable. */
export const LIKELY = 70;
const LIMIT = 6;

const yearOfDate = (gedcom: string | null): number | null => {
  const d = parseGedcomDate(gedcom);
  const day = d && (d.earliest !== null && d.latest !== null ? (d.earliest + d.latest) / 2 : (d.earliest ?? d.latest));
  return day === null || day === undefined ? null : new Date(day * 86400000).getUTCFullYear();
};

const points: Record<Exclude<NameLikeness, null>, number> = { same: 35, sound: 28, close: 20 };

/** Qui est qui dans l'arbre : lu une fois par demande. */
export function readTree(db: DatabaseSync) {
  const persons = new Map<string, Known>();
  for (const p of db
    .prepare(
      `SELECT p.id, p.sex, n.surname, n.given FROM persons p JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
       WHERE p.deleted_at IS NULL`,
    )
    .all() as Row[])
    persons.set(String(p.id), { id: String(p.id), surname: String(p.surname ?? ""), given: String(p.given ?? ""), sex: String(p.sex), birth: null, death: null });
  for (const e of db.prepare("SELECT person_id, type, date_gedcom, date_sort FROM events WHERE deleted_at IS NULL AND person_id IS NOT NULL AND date_sort IS NOT NULL").all() as Row[]) {
    const p = persons.get(String(e.person_id));
    if (!p) continue;
    const type = String(e.type);
    // Le milieu d'une date approchée (« calculé 1824 »), et non le début de sa marge.
    const year = yearOfDate((e.date_gedcom as string | null) ?? null) ?? yearOf(e.date_sort);
    // La naissance ou le décès l'emportent sur le baptême ou l'inhumation.
    if (BIRTH.includes(type) && (p.birth === null || type === "BIRT")) p.birth = year;
    if (DEATH.includes(type) && (p.death === null || type === "DEAT")) p.death = year;
  }
  const partners = new Map<string, Set<string>>();
  const parents = new Map<string, Set<string>>();
  const children = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) => (m.get(k) ?? m.set(k, new Set()).get(k)!).add(v);
  const couples = new Map<string, string[]>();
  for (const f of db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL").all() as Row[]) {
    const pair = [f.partner1_id, f.partner2_id].filter(Boolean).map(String);
    couples.set(String(f.id), pair);
    if (pair.length === 2) {
      add(partners, pair[0]!, pair[1]!);
      add(partners, pair[1]!, pair[0]!);
    }
  }
  for (const c of db.prepare("SELECT family_id, child_id FROM family_children WHERE deleted_at IS NULL").all() as Row[])
    for (const parent of couples.get(String(c.family_id)) ?? []) {
      add(parents, String(c.child_id), parent);
      add(children, parent, String(c.child_id));
    }
  return { persons, partners, parents, children };
}

type Kin = "father" | "mother" | "spouse" | "child";

/** Les proches d'une ligne du recensement, d'après les liens écrits avec le chef. */
function relativesInHousehold(p: Named, people: Named[]): { key: string; kin: Kin }[] {
  const as = (role: string, kin: (o: Named) => Kin) => people.filter((o) => o.role === role && o.key !== p.key).map((o) => ({ key: o.key, kin: kin(o) }));
  const parent = (o: Named): Kin => (o.sex === "F" ? "mother" : "father");
  if (p.role === "head") return [...as("spouse", () => "spouse"), ...as("child", () => "child")];
  if (p.role === "spouse") return [...as("head", () => "spouse"), ...as("child", () => "child")];
  return p.role === "child" ? [...as("head", parent), ...as("spouse", parent)] : [];
}

/** Les proches de `role` nommés dans le même acte. */
function relativesInAct(type: ActType, role: string): { key: string; kin: Kin }[] {
  const out: { key: string; kin: Kin }[] = [];
  for (const [child, father, mother] of FILIATIONS[type]) {
    if (role === child) out.push({ key: father, kin: "father" }, { key: mother, kin: "mother" });
    if (role === father) out.push({ key: child, kin: "child" }, { key: mother, kin: "spouse" });
    if (role === mother) out.push({ key: child, kin: "child" }, { key: father, kin: "spouse" });
  }
  if (role === "husband") out.push({ key: "wife", kin: "spouse" });
  if (role === "wife") out.push({ key: "husband", kin: "spouse" });
  if (role === "deceased") out.push({ key: "spouse", kin: "spouse" });
  if (role === "spouse") out.push({ key: "deceased", kin: "spouse" });
  return out;
}

/** Deux noms peuvent-ils désigner la même personne ? Un prénom manquant ne l'interdit pas. */
export function alike(a: { surname: string | null; given: string | null }, b: { surname: string | null; given: string | null }): boolean {
  const surname = !a.surname || !b.surname || compareNames(a.surname, b.surname) !== null;
  const given = !a.given || !b.given || compareGivenNames(a.given, b.given).likeness !== null;
  return surname && given && Boolean((a.surname && b.surname) || (a.given && b.given));
}

const fullName = (p: { surname: string; given: string }) => `${p.given} ${p.surname}`.trim();

/** Les pistes de chaque personne de `wanted`, d'après toutes celles de l'acte (`people`). */
export function suggestPeople(db: DatabaseSync, type: ActType | "CENS", date: string | null, people: Named[], wanted: Named[] = people): Record<string, Candidate[]> {
  const tree = readTree(db);
  const variants = surnameVariants(db);
  const byKey = new Map(people.map((p) => [p.key, p]));
  const taken = new Set(people.map((p) => p.personId).filter((id): id is string => id !== null));
  const actYear = yearOfDate(date);
  const out: Record<string, Candidate[]> = {};

  for (const p of wanted) {
    out[p.key] = [];
    if (p.personId || (!p.surname && !p.given)) continue;
    // Au recensement, chaque ligne est quelqu'un qui vit ce jour-là : traité comme un sujet.
    const principal = type === "CENS" || PRINCIPALS[type].includes(p.role);
    const subject = type === "CENS" || SUBJECTS[type].includes(p.role);
    const sex = roleSex(p.role) ?? p.sex;
    const isChild = subject && (type === "BIRT" || type === "BAPM");
    const born = isChild ? actYear : (yearOfDate(p.birthDate) ?? yearOfDate(birthFromAge(p.age, date)));
    const kin = type === "CENS" ? relativesInHousehold(p, people) : principal ? relativesInAct(type, p.role) : [];
    const found: Candidate[] = [];

    for (const k of tree.persons.values()) {
      if (taken.has(k.id)) continue;
      const hinted = k.id === p.hintId;
      if (sex !== "U" && k.sex !== "U" && sex !== k.sex && !hinted) continue;
      const surname = p.surname && k.surname ? (compareNames(p.surname, k.surname) ?? (variants.key(p.surname) === variants.key(k.surname) ? "sound" : null)) : null;
      if (p.surname && k.surname && !surname && !hinted) continue;
      const given = p.given && k.given ? compareGivenNames(p.given, k.given) : null;
      if (given && !given.likeness && !hinted) continue;
      if (!surname && !given && !hinted) continue;

      const reasons: Reason[] = hinted ? [{ code: "ai" }] : [];
      let score = hinted ? 1000 : 0;
      score += surname ? points[surname] : 0;
      if (given?.likeness) score += (points[given.likeness] * (given.first ? 1 : 0.7)) | 0;
      const worst = [surname, given?.likeness ?? null].includes("close") ? "close" : [surname, given?.likeness ?? null].includes("sound") ? "sound" : "name";
      if (surname || given?.likeness) reasons.push({ code: worst });

      // Les dates : elles écartent autant qu'elles rapprochent.
      if (born !== null && k.birth !== null) {
        const gap = Math.abs(born - k.birth);
        if (!hinted && (isChild ? gap > 2 : gap > 15)) continue;
        if (gap <= (isChild ? 1 : 3)) {
          score += 20;
          reasons.push({ code: "birth", year: k.birth });
        } else if (gap > 6) {
          score -= 15;
          reasons.push({ code: "birth_far", year: k.birth });
        }
      } else if (actYear !== null && k.birth !== null) {
        const age = actYear - k.birth;
        const [min, max] = isChild ? [-1, 2] : type === "MARR" && subject ? [12, 90] : type === "MARR" && principal ? [26, 160] : principal && !subject ? [14, 160] : subject ? [0, 110] : [12, 100];
        if (!hinted && (age < min || age > max)) continue;
      }
      if (actYear !== null && k.death !== null) {
        if (type === "DEAT" || type === "BURI" ? subject && Math.abs(k.death - actYear) > 1 : (subject || !principal) && k.death < actYear && !hinted) continue;
        if (subject && (type === "DEAT" || type === "BURI")) {
          score += 20;
          reasons.push({ code: "death", year: k.death });
        }
      }

      // La famille : quelqu'un déjà choisi dans l'acte, ou un nom qui concorde.
      for (const { key, kin: link } of kin) {
        const other = byKey.get(key);
        if (!other || (!other.personId && !other.surname && !other.given)) continue;
        // Une famille nombreuse ne pèse pas plus qu'un lien.
        if (type === "CENS" && reasons.some((r) => r.code === link)) continue;
        const relatives = [...((link === "spouse" ? tree.partners : link === "child" ? tree.children : tree.parents).get(k.id) ?? [])].map((id) => tree.persons.get(id)).filter((x): x is Known => x !== undefined);
        const linked = other.personId ? relatives.find((r) => r.id === other.personId) : undefined;
        const named = linked ?? (other.personId ? undefined : relatives.find((r) => alike(r, other) && (roleSex(key) === null || r.sex === "U" || r.sex === roleSex(key))));
        if (!named) continue;
        score += linked ? 35 : 25;
        reasons.push({ code: link, name: fullName(named) });
      }
      if (score < SHOWN) continue;
      const names = (ids: Set<string> | undefined) => [...(ids ?? [])].map((id) => tree.persons.get(id)).filter((x): x is Known => x !== undefined).map(fullName);
      found.push({
        id: k.id,
        surname: k.surname,
        given: k.given,
        sex: k.sex,
        birthYear: k.birth,
        deathYear: k.death,
        parents: names(tree.parents.get(k.id)),
        spouses: names(tree.partners.get(k.id)),
        score,
        reasons,
      });
    }
    out[p.key] = found.sort((a, b) => b.score - a.score || a.surname.localeCompare(b.surname) || a.given.localeCompare(b.given)).slice(0, LIMIT);
  }
  return out;
}
