/**
 * Arbre compact (inspiré de MyFamilyTree), pour l'affichage « Compact » de l'écran Arbre :
 *
 *   GET /api/tree/compact?ref=…&top=…
 *
 * Toute la descendance d'un ancêtre (`top`), avec les conjoints, d'un seul tenant :
 * on y voit la lignée de la personne de référence (`ref`) et toutes les branches
 * collatérales (oncles, cousins…). Sans `top`, on part de l'ancêtre le plus
 * lointain de la lignée paternelle de la personne de référence.
 *
 * Pour chaque personne : sexe, dates, âge au décès et lieux abrégés (« Commune (30) ») ;
 * pour chaque union : date et lieu du mariage. Le lien de parenté avec la personne
 * de référence est nommé par l'écran, d'après la place de chacun dans l'arbre.
 *
 * `tops` propose les autres ancêtres de départ : les ancêtres de la personne de
 * référence dont on ne connaît pas les parents, des plus lointains aux plus proches.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { placeShortLabel, shortYear } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { BIRTH, DEATH, UNION } from "../persons/record.ts";
import { readPreferences } from "./preferences.ts";
import { defaultRoot } from "./tree.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
/** Personnes au plus dans un arbre compact : au-delà, les branches les plus basses sont coupées. */
export const MAX_COMPACT = 4000;

export interface CompactPerson {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birthYear: string | null;
  deathYear: string | null;
  /** Âge au décès en années ; approché quand une des deux dates n'a pas de jour. */
  ageAtDeath: number | null;
  ageApprox: boolean;
  birthPlace: string | null;
  deathPlace: string | null;
}
export interface CompactUnion {
  familyId: string;
  partnerId: string | null;
  marriageYear: string | null;
  marriagePlace: string | null;
  children: CompactNode[];
}
export interface CompactNode {
  id: string;
  unions: CompactUnion[];
}
export interface CompactTree {
  refId: string | null;
  topId: string | null;
  tops: { id: string; name: string; generation: number; line: "father" | "mother" | "other" }[];
  people: Record<string, CompactPerson>;
  root: CompactNode | null;
  truncated: boolean;
}

interface Event {
  type: string;
  dateGedcom: string | null;
  dateSort: string | null;
  place: string | null;
}

/** Tout ce qu'il faut est lu d'un coup : quelques requêtes pour tout l'arbre, au lieu d'une par personne. */
export function loadTree(db: DatabaseSync) {
  const persons = new Map<string, { sex: string; surname: string; given: string }>();
  for (const p of db
    .prepare(
      `SELECT p.id, p.sex, n.surname, n.given FROM persons p
       LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
       WHERE p.deleted_at IS NULL`,
    )
    .all() as Row[]) {
    persons.set(String(p.id), { sex: String(p.sex), surname: str(p.surname) ?? "", given: str(p.given) ?? "" });
  }
  const types = [...BIRTH, ...DEATH, ...UNION];
  const personEvents = new Map<string, Event[]>();
  const familyEvents = new Map<string, Event[]>();
  for (const e of db
    .prepare(
      `SELECT e.person_id, e.family_id, e.type, e.date_gedcom, e.date_sort, pl.name, pl.department_code, pl.country
       FROM events e LEFT JOIN places pl ON pl.id = e.place_id
       WHERE e.deleted_at IS NULL AND e.type IN (${types.map(() => "?").join(",")})`,
    )
    .all(...types) as Row[]) {
    const event: Event = {
      type: String(e.type),
      dateGedcom: str(e.date_gedcom),
      dateSort: str(e.date_sort),
      place: e.name ? placeShortLabel({ name: String(e.name), departmentCode: str(e.department_code) ?? undefined, country: str(e.country) ?? undefined }) : null,
    };
    const key = str(e.person_id) ?? str(e.family_id);
    const map = e.person_id ? personEvents : familyEvents;
    if (key) map.set(key, [...(map.get(key) ?? []), event]);
  }
  const families = new Map<string, { p1: string | null; p2: string | null }>();
  const familiesOf = new Map<string, string[]>();
  for (const f of db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL").all() as Row[]) {
    const id = String(f.id);
    const p1 = str(f.partner1_id) && persons.has(String(f.partner1_id)) ? String(f.partner1_id) : null;
    const p2 = str(f.partner2_id) && persons.has(String(f.partner2_id)) ? String(f.partner2_id) : null;
    families.set(id, { p1, p2 });
    for (const p of [p1, p2]) if (p) familiesOf.set(p, [...(familiesOf.get(p) ?? []), id]);
  }
  const children = new Map<string, string[]>();
  /** Famille d'origine de chaque enfant, de préférence la filiation biologique. */
  const parentFamily = new Map<string, string>();
  for (const c of db
    .prepare(
      `SELECT family_id, child_id FROM family_children WHERE deleted_at IS NULL
       ORDER BY CASE relation WHEN 'biological' THEN 0 WHEN 'unknown' THEN 1 ELSE 2 END, created_at`,
    )
    .all() as Row[]) {
    const f = String(c.family_id);
    const child = String(c.child_id);
    if (!families.has(f) || !persons.has(child)) continue;
    children.set(f, [...(children.get(f) ?? []), child]);
    if (!parentFamily.has(child)) parentFamily.set(child, f);
  }
  return { persons, personEvents, familyEvents, families, familiesOf, children, parentFamily };
}
type Loaded = ReturnType<typeof loadTree>;

