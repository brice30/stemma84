/**
 * Contrôle des données : cherche dans tout l'arbre les doublons, les
 * personnes et branches isolées, les liens douteux, les dates impossibles
 * entre personnes et les rubriques vides ou mal importées.
 *
 * Rien n'est enregistré : l'analyse est refaite à chaque demande, elle est donc
 * toujours à jour après une modification. Chaque problème porte un code ; le
 * texte et l'explication (pourquoi c'est un problème) sont dans l'interface
 * (textes checks.<code>), avec les chiffres de `values`.
 */
import type { DatabaseSync } from "node:sqlite";
import { checkFamily, checkPerson, parseGedcomDate, sourceTitleParts, type CheckedPerson, type ConsistencyThresholds } from "@stemma84/core";
import { surnameVariants, type Variants } from "../persons/surnames.ts";
import { emptyUnions } from "../persons/empty-unions.ts";
import { multipleBirths } from "../persons/births.ts";
import { citationSubjects } from "../sources/titles.ts";
import { duplicateSources } from "../sources/duplicates.ts";

export type CheckCategory = "duplicates" | "links" | "dates" | "data";
export type CheckSeverity = "error" | "warning" | "info";

export interface Finding {
  /** Identifiant stable du problème (pour l'ignorer). */
  key: string;
  code: string;
  category: CheckCategory;
  severity: CheckSeverity;
  /** Personnes concernées, la première étant la plus probablement à corriger. */
  personIds: string[];
  sourceId?: string;
  /** Sources concernées, à ouvrir depuis l'écran. */
  sources?: { id: string; title: string }[];
  familyId?: string;
  /** Couple saisi deux fois : le premier des deux, celui qu'on garde en les réunissant. */
  otherFamilyId?: string;
  eventId?: string;
  values: Record<string, number | string>;
}

const BIRTH = ["BIRT", "CHR", "BAPM"];
const DEATH = ["DEAT", "BURI", "CREM"];
/** Événements qui peuvent avoir lieu après le décès. */
const AFTER_DEATH_OK = ["DEAT", "BURI", "CREM", "PROB", "WILL", "EVEN", "FACT", "NOTE"];

/** Minuscules sans accents ni ponctuation, pour comparer les noms. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

interface Person {
  id: string;
  sex: "M" | "F" | "U";
  surname: string;
  given: string;
  events: EventRow[];
}
interface EventRow {
  id: string;
  type: string;
  label: string | null;
  date: string | null;
  sort: string | null;
  placeId: string | null;
  details: string | null;
  notes: string | null;
  citations: number;
}
interface Family {
  id: string;
  partners: string[];
  children: { id: string; relation: string }[];
  events: EventRow[];
}

type Add = (f: Omit<Finding, "key"> & { key?: string }) => void;
const key = (code: string, ...ids: (string | undefined)[]) => [code, ...ids.filter(Boolean).sort()].join(":");
const yearOf = (date: string | null) => {
  const d = parseGedcomDate(date);
  return d?.earliest != null && d.latest != null && d.latest - d.earliest < 400 ? new Date(d.earliest * 86_400_000).getUTCFullYear() : null;
};
/** Bornes d'une date en jours (null si inconnue). */
const range = (date: string | null) => {
  const d = parseGedcomDate(date);
  return d && (d.earliest !== null || d.latest !== null) ? { min: d.earliest, max: d.latest } : null;
};

