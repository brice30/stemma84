/**
 * Un recensement saisi par foyer : ce que l'écran envoie, vérifié, puis enregistré.
 *
 * Mêmes règles que la saisie d'un acte (acts/apply.ts) : joué à blanc sur une copie
 * pour la liste à vérifier, puis pour de bon ; rien n'est écrasé en silence.
 *
 *   - La première ligne est le chef de ménage. Chaque ligne est une fiche choisie, une
 *     nouvelle fiche, ou un nom gardé dans le ménage seulement (domestique, pensionnaire).
 *   - Chaque fiche reçoit un événement CENS (date, adresse, âge) et ses métiers, qui
 *     citent le recensement. Celui qu'elle a déjà cette année-là est complété.
 *   - Une naissance inconnue est estimée, sauf refus ; une naissance connue ne change pas.
 *   - Un lien de parenté n'est créé que si l'utilisateur l'a coché ou choisi (`links`).
 *   - `householdId` : un foyer déjà enregistré que l'on corrige (acts/household-edit.ts).
 */
import type { DatabaseSync } from "node:sqlite";
import {
  ageAt,
  ageDisagrees,
  birthFromAge,
  dateSortKey,
  DOCUMENT_WORDS,
  fold,
  householdKind,
  longDate,
  parseAgeInput,
  parentsNotHead,
  parseDateInput,
  placeShortLabel,
  relationSex,
  splitOccupations,
  spouseOfAnother,
  suggestSourceTitle,
  type HouseholdKind,
  type Preferences,
} from "@stemma84/core";
import { deleteRow, exists, insertRow, updateRow, type Values } from "../tree/write.ts";
import { Invalid, names, placeFor, text, type Body } from "../routes/edit.ts";
import { addChild, ancestors, createPerson, fillPlace, newFamily, parentFamilies, roles, type FamilyRow } from "../routes/family.ts";
import { createSource } from "../routes/sources.ts";
import { BIRTH, DEATH } from "../persons/record.ts";
import { householdOf, readHouseholds, yearOfDate } from "../census/households.ts";
import { HouseholdCorrection, relationNote } from "./household-edit.ts";
import type { Sex } from "./entry.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export interface HouseholdMember {
  key: string;
  personId: string | null;
  surname: string | null;
  given: string | null;
  sex: Sex;
  age: string | null;
  birthYear: number | null;
  occupation: string | null;
  relation: string | null;
  kind: HouseholdKind;
  /** « femme Lesbros » : la ligne de son conjoint, quand ce n'est pas le chef. */
  spouseOf: string | null;
  /** « leur fils » après un autre couple : les lignes de ses parents, quand ce n'est pas le chef. */
  parents: string[];
  /** Sans fiche choisie : en créer une, ou garder le nom seul. */
  record: boolean;
}
export interface HouseholdEntry {
  /** Foyer déjà enregistré, à corriger. */
  householdId: string | null;
  date: string;
  typedDate: string;
  place: Body | null;
  placeDetail: string | null;
  notes: string | null;
  sourceId: string | null;
  newSource: Body | null;
  mediaId: string | null;
  previous: string | null;
  members: HouseholdMember[];
  births: Record<string, boolean>;
  /**
   * Liens de parenté cochés : identifiant du lien → true. « b.spouse », « c.head » : ceux que
   * la liste écrit. « c.child.a » (c est l'enfant de a), « b.spouse.a » : entre deux lignes choisies.
   */
  links: Record<string, boolean>;
}

const object = (v: unknown): Body | null => {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object" || Array.isArray(v)) throw new Invalid();
  return v as Body;
};
const flags = (v: unknown) => Object.fromEntries(Object.entries(object(v) ?? {}).filter(([, x]) => typeof x === "boolean")) as Record<string, boolean>;