export const first = (events: Event[] | undefined, types: string[]) => {
  for (const type of types) {
    const e = events?.find((x) => x.type === type);
    if (e) return e;
  }
  return null;
};

/** Âge en années révolues entre deux clés de tri « 1790-03-12 » (« 00 » quand le mois ou le jour manque). */
export function ageBetween(from: string | null, to: string | null): { age: number; approx: boolean } | null {
  const a = /^(-?\d{4})-(\d{2})-(\d{2})/.exec(from ?? "");
  const b = /^(-?\d{4})-(\d{2})-(\d{2})/.exec(to ?? "");
  if (!a || !b) return null;
  const [ya, ma, da] = [Number(a[1]), Number(a[2]), Number(a[3])];
  const [yb, mb, db] = [Number(b[1]), Number(b[2]), Number(b[3])];
  const approx = ma === 0 || mb === 0 || da === 0 || db === 0;
  let age = yb - ya;
  if (!approx && (mb < ma || (mb === ma && db < da))) age--;
  return age >= 0 && age < 130 ? { age, approx } : null;
}

export function personOf(data: Loaded, id: string): CompactPerson {
  const p = data.persons.get(id)!;
  const events = data.personEvents.get(id);
  const birth = first(events, BIRTH);
  const death = first(events, DEATH);
  const age = ageBetween(birth?.dateSort ?? null, death?.dateSort ?? null);
  return {
    id,
    surname: p.surname,
    given: p.given,
    sex: p.sex,
    birthYear: birth?.dateGedcom ? shortYear(birth.dateGedcom) : null,
    deathYear: death?.dateGedcom ? shortYear(death.dateGedcom) : null,
    ageAtDeath: age?.age ?? null,
    ageApprox: age?.approx ?? false,
    birthPlace: birth?.place ?? null,
    deathPlace: death?.place ?? null,
  };
}