function load(db: DatabaseSync): { persons: Map<string, Person>; families: Family[] } {
  const persons = new Map<string, Person>();
  for (const p of db
    .prepare(
      `SELECT p.id, p.sex, n.surname, n.given FROM persons p
       LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL
       WHERE p.deleted_at IS NULL`,
    )
    .all() as Row[]) {
    persons.set(String(p.id), { id: String(p.id), sex: (p.sex as Person["sex"]) ?? "U", surname: str(p.surname) ?? "", given: str(p.given) ?? "", events: [] });
  }
  const citations = new Map<string, number>();
  for (const c of db.prepare("SELECT event_id, COUNT(*) AS n FROM citations WHERE deleted_at IS NULL AND event_id IS NOT NULL GROUP BY event_id").all() as Row[]) {
    citations.set(String(c.event_id), Number(c.n));
  }
  const families = new Map<string, Family>();
  for (const f of db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL").all() as Row[]) {
    const partners = [str(f.partner1_id), str(f.partner2_id)].filter((x): x is string => x !== null && persons.has(x));
    families.set(String(f.id), { id: String(f.id), partners, children: [], events: [] });
  }
  for (const c of db.prepare("SELECT family_id, child_id, relation FROM family_children WHERE deleted_at IS NULL").all() as Row[]) {
    const family = families.get(String(c.family_id));
    if (family && persons.has(String(c.child_id))) family.children.push({ id: String(c.child_id), relation: String(c.relation) });
  }
  for (const e of db
    .prepare("SELECT id, type, label, person_id, family_id, date_gedcom, date_sort, place_id, details, notes FROM events WHERE deleted_at IS NULL")
    .all() as Row[]) {
    const event: EventRow = {
      id: String(e.id),
      type: String(e.type),
      label: str(e.label),
      date: str(e.date_gedcom),
      // Une date tapée d'un bloc (« 14051989 »), acceptée jusqu'à la version 0.29.3, est illisible.
      sort: /\d{5}/.test(String(e.date_gedcom ?? "")) ? null : str(e.date_sort),
      placeId: str(e.place_id),
      details: str(e.details),
      notes: str(e.notes),
      citations: citations.get(String(e.id)) ?? 0,
    };
    if (e.person_id) persons.get(String(e.person_id))?.events.push(event);
    else if (e.family_id) families.get(String(e.family_id))?.events.push(event);
  }
  return { persons, families: [...families.values()] };
}

/** Première date trouvée parmi les types, dans l'ordre (naissance avant baptême). */
function firstDate(events: EventRow[], types: string[]): string | null {
  for (const type of types) {
    const e = events.find((x) => x.type === type && x.date);
    if (e) return e.date;
  }
  return null;
}