/** Une ligne du tableau ; la première, sans lien écrit, est le chef. */
export function readMember(raw: unknown, index: number): HouseholdMember {
  const m = object(raw) ?? {};
  const key = text(m.key, 40) ?? `m${index + 1}`;
  if (!/^[a-zA-Z0-9_-]+$/.test(key)) throw new Invalid();
  const relation = text(m.relation, 100);
  const kind = index === 0 ? "head" : householdKind(relation);
  const typedAge = text(m.age, 60);
  const age = parseAgeInput(typedAge) || null;
  const birthYear = m.birthYear === undefined || m.birthYear === null || m.birthYear === "" ? null : Number(m.birthYear);
  if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1000 || birthYear > 2200)) throw new Invalid("census_birth_year");
  const sex = ["M", "F"].includes(m.sex as string) ? (m.sex as Sex) : (relationSex(relation) ?? "U");
  return {
    key,
    personId: text(m.personId, 100),
    surname: text(m.surname, 200),
    given: text(m.given, 200),
    sex,
    age,
    birthYear,
    occupation: text(m.occupation, 200),
    relation,
    kind,
    spouseOf: null,
    parents: [],
    record: typeof m.record === "boolean" ? m.record : kind !== "other",
  };
}

/** Les lignes ensemble : la femme ou l'enfant d'un autre que le chef ne sont pas les siens. */
export function settleKin(members: HouseholdMember[]): void {
  const others = members.map((_, i) => spouseOfAnother(members, i));
  const parents = members.map((_, i) => parentsNotHead(members, i));
  others.forEach((at, i) => {
    if (at !== null) Object.assign(members[i]!, { kind: "family", spouseOf: members[at]?.key ?? null });
  });
  parents.forEach((p, i) => {
    if (p) Object.assign(members[i]!, { kind: "family", parents: [p.father, p.mother].flatMap((at) => (at === null ? [] : [members[at]!.key])) });
  });
}

export function readHousehold(body: Body, prefs: Preferences): HouseholdEntry {
  const typedDate = text(body.date, 100) ?? "";
  const date = parseDateInput(typedDate, prefs.entry.dateOrder);
  if (date === null) throw new Invalid("date_unreadable");
  if (!date || !dateSortKey(date)) throw new Invalid("census_date_required");
  if (!Array.isArray(body.members) || body.members.length > 100) throw new Invalid();
  const members = body.members.map(readMember);
  settleKin(members);
  if (new Set(members.map((m) => m.key)).size !== members.length) throw new Invalid();
  if (members.length === 0) throw new Invalid("census_members_required");
  if (members.some((m) => !m.personId && !m.surname && !m.given)) throw new Invalid("act_name_missing");
  const chosen = members.map((m) => m.personId).filter(Boolean);
  if (new Set(chosen).size !== chosen.length) throw new Invalid("act_same_person");
  const source = object(body.source) ?? {};
  const sourceId = text(source.id, 100);
  const newSource = object(source.new);
  if ((sourceId === null) === (newSource === null)) throw new Invalid();
  const place = object(body.place);
  const householdId = text(body.householdId, 100);
  if (householdId && !sourceId) throw new Invalid();
  return {
    householdId,
    date,
    typedDate,
    place: place && (text(place.placeId, 100) || text(place.placeName, 200)) ? place : null,
    placeDetail: place ? text(place.placeDetail, 200) : null,
    notes: text(body.notes, 10000),
    sourceId,
    newSource,
    mediaId: newSource ? text(body.mediaId, 100) : null,
    previous: text(body.previous, 110),
    members,
    births: flags(body.births),
    links: flags(body.links),
  };
}

/** Un lien de parenté que le recensement suggère, à cocher. */
export interface KinLink {
  id: string;
  kind: "spouse" | "child";
  /** « child_of_spouse » : la liste ne dit que « enfant du chef ». */
  weak: boolean;
  name: string;
  of: string;
  accepted: boolean;
}
export interface HouseholdBirth {
  key: string;
  name: string;
  /** Âge écrit ; null quand c'est l'année qui est écrite. */
  age: string | null;
  date: string;
  accepted: boolean;
}
export interface HouseholdWarning {
  code: "age" | "birth_year" | "census_dead" | "census_sex" | "census_kept" | "census_elsewhere" | "census_other_parent" | "census_left" | "census_event_left" | "kin_known" | "kin_other_parent" | "kin_loop" | "siblings";
  name: string;
  age?: string;
  birth?: string;
  names?: string[];
}
export interface AppliedHousehold {
  householdId: string;
  sourceId: string;
  /** Fiche à ouvrir ensuite : le chef, sinon le premier qui en a une. */
  personId: string | null;
  births: HouseholdBirth[];
  warnings: HouseholdWarning[];
  links: KinLink[];
}