/** Ancêtres sans parents connus de `ref`, des plus lointains aux plus proches ; la lignée paternelle d'abord. */
function topAncestors(data: Loaded, ref: string): CompactTree["tops"] {
  const out: CompactTree["tops"] = [];
  const seen = new Set<string>();
  const walk = (id: string, generation: number, line: CompactTree["tops"][number]["line"]) => {
    if (seen.has(id) || generation > 60) return;
    seen.add(id);
    const familyId = data.parentFamily.get(id);
    const f = familyId ? data.families.get(familyId) : undefined;
    const parents = f ? [f.p1, f.p2].filter((x): x is string => Boolean(x)) : [];
    if (parents.length === 0) {
      const p = data.persons.get(id)!;
      // Génération comptée comme les Sosa : la personne de référence est la 1re.
      if (generation > 0) out.push({ id, name: [p.surname.toUpperCase(), p.given].filter(Boolean).join(" "), generation: generation + 1, line });
      return;
    }
    // Le père d'abord (d'après le sexe), pour que la lignée paternelle vienne en tête.
    parents.sort((a, b) => (data.persons.get(a)?.sex === "M" ? -1 : 0) - (data.persons.get(b)?.sex === "M" ? -1 : 0));
    for (const p of parents) {
      const sex = data.persons.get(p)?.sex;
      walk(p, generation + 1, generation === 0 ? (sex === "M" ? "father" : sex === "F" ? "mother" : "other") : line);
    }
  };
  walk(ref, 0, "other");
  // Le plus lointain de la lignée paternelle en tête, puis les autres du plus lointain au plus proche.
  const patrilineal = out.find((x, i) => i === 0 && x.line === "father");
  return [...(patrilineal ? [patrilineal] : []), ...out.filter((x) => x !== patrilineal).sort((a, b) => b.generation - a.generation)];
}

export function compactTree(db: DatabaseSync, refId: string | null, topId: string | null): CompactTree {
  const data = loadTree(db);
  const ref = refId && data.persons.has(refId) ? refId : null;
  const tops = ref ? topAncestors(data, ref) : [];
  const top = topId && data.persons.has(topId) ? topId : (tops[0]?.id ?? ref);
  const result: CompactTree = { refId: ref, topId: top, tops: tops.slice(0, 60), people: {}, root: null, truncated: false };
  if (!top) return result;

  const add = (id: string) => {
    if (!result.people[id]) result.people[id] = personOf(data, id);
  };
  const birthKey = (id: string) => first(data.personEvents.get(id), BIRTH)?.dateSort ?? "9999";
  const placed = new Set<string>();
  // En largeur : chaque génération est complète avant la suivante, et la coupure (trop de monde)
  // tombe sur les branches les plus basses.
  const rootNode: CompactNode = { id: top, unions: [] };
  placed.add(top);
  add(top);
  let level: CompactNode[] = [rootNode];
  while (level.length > 0) {
    const next: CompactNode[] = [];
    for (const node of level) {
      const unions = (data.familiesOf.get(node.id) ?? []).map((familyId) => {
        const f = data.families.get(familyId)!;
        const partnerId = f.p1 === node.id ? f.p2 : f.p1;
        const marriage = first(data.familyEvents.get(familyId), UNION);
        return { familyId, partnerId, marriage, sort: marriage?.dateSort ?? "9999" };
      });
      unions.sort((a, b) => a.sort.localeCompare(b.sort));
      for (const u of unions) {
        if (u.partnerId) add(u.partnerId);
        const union: CompactUnion = {
          familyId: u.familyId,
          partnerId: u.partnerId,
          marriageYear: u.marriage?.dateGedcom ? shortYear(u.marriage.dateGedcom) : null,
          marriagePlace: u.marriage?.place ?? null,
          children: [],
        };
        const kids = [...(data.children.get(u.familyId) ?? [])].sort((a, b) => birthKey(a).localeCompare(birthKey(b)));
        for (const kid of kids) {
          // Un descendant déjà placé (cousins mariés entre eux) n'est dessiné qu'une fois.
          if (placed.has(kid)) continue;
          if (placed.size >= MAX_COMPACT) {
            result.truncated = true;
            break;
          }
          placed.add(kid);
          add(kid);
          const child: CompactNode = { id: kid, unions: [] };
          union.children.push(child);
          next.push(child);
        }
        node.unions.push(union);
      }
    }
    level = next;
  }
  result.root = rootNode;
  return result;
}

export const compactRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Querystring: { ref?: string; top?: string } }>("/compact", async (request) => {
      const db = store.db;
      const main = readPreferences(store).general.rootPersonId;
      const ref = request.query.ref ?? defaultRoot(db, main);
      return compactTree(db, ref ?? null, request.query.top ?? null);
    });
  };