export function analyse(db: DatabaseSync, thresholds: ConsistencyThresholds, mainPersonId: string | null): Finding[] {
  const { persons, families } = load(db);
  const findings: Finding[] = [];
  const add: Add = (f) => findings.push({ ...f, key: f.key ?? key(f.code, ...f.personIds, f.familyId, f.eventId) });
  const checked = new Map<string, CheckedPerson>();
  for (const p of persons.values()) checked.set(p.id, { id: p.id, sex: p.sex, birth: firstDate(p.events, BIRTH), death: firstDate(p.events, DEATH) });

  // --- Chaque personne ---------------------------------------------------
  for (const p of persons.values()) {
    if (!p.surname.trim() && !p.given.trim()) add({ code: "no_name", category: "data", severity: "warning", personIds: [p.id], values: {} });
    if (p.sex === "U") add({ code: "sex_unknown", category: "data", severity: "info", personIds: [p.id], values: {} });
    for (const [code, type] of [
      ["several_births", "BIRT"],
      ["several_deaths", "DEAT"],
      ["several_burials", "BURI"],
    ] as const) {
      const count = p.events.filter((e) => e.type === type).length;
      if (count > 1) add({ code, category: "duplicates", severity: "error", personIds: [p.id], values: { count } });
    }
    // Même événement saisi deux fois (même type, même date, même lieu).
    const seen = new Map<string, EventRow>();
    for (const e of p.events) {
      if (["BIRT", "DEAT", "BURI"].includes(e.type)) continue;
      const k = `${e.type}|${e.label ?? ""}|${e.date ?? ""}|${e.placeId ?? ""}`;
      if (seen.has(k) && (e.date || e.placeId || e.label)) {
        add({ code: "duplicate_event", category: "duplicates", severity: "warning", personIds: [p.id], eventId: e.id, values: { type: e.type } });
      } else seen.set(k, e);
    }
    for (const w of checkPerson(checked.get(p.id)!, thresholds)) {
      add({ code: w.code, category: "dates", severity: w.code === "death_before_birth" ? "error" : "warning", personIds: w.personIds, values: w.values });
    }
    // Un événement daté après le décès ou l'inhumation.
    const end = range(firstDate(p.events, ["BURI", "CREM", "DEAT"]));
    if (end?.max != null) {
      for (const e of p.events) {
        if (AFTER_DEATH_OK.includes(e.type)) continue;
        const r = range(e.date);
        if (r?.min != null && r.min > end.max) {
          add({ code: "event_after_death", category: "dates", severity: "error", personIds: [p.id], eventId: e.id, values: { type: e.type, days: r.min - end.max } });
        }
      }
    }
    checkEvents(p.events, [p.id], add);
  }

  // --- Couples -------------------------------------------------------------
  const couples = new Map<string, string>();
  const parentFamilies = new Map<string, string[]>();
  const empty = emptyUnions(db);
  for (const f of families) {
    if (empty.has(f.id)) add({ code: "empty_union", category: "links", severity: "warning", personIds: f.partners, familyId: f.id, values: {} });
    if (f.partners.length === 2) {
      const pair = [...f.partners].sort().join("|");
      const other = couples.get(pair);
      if (other) add({ code: "duplicate_couple", category: "duplicates", severity: "error", personIds: f.partners, familyId: f.id, otherFamilyId: other, values: {} });
      else couples.set(pair, f.id);
      const [a, b] = f.partners.map((id) => persons.get(id)!);
      if (a!.sex !== "U" && a!.sex === b!.sex && f.children.length > 0) {
        add({ code: "parents_same_sex", category: "links", severity: "warning", personIds: f.partners, familyId: f.id, values: {} });
      }
    }
    const marriages = f.events.filter((e) => e.type === "MARR").length;
    if (marriages > 1) add({ code: "several_marriages", category: "duplicates", severity: "warning", personIds: f.partners, familyId: f.id, values: { count: marriages } });
    if (f.partners.length === 0 && f.children.length > 0) {
      add({ code: "family_without_parents", category: "links", severity: "info", personIds: f.children.map((c) => c.id), familyId: f.id, values: {} });
    }
    const counted = new Set<string>();
    for (const c of f.children) {
      if (counted.has(c.id)) add({ code: "child_twice", category: "duplicates", severity: "error", personIds: [c.id], familyId: f.id, values: {} });
      counted.add(c.id);
      if (f.partners.includes(c.id)) add({ code: "own_parent", category: "links", severity: "error", personIds: [c.id], familyId: f.id, values: {} });
      if (c.relation === "biological" || c.relation === "unknown") parentFamilies.set(c.id, [...(parentFamilies.get(c.id) ?? []), f.id]);
    }
    // Contrôles d'âges entre parents, enfants et conjoints.
    const people = f.partners.map((id) => checked.get(id)!);
    const father = people.find((p) => p.sex === "M") ?? (people.length === 2 && people[0]!.sex !== "F" ? people[0]! : null);
    const mother = people.find((p) => p !== father && p.sex !== "M") ?? null;
    for (const w of checkFamily(
      { father: father ?? null, mother, union: firstDate(f.events, ["MARR", "MARB", "MARC", "MARL"]), children: f.children.map((c) => checked.get(c.id)!) },
      thresholds,
    )) {
      const severe = ["married_before_birth", "married_after_death", "born_after_mother_death", "parent_too_young"].includes(w.code);
      add({ code: w.code, category: "dates", severity: severe ? "error" : "warning", personIds: w.personIds, familyId: f.id, values: w.values });
    }
    checkEvents(f.events, f.partners, add, f.id);
  }
  for (const [child, list] of parentFamilies) {
    if (list.length > 1) add({ code: "two_biological_families", category: "links", severity: "warning", personIds: [child], values: { count: list.length } });
  }

  findDuplicates(persons, families, surnameVariants(db), add);
  findIsolated(persons, families, mainPersonId, add);
  findUnrelatedCitations(db, add);
  for (const d of duplicateSources(db)) {
    add({
      code: "duplicate_sources",
      category: "duplicates",
      severity: "warning",
      personIds: d.personIds,
      sources: d.sources,
      values: { callNumber: d.callNumber, view: d.view, count: d.sources.length },
      key: key("duplicate_sources", ...d.sources.map((s) => s.id)),
    });
  }
  return findings;
}