/** Une commune telle que l'écran l'écrit (« Vienne (38) »). */
const placeLabel = (db: DatabaseSync, id: string): string => {
  const p = db.prepare("SELECT name, department_code, country FROM places WHERE id = ?").get(id) as Row;
  return placeShortLabel({ name: String(p.name), departmentCode: str(p.department_code) ?? undefined, country: str(p.country) ?? undefined });
};
/** N'écrit que les colonnes qui changent : l'historique ne montre que la correction. */
function changeRow(db: DatabaseSync, table: string, before: Row, next: Values): void {
  const v = Object.fromEntries(Object.entries(next).filter(([c, x]) => str(before[c]) !== str(x)).map(([c, x]) => [c, x ?? null])) as Values;
  if (Object.keys(v).length) updateRow(db, table, String(before.id), v);
}

export function applyHousehold(db: DatabaseSync, entry: HouseholdEntry, prefs: Preferences): AppliedHousehold {
  const { date } = entry;
  const format = names(prefs);
  const direct = prefs.entry.citation.evidence;
  const sort = dateSortKey(date)!;
  const censusYear = Number(sort.slice(0, 4));
  const births: HouseholdBirth[] = [];
  const warnings: HouseholdWarning[] = [];
  const links: KinLink[] = [];
  const correction = entry.householdId ? new HouseholdCorrection(db, entry.householdId) : null;

  const nameOf = (id: string) => {
    const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position LIMIT 1").get(id) as Row | undefined;
    return n ? `${n.given} ${n.surname}`.trim() || "?" : "?";
  };
  const written = (m: HouseholdMember) => ({ given: m.given && format.given(m.given), surname: m.surname && format.surname(m.surname) });

  // ------------------------------------------------------------ Les personnes
  const ids = new Map<string, string>();
  for (const m of entry.members) {
    if (!m.personId) {
      if (m.record) ids.set(m.key, createPerson(db, prefs, { given: m.given, surname: m.surname, sex: m.sex }, null));
      continue;
    }
    if (!exists(db, "persons", m.personId)) throw new Invalid("not_found");
    ids.set(m.key, m.personId);
    // Une fiche choisie garde son nom : seul un nom ou un sexe manquant est complété.
    const n = db.prepare("SELECT id, given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(m.personId) as Row | undefined;
    const w = written(m);
    if (n) {
      const empty: Values = { ...(w.given && !n.given ? { given: w.given } : {}), ...(w.surname && !n.surname ? { surname: w.surname } : {}) };
      if (Object.keys(empty).length) updateRow(db, "person_names", String(n.id), empty);
    }
    const sex = String((db.prepare("SELECT sex FROM persons WHERE id = ?").get(m.personId) as Row).sex);
    if (sex === "U" && m.sex !== "U") updateRow(db, "persons", m.personId, { sex: m.sex });
    else if (m.sex !== "U" && sex !== m.sex) warnings.push({ code: "census_sex", name: nameOf(m.personId) });
    const death = (db.prepare(`SELECT date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL AND date_gedcom IS NOT NULL AND type IN (${DEATH.map(() => "?").join(",")}) ORDER BY date_sort LIMIT 1`).get(m.personId, ...DEATH) as Row | undefined)?.date_gedcom;
    const died = yearOfDate(str(death));
    if (died !== null && died < censusYear) warnings.push({ code: "census_dead", name: nameOf(m.personId), birth: String(death) });
  }

  // ---------------------------------------------------------------- La source
  let sourceId: string;
  if (entry.sourceId) {
    sourceId = entry.sourceId;
    const s = db.prepare("SELECT document_date_gedcom, kind FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId) as Row | undefined;
    if (!s) throw new Invalid("source_not_found");
    if (correction && correction.household.source_id !== sourceId) throw new Invalid();
    if (!correction && db.prepare("SELECT 1 FROM census_households WHERE source_id = ? AND deleted_at IS NULL").get(sourceId)) throw new Invalid("census_exists");
    // Corriger la date du foyer corrige celle de l'acte, si elle en venait.
    const followed = correction && s.document_date_gedcom === correction.household.date_gedcom && s.document_date_gedcom !== date;
    const v: Values = { ...(!s.document_date_gedcom || followed ? { document_date_gedcom: date, document_date_sort: sort } : {}), ...(s.kind === "other" ? { kind: "census" } : {}) };
    if (Object.keys(v).length) updateRow(db, "sources", sourceId, v);
  } else {
    const head = entry.members[0]!;
    const headId = ids.get(head.key);
    const n = headId ? (db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(headId) as Row | undefined) : undefined;
    const who = n ? { surname: String(n.surname), given: String(n.given) } : { surname: written(head).surname ?? "", given: written(head).given ?? "" };
    sourceId = createSource(db, { ...entry.newSource, title: suggestSourceTitle(DOCUMENT_WORDS.CENS!, [who]), titleAuto: true, kind: "census", documentDate: entry.typedDate }, prefs);
  }
  const cite = (eventId: string, evidence: string) => {
    if (db.prepare("SELECT 1 FROM citations WHERE source_id = ? AND event_id = ? AND deleted_at IS NULL").get(sourceId, eventId)) return;
    insertRow(db, "citations", { source_id: sourceId, event_id: eventId, person_id: null, family_id: null, quality: 3, evidence });
  };

  // --------------------------------------------------------------- Le ménage
  const typedPlace = entry.place ? placeFor(db, entry.place, prefs) : null;
  // La commune n'a pas été retouchée : la même, même si une autre porte le même nom.
  const oldPlace = str(correction?.household.place_id);
  const placeId = typedPlace && oldPlace && placeLabel(db, typedPlace) === placeLabel(db, oldPlace) ? oldPlace : typedPlace;
  if (correction) warnings.push(...correction.apply({ date, sort, placeId, placeDetail: entry.placeDetail, members: entry.members }, nameOf));
  const groups = readHouseholds(db);
  const previous = householdOf(groups, entry.previous);
  if (entry.previous && (!previous || previous.year >= censusYear)) throw new Invalid("census_previous");
  const described: Values = {
    source_id: sourceId,
    date_gedcom: date,
    date_sort: sort,
    place_id: placeId,
    place_detail: entry.placeDetail,
    notes: entry.notes,
    previous_id: previous?.householdId ?? null,
    previous_event_id: previous && !previous.householdId ? previous.key.slice(2) : null,
  };
  let householdId: string;
  if (correction) {
    householdId = entry.householdId!;
    const h = correction.household;
    // Le même foyer précédent, désigné par un autre de ses événements : rien ne change.
    if (previous && h.previous_event_id && householdOf(groups, `e:${h.previous_event_id}`) === previous) described.previous_event_id = String(h.previous_event_id);
    changeRow(db, "census_households", h, described);
    // Un foyer plus récent qui le suivait ne peut plus le suivre si sa date l'a dépassé.
    for (const n of db.prepare("SELECT id FROM census_households WHERE previous_id = ? AND deleted_at IS NULL AND substr(date_sort, 1, 4) <= ?").all(householdId, sort.slice(0, 4))) updateRow(db, "census_households", String(n.id), { previous_id: null });
  } else householdId = insertRow(db, "census_households", described);

  const mergedPlace = (id: string) => str((db.prepare("SELECT merged_into_id FROM places WHERE id = ?").get(id) as Row | undefined)?.merged_into_id) ?? id;
  const samePlace = (a: string, b: string) => mergedPlace(a) === mergedPlace(b);

  /** L'événement CENS de la personne : celui de cette année-là s'il n'est pas ailleurs, sinon un nouveau. */
  const census = (m: HouseholdMember, id: string): string => {
    const already = correction?.censusEvent(id);
    if (already) return already;
    const note = relationNote(m.relation, m.kind === "head");
    const v: Values = { date_gedcom: date, date_sort: sort, place_id: placeId, place_detail: entry.placeDetail, age: m.age, notes: note };
    const sameYear = (db.prepare("SELECT * FROM events WHERE person_id = ? AND type = 'CENS' AND deleted_at IS NULL AND substr(date_sort, 1, 4) = ? ORDER BY created_at, rowid").all(id, sort.slice(0, 4)) as Row[]);
    const known = sameYear.find((e) => !placeId || !e.place_id || samePlace(String(e.place_id), placeId));
    if (!known) {
      if (sameYear.length) warnings.push({ code: "census_elsewhere", name: nameOf(id) });
      return insertRow(db, "events", { person_id: id, type: "CENS", ...v, research_state: "done" });
    }
    const missing = Object.fromEntries(Object.entries(v).filter(([c, x]) => x !== null && !str(known[c]))) as Values;
    if (known.research_state !== "done") missing.research_state = "done";
    if (note && known.notes && !String(known.notes).includes(note)) missing.notes = `${known.notes}\n${note}`;
    if (Object.keys(missing).length) updateRow(db, "events", String(known.id), missing);
    const differs = (entry.placeDetail && known.place_detail && fold(String(known.place_detail)) !== fold(entry.placeDetail)) || (m.age && known.age && known.age !== m.age);
    if (differs) warnings.push({ code: "census_kept", name: nameOf(id) });
    return String(known.id);
  };
  /** Un métier que la fiche a déjà, à cette date ou sans date, est complété ; sinon il s'ajoute. */
  const occupation = (id: string, label: string, age: string | null) => {
    const rows = (db.prepare("SELECT * FROM events WHERE person_id = ? AND type = 'OCCU' AND deleted_at IS NULL ORDER BY created_at, rowid").all(id) as Row[]).filter((e) => fold(str(e.label) ?? "") === fold(label));
    const known = rows.find((e) => e.date_gedcom === date) ?? rows.find((e) => !e.date_gedcom);
    if (known) {
      const v: Values = { ...(!known.date_gedcom ? { date_gedcom: date, date_sort: sort } : {}), ...(age && !known.age ? { age } : {}) };
      if (Object.keys(v).length) updateRow(db, "events", String(known.id), v);
      cite(String(known.id), direct);
    } else cite(insertRow(db, "events", { person_id: id, type: "OCCU", label, date_gedcom: date, date_sort: sort, age, research_state: "none" }), direct);
  };
  const birth = (m: HouseholdMember, id: string) => {
    if (!m.age && !m.birthYear) return;
    const rows = db.prepare(`SELECT id, type, date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL AND type IN (${BIRTH.map(() => "?").join(",")}) ORDER BY created_at, rowid`).all(id, ...BIRTH) as Row[];
    const knownRow = BIRTH.map((tag) => rows.find((r) => r.type === tag && r.date_gedcom)).find(Boolean);
    const known = str(knownRow?.date_gedcom);
    const estimated = m.birthYear ? String(m.birthYear) : birthFromAge(m.age, date);
    // Une naissance que seul ce foyer avait estimée peut suivre l'âge corrigé.
    const ours = knownRow && estimated && estimated !== known && correction?.isOurEstimate(id, knownRow) ? knownRow : null;
    if (known && !ours) {
      const year = yearOfDate(known);
      if (m.birthYear ? year !== null && Math.abs(year - m.birthYear) > 2 : ageDisagrees(m.age, ageAt(known, date)))
        warnings.push(m.birthYear ? { code: "birth_year", name: nameOf(id), names: [String(m.birthYear)], birth: known } : { code: "age", name: nameOf(id), age: m.age!, birth: known });
      return;
    }
    if (!estimated) return;
    const accepted = entry.births[m.key] !== false;
    births.push({ key: m.key, name: nameOf(id), age: m.birthYear ? null : m.age, date: estimated, accepted });
    if (!accepted) return;
    const empty = ours ?? rows.find((r) => r.type === "BIRT");
    const v: Values = { date_gedcom: estimated, date_sort: dateSortKey(estimated) };
    const target = empty ? String(empty.id) : insertRow(db, "events", { person_id: id, type: "BIRT", ...v, research_state: prefs.entry.defaultResearchState });
    if (empty) updateRow(db, "events", target, v);
    cite(target, "indirect");
  };

  entry.members.forEach((m, position) => {
    const id = ids.get(m.key) ?? null;
    let eventId: string | null = null;
    if (id) {
      eventId = census(m, id);
      cite(eventId, direct);
      for (const label of splitOccupations(m.occupation)) if (!correction?.hadOccupation(id, label)) occupation(id, label, m.age);
      birth(m, id);
    }
    const w = written(m);
    const n = id && !w.given && !w.surname ? (db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(id) as Row | undefined) : undefined;
    const line: Values = {
      household_id: householdId,
      position,
      person_id: id,
      event_id: eventId,
      surname: w.surname ?? str(n?.surname),
      given: w.given ?? str(n?.given),
      sex: m.sex,
      age: m.age,
      birth_year: m.birthYear,
      occupation: m.occupation,
      relation: m.relation ?? (m.kind === "head" ? "chef de ménage" : null),
    };
    const old = correction?.lines[position];
    if (old) changeRow(db, "census_lines", old, line);
    else insertRow(db, "census_lines", line);
  });
  for (const l of correction?.lines.slice(entry.members.length) ?? []) deleteRow(db, "census_lines", String(l.id));

  // ------------------------------ Les liens de parenté : proposés, jamais d'office
  const couple = (a: string, b: string): string | null =>
    str((db.prepare("SELECT id FROM families WHERE deleted_at IS NULL AND ((partner1_id = ? AND partner2_id = ?) OR (partner1_id = ? AND partner2_id = ?)) ORDER BY created_at LIMIT 1").get(a, b, b, a) as Row | undefined)?.id);
  const sexOf = (id: string) => String((db.prepare("SELECT sex FROM persons WHERE id = ?").get(id) as Row).sex);
  /** Pose un lien et dit s'il est coché ; décoché d'avance. */
  const offer = (link: Omit<KinLink, "accepted">): boolean => {
    const accepted = entry.links[link.id] === true;
    links.push({ ...link, accepted });
    return accepted;
  };
  /** Les liens choisis à la main entre deux lignes qui ont une fiche. */
  const picked = Object.entries(entry.links).flatMap(([id, on]) => {
    const [a, kind, b, more] = id.split(".");
    const [x, y] = [ids.get(a!), ids.get(b ?? "")];
    return on && more === undefined && x && y && x !== y && (kind === "child" || kind === "spouse") ? [{ id, kind, a: x, b: y }] : [];
  });
  const marry = (a: string, b: string) => (sexOf(a) === "F" && sexOf(b) !== "F" ? newFamily(db, b, a, "married") : newFamily(db, a, b, "married"));
  const head = ids.get(entry.members[0]!.key);
  // Une seule ligne « épouse » : les suivantes peuvent être les femmes des fils.
  const spouseLine = entry.members.find((m) => m.kind === "spouse");
  const spouse = spouseLine && ids.get(spouseLine.key);
  if (head && spouse && !couple(head, spouse) && offer({ id: `${spouseLine.key}.spouse`, kind: "spouse", weak: false, name: nameOf(spouse), of: nameOf(head) })) newFamily(db, head, spouse, "married");
  for (const m of entry.members) {
    const [wife, husband] = [ids.get(m.key), ids.get(m.spouseOf ?? "")];
    if (wife && husband && !couple(wife, husband) && offer({ id: `${m.key}.spouse.${m.spouseOf}`, kind: "spouse", weak: false, name: nameOf(wife), of: nameOf(husband) })) marry(wife, husband);
  }
  for (const p of picked) {
    if (p.kind !== "spouse" || links.some((l) => l.id === p.id)) continue;
    if (couple(p.a, p.b)) warnings.push({ code: "kin_known", name: nameOf(p.a), names: [nameOf(p.b)] });
    else marry(p.a, p.b);
  }

  for (const m of entry.members) {
    const child = ids.get(m.key);
    if (!child) continue;
    const parents: string[] = [];
    /** Celui qui tient déjà cette place parmi les parents choisis ici. */
    const rival = (parent: string) => parents.find((p) => parents.length > 1 || (sexOf(p) !== "U" && sexOf(p) === sexOf(parent)));
    /** Le parent est-il à proposer ? Pas s'il l'est déjà, ni si l'enfant en a un autre à cette place. */
    const wanted = (parent: string | undefined, id: string, weak: boolean, chosen = false): void => {
      if (!parent || (!chosen && (parents.includes(parent) || rival(parent)))) return;
      if (ancestors(db, parent).has(child)) {
        if (chosen) warnings.push({ code: "kin_loop", name: nameOf(child), names: [nameOf(parent)] });
        return;
      }
      const families = parentFamilies(db, child);
      if (families.some((f) => f.partner1_id === parent || f.partner2_id === parent)) {
        if (chosen) warnings.push({ code: "kin_known", name: nameOf(child), names: [nameOf(parent)] });
        return;
      }
      const f = families[0];
      const side = sexOf(parent) === "F" ? "mother" : "father";
      const other = rival(parent) ?? (f && (roles(db, f)[side] ?? (f.partner1_id && f.partner2_id ? f.partner1_id : null)));
      if (other) {
        if (!weak) warnings.push({ code: chosen ? "kin_other_parent" : "census_other_parent", name: nameOf(child), names: [nameOf(other)] });
        return;
      }
      if (chosen || offer({ id, kind: "child", weak, name: nameOf(child), of: nameOf(parent) })) parents.push(parent);
    };
    const written = m.parents.map((key) => ({ id: `${m.key}.child.${key}`, parent: ids.get(key) }));
    for (const p of picked) if (p.kind === "child" && p.a === child && !written.some((w) => w.id === p.id)) wanted(p.b, p.id, false, true);
    written.forEach((w, i) => wanted(w.parent, w.id, i > 0));
    if (m.kind === "child") {
      wanted(head, `${m.key}.head`, false);
      wanted(spouse, `${m.key}.spouse`, true);
    }
    if (!parents.length) continue;
    const family = parentFamilies(db, child)[0];
    if (!family) {
      const [a, b] = parents as [string, string?];
      // Un seul parent : les enfants du même parent seul restent ensemble.
      const alone = () => str((db.prepare("SELECT id FROM families WHERE deleted_at IS NULL AND ((partner1_id = ?1 AND partner2_id IS NULL) OR (partner2_id = ?1 AND partner1_id IS NULL)) ORDER BY created_at LIMIT 1").get(a) as Row | undefined)?.id);
      addChild(db, (b ? couple(a, b) : alone()) ?? newFamily(db, a, b ?? null), child, "biological");
      continue;
    }
    for (const parent of parents) {
      const now = db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE id = ? AND deleted_at IS NULL").get(family.id) as unknown as FamilyRow | undefined;
      if (!now) throw new Invalid("already_linked");
      const siblings = (db.prepare("SELECT child_id FROM family_children WHERE family_id = ? AND child_id <> ? AND deleted_at IS NULL").all(now.id, child) as Row[]).map((x) => nameOf(String(x.child_id)));
      const slot = roles(db, now)[sexOf(parent) === "F" ? "motherSlot" : "fatherSlot"];
      const free = now[slot] === null ? slot : slot === "partner1_id" ? "partner2_id" : "partner1_id";
      if (now[free] !== null) throw new Invalid("already_linked");
      fillPlace(db, now.id, free, parent);
      if (siblings.length) warnings.push({ code: "siblings", name: nameOf(parent), names: siblings });
    }
  }
  for (const id of ids.values()) if (ancestors(db, id).has(id)) throw new Invalid("would_loop");

  return { householdId, sourceId, personId: head ?? [...ids.values()][0] ?? null, births, warnings, links };
}

/** « Recensement par foyer - Louis DUPONT - 1901 » : ce que montre l'historique. */
export const householdSummary = (entry: HouseholdEntry): string =>
  [entry.householdId ? "Foyer de recensement corrigé" : "Recensement par foyer", [entry.members[0]!.given, entry.members[0]!.surname].filter(Boolean).join(" "), longDate(entry.date)].filter(Boolean).join(" - ").slice(0, 300);