/** Rubriques vides et dates non comprises (souvent un import GEDCOM imparfait). */
function checkEvents(events: EventRow[], personIds: string[], add: Add, familyId?: string) {
  for (const e of events) {
    if (e.date && !e.sort) add({ code: "unreadable_date", category: "data", severity: "warning", personIds, familyId, eventId: e.id, values: { date: e.date } });
    const empty = !e.date && !e.placeId && !e.details && !e.notes && !e.label && e.citations === 0;
    // Une profession ou un fait sans rien n'a pas de sens ; un décès sans date reste une information (« décédé »).
    if (empty && !["DEAT", "BURI", "MARR"].includes(e.type)) {
      add({ code: "empty_event", category: "data", severity: "info", personIds, familyId, eventId: e.id, values: { type: e.type } });
    }
  }
}

/**
 * Source citée par des événements sans rapport : plusieurs citations du type
 * d'événement que la source prouve (deux mariages pour un acte de mariage)
 * nomment des personnes différentes. L'une est sans doute une erreur.
 *
 * Seules les preuves directes comptent : un acte de mariage donne aussi la
 * naissance des époux, un acte de naissance celle des parents (preuves
 * indirectes). Deux exceptions, où un acte concerne plusieurs personnes : les
 * jumeaux déclarés ensemble (naissance ou baptême) et les recensements. Les
 * personnes de la citation qui ne donne pas le titre viennent en premier ;
 * `chosen` dit si le titre a pu être choisi d'après les noms qu'il porte.
 */
function findUnrelatedCitations(db: DatabaseSync, add: Add) {
  // Numéro de la naissance multiple de chaque enfant, calculé seulement si une source le demande.
  let births: Map<string, number> | null = null;
  const birthOf = (personId: string | undefined) => {
    births ??= new Map(multipleBirths(db).flatMap((m, i) => (m.status === "dismissed" ? [] : m.members.map((id) => [id, i] as const))));
    return personId === undefined ? undefined : births.get(personId);
  };
  const sources = db
    .prepare(
      `SELECT s.id, s.title, s.title_original FROM sources s
       WHERE s.deleted_at IS NULL
         AND (SELECT COUNT(*) FROM citations c WHERE c.source_id = s.id AND c.deleted_at IS NULL AND c.evidence = 'direct' AND c.event_id IS NOT NULL) > 1`,
    )
    .all() as { id: string; title: string; title_original: string | null }[];
  for (const s of sources) {
    const direct = citationSubjects(db, s.id).filter((c) => c.evidence === "direct");
    const parts = sourceTitleParts(s.title, direct, s.title_original);
    if (!parts || parts.conflict.length < 2) continue;
    const type = parts.conflict[0]!.eventType ?? "";
    if (type === "CENS") continue;
    if (BIRTH.includes(type)) {
      // Des jumeaux ne comptent que pour une déclaration ; un enfant étranger à leur naissance reste signalé.
      const declarations = new Set(parts.conflict.map((c) => birthOf(c.personIds?.[0]) ?? c));
      if (declarations.size < 2) continue;
    }
    const others = parts.conflict.filter((c) => c !== parts.citation);
    const ordered = [...others, ...(parts.citation ? [parts.citation] : [])];
    const personIds = [...new Set(ordered.flatMap((c) => c.personIds ?? []))];
    add({
      code: "unrelated_citations",
      category: "links",
      severity: "warning",
      personIds: personIds.slice(0, 12),
      sourceId: s.id,
      sources: [{ id: s.id, title: s.title }],
      values: { source: s.title, type, count: parts.conflict.length, chosen: parts.citation ? "yes" : "no" },
      key: key("unrelated_citations", s.id),
    });
  }
}

/**
 * Doublons possibles : même nom (ou une variante confirmée) et mêmes prénoms, et en plus même année de
 * naissance, ou même année de décès, ou mêmes parents. Deux années de
 * naissance connues et différentes écartent le doublon (homonymes).
 */
function findDuplicates(persons: Map<string, Person>, families: Family[], variants: Variants, add: Add) {
  const parentsOf = new Map<string, string>();
  for (const f of families) for (const c of f.children) parentsOf.set(c.id, f.partners.slice().sort().join("|") || f.id);
  const groups = new Map<string, Person[]>();
  for (const p of persons.values()) {
    const name = `${variants.key(p.surname)}|${fold(p.given)}`;
    if (name === "|" || !fold(p.given)) continue;
    groups.set(name, [...(groups.get(name) ?? []), p]);
  }
  for (const group of groups.values()) {
    if (group.length < 2 || group.length > 60) continue;
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i]!;
        const b = group[j]!;
        if (a.sex !== "U" && b.sex !== "U" && a.sex !== b.sex) continue;
        const ba = yearOf(firstDate(a.events, BIRTH));
        const bb = yearOf(firstDate(b.events, BIRTH));
        if (ba !== null && bb !== null && Math.abs(ba - bb) > 1) continue;
        const da = yearOf(firstDate(a.events, DEATH));
        const dB = yearOf(firstDate(b.events, DEATH));
        if (da !== null && dB !== null && Math.abs(da - dB) > 1) continue;
        const sameParents = parentsOf.has(a.id) && parentsOf.get(a.id) === parentsOf.get(b.id);
        const reason = ba !== null && bb !== null ? "birth" : da !== null && dB !== null ? "death" : sameParents ? "parents" : null;
        if (!reason) continue;
        add({ code: "possible_duplicate", category: "duplicates", severity: "warning", personIds: [a.id, b.id], values: { reason } });
      }
    }
  }
}

/**
 * Personnes et branches isolées : groupes de personnes reliées entre elles
 * (parents, conjoints, enfants) mais à personne de l'arbre principal, celui de
 * l'individu principal (ou, à défaut, le plus grand).
 */
function findIsolated(persons: Map<string, Person>, families: Family[], mainPersonId: string | null, add: Add) {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let y = x;
    while (parent.get(y) !== root) {
      const next = parent.get(y)!;
      parent.set(y, root);
      y = next;
    }
    return root;
  };
  for (const id of persons.keys()) parent.set(id, id);
  for (const f of families) {
    const members = [...f.partners, ...f.children.map((c) => c.id)];
    for (let i = 1; i < members.length; i++) {
      const a = find(members[0]!);
      const b = find(members[i]!);
      if (a !== b) parent.set(a, b);
    }
  }
  const groups = new Map<string, string[]>();
  for (const id of persons.keys()) groups.set(find(id), [...(groups.get(find(id)) ?? []), id]);
  if (groups.size < 2) return;
  const mainRoot = mainPersonId && persons.has(mainPersonId) ? find(mainPersonId) : [...groups.entries()].sort((a, b) => b[1].length - a[1].length)[0]![0];
  for (const [root, members] of groups) {
    if (root === mainRoot) continue;
    if (members.length === 1) add({ code: "isolated_person", category: "links", severity: "info", personIds: members, values: {} });
    else {
      const sorted = members.sort();
      add({ code: "isolated_branch", category: "links", severity: "info", personIds: sorted.slice(0, 12), values: { count: members.length }, key: key("isolated_branch", sorted[0]) });
    }
  }
}
