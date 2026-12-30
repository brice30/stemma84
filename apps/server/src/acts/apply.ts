/**
 * Enregistre un acte saisi sur une page : personnes, filiations, couple,
 * événements, métiers, domiciles, témoins, et l'acte cité sur chaque fait.
 *
 * Joué deux fois : à blanc sur une copie de la base, pour la liste à vérifier,
 * puis pour de bon (acts/preview.ts, routes/act-entry.ts). Même code, donc même résultat.
 *
 * Rien n'est écrasé en silence. Un champ vide se complète ; un champ qui dit
 * autre chose que l'acte devient un choix (Choice), décidé par l'utilisateur.
 * Tant qu'il ne l'est pas, l'arbre est gardé et l'enregistrement est refusé.
 * Un choix qui a une réponse raisonnable d'avance (`suggested`) — graphie d'un
 * nom, date plus précise — est montré sans bloquer.
 *
 * Témoins, déclarants, parrain, marraine : reliés à l'acte s'ils ont une fiche ;
 * sinon écrits en toutes lettres dans la note de l'événement, sans créer de fiche.
 */
import type { DatabaseSync } from "node:sqlite";
import {
  ageAt,
  ageDisagrees,
  ageText,
  birthFromAge,
  dateSortKey,
  DOCUMENT_WORDS,
  fold,
  longDate,
  parseGedcomDate,
  placeShortLabel,
  splitOccupations,
  suggestSourceTitle,
  type Preferences,
  parseTimeInput,
} from "@stemma84/core";
import { exists, insertRow, updateRow, type Values } from "../tree/write.ts";
import { Invalid, names, placeFor, text, type Body } from "../routes/edit.ts";
import { addChild, ancestors, createPerson, fillPlace, newFamily, parentFamilies, roles, unlink, type FamilyRow } from "../routes/family.ts";
import { createSource } from "../routes/sources.ts";
import { BIRTH } from "../persons/record.ts";
import { alike } from "./matching.ts";
import { FILIATIONS, PRINCIPALS, roleSex, SUBJECTS, type ActEntry, type ActPerson, type ActType } from "./entry.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export type ChoiceTopic =
  | "name" | "sex" | "same_person" | "parent" | "date" | "time" | "place" | "place_detail" | "age" | "birth_date" | "birth_place" | "death_date" | "union_kind" | "document_date";

/** Un désaccord entre l'arbre et l'acte. */
export interface Choice {
  id: string;
  topic: ChoiceTopic;
  /** De qui il s'agit : clé dans l'acte et nom ; null pour l'acte lui-même. */
  person: { key: string; name: string } | null;
  format: "text" | "date" | "age" | "sex" | "kind";
  tree: string;
  act: string;
  /** « separate » : un second mariage (civil et religieux) à côté du premier. */
  options: ("tree" | "act" | "separate")[];
  suggested: "tree" | "act" | null;
  chosen: "tree" | "act" | "separate" | null;
}
/** Naissance calculée d'après l'âge, pour une personne qui n'en a pas. */
export interface BirthEstimate {
  key: string;
  name: string;
  age: string;
  date: string;
  accepted: boolean;
}
export interface Warning {
  code: "age" | "already_sourced" | "siblings";
  name: string;
  /** Pour « age » : l'âge écrit et la naissance connue ; sinon titres ou noms. */
  age?: string;
  birth?: string;
  names?: string[];
}
export interface Applied {
  personId: string;
  eventId: string;
  sourceId: string;
  choices: Choice[];
  births: BirthEstimate[];
  warnings: Warning[];
}

const EVENT_TYPES: Record<ActType, string[]> = { BIRT: ["BIRT"], BAPM: ["BAPM", "CHR"], MARR: ["MARR"], DEAT: ["DEAT"], BURI: ["BURI", "CREM"] };
/** Rôles en toutes lettres dans la note de l'acte : donnée de l'arbre, en français. */
const ROLE_WORDS: Record<string, string> = {
  witness: "Témoin",
  declarant: "Déclarant",
  godfather: "Parrain",
  godmother: "Marraine",
  officiant: "Officiant",
  other: "Cité",
  father: "Père",
  mother: "Mère",
  husbandFather: "Père de l'époux",
  husbandMother: "Mère de l'époux",
  wifeFather: "Père de l'épouse",
  wifeMother: "Mère de l'épouse",
  spouse: "Conjoint",
};

/** La date de l'acte face à celle de l'arbre : la même, plus précise, moins précise, ou autre chose. */
export function compareDates(tree: string, act: string): "same" | "finer" | "coarser" | "different" {
  if (tree === act) return "same";
  const [t, a] = [parseGedcomDate(tree), parseGedcomDate(act)];
  if (!t || !a) return "different";
  if (t.qualifier === a.qualifier && t.earliest !== null && t.earliest === a.earliest && t.latest === a.latest) return "same";
  const inside = (x: typeof t, y: typeof t) =>
    x.earliest !== null && x.latest !== null && (y.earliest === null || x.earliest >= y.earliest) && (y.latest === null || x.latest <= y.latest);
  if (inside(a, t)) return "finer";
  return inside(t, a) ? "coarser" : "different";
}

export function applyAct(db: DatabaseSync, entry: ActEntry, prefs: Preferences): Applied {
  const { type } = entry;
  const format = names(prefs);
  const direct = prefs.entry.citation.evidence;
  const choices: Choice[] = [];
  const births: BirthEstimate[] = [];
  const warnings: Warning[] = [];
  /** Lignes à écrire dans la note de l'événement. */
  const lines: string[] = [];

  const nameOf = (id: string) => {
    const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position LIMIT 1").get(id) as Row | undefined;
    return n ? `${n.given} ${n.surname}`.trim() || "?" : "?";
  };
  const typedName = (p: ActPerson) => [p.given && format.given(p.given), p.surname && format.surname(p.surname)].filter(Boolean).join(" ") || "?";

  /** Pose un choix et rend ce qui est décidé ; l'arbre, tant que rien ne l'est. */
  const decide = (c: Omit<Choice, "chosen" | "options"> & { options?: Choice["options"] }): "tree" | "act" | "separate" => {
    const options = c.options ?? ["tree", "act"];
    const picked = entry.choices[c.id] as Choice["chosen"];
    const chosen = picked && options.includes(picked) ? picked : c.suggested;
    choices.push({ ...c, options, chosen });
    return chosen ?? "tree";
  };

  // ------------------------------------------------------------ Les personnes
  const acted = new Map(entry.people.map((p) => [p.key, p]));
  /** Personnes principales : clé → fiche. */
  const ids = new Map<string, string>();
  const created = new Set<string>();
  /** Parent de l'acte refusé au profit de celui de l'arbre : nommé dans la note, sans fiche. */
  const refused = new Set<string>();
  const partnersOf = (id: string) =>
    (db.prepare("SELECT partner1_id AS a, partner2_id AS b FROM families WHERE (partner1_id = ? OR partner2_id = ?) AND deleted_at IS NULL").all(id, id) as Row[])
      .map((f) => str(f.a === id ? f.b : f.a))
      .filter((x): x is string => x !== null);
  const mainName = (id: string) => db.prepare("SELECT id, given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(id) as Row | undefined;
  const looksLike = (id: string, p: ActPerson) => {
    const n = mainName(id);
    return n !== undefined && alike({ surname: str(n.surname), given: str(n.given) }, p);
  };

  /** Famille où l'enfant a ses parents : celle qui a déjà le plus de ceux de l'acte. */
  const parentFamily = (childId: string, father: string | undefined, mother: string | undefined): FamilyRow | null => {
    const score = (f: FamilyRow) => {
      const r = roles(db, f);
      return (father && r.father === father ? 1 : 0) + (mother && r.mother === mother ? 1 : 0);
    };
    return parentFamilies(db, childId).sort((a, b) => score(b) - score(a))[0] ?? null;
  };

  /**
   * Une personne tapée à la main dont l'arbre a déjà l'équivalent à cette place
   * (le père de cet enfant, l'épouse de ce mari) : on demande si c'est la même,
   * au lieu de créer un doublon. Rend la fiche à prendre, « new », ou null (parent refusé).
   */
  const alreadyThere = (p: ActPerson): string | "new" | null => {
    for (const [child, father, mother] of FILIATIONS[type]) {
      if (p.key !== father && p.key !== mother) continue;
      const childId = ids.get(child);
      const family = childId && !created.has(childId) ? parentFamily(childId, ids.get(father), ids.get(mother)) : null;
      const current = family && roles(db, family)[p.key === father ? "father" : "mother"];
      if (current) {
        const same = looksLike(current, p);
        const decision = decide({
          id: `${p.key}.${same ? "same" : "parent"}`,
          topic: same ? "same_person" : "parent",
          person: { key: p.key, name: typedName(p) },
          format: "text",
          tree: nameOf(current),
          act: typedName(p),
          suggested: null,
        });
        return decision === "act" ? "new" : same ? current : null;
      }
      const other = ids.get(p.key === father ? mother : father);
      return other && !created.has(other) ? partnerLike(p, other) : "new";
    }
    const spouse = { husband: "wife", wife: "husband", spouse: "deceased" }[p.key];
    const other = spouse && ids.get(spouse);
    return other && !created.has(other) ? partnerLike(p, other) : "new";
  };
  const partnerLike = (p: ActPerson, other: string): string => {
    const taken = new Set(ids.values());
    const twin = partnersOf(other).find((id) => !taken.has(id) && looksLike(id, p));
    if (!twin) return "new";
    const decision = decide({ id: `${p.key}.same`, topic: "same_person", person: { key: p.key, name: typedName(p) }, format: "text", tree: nameOf(twin), act: typedName(p), suggested: null });
    return decision === "act" ? "new" : twin;
  };

  // Les fiches choisies d'abord : elles disent si un nom tapé à côté est déjà là.
  const order = PRINCIPALS[type].map((k) => acted.get(k)).filter((p): p is ActPerson => p !== undefined);
  for (const p of order) {
    if (!p.personId) continue;
    if (!exists(db, "persons", p.personId)) throw new Invalid("not_found");
    ids.set(p.key, p.personId);
  }
  for (const p of order) {
    if (ids.has(p.key)) continue;
    const found = alreadyThere(p);
    if (found === null) {
      refused.add(p.key);
      continue;
    }
    if (found !== "new") {
      ids.set(p.key, found);
      continue;
    }
    const id = createPerson(db, prefs, { given: p.given, surname: p.surname, sex: p.sex }, null);
    ids.set(p.key, id);
    created.add(id);
  }
  if (new Set(ids.values()).size !== ids.size) throw new Invalid("act_same_person");

  /** Nom et sexe d'une fiche de l'arbre, face à ceux de l'acte. */
  const identity = (p: ActPerson, id: string) => {
    const n = mainName(id);
    const given = p.given && format.given(p.given);
    const surname = p.surname && format.surname(p.surname);
    if (n) {
      const empty: Values = { ...(given && !n.given ? { given } : {}), ...(surname && !n.surname ? { surname } : {}) };
      if (Object.keys(empty).length) updateRow(db, "person_names", String(n.id), empty);
      const other: Values = {
        ...(given && n.given && fold(given) !== fold(String(n.given)) ? { given } : {}),
        ...(surname && n.surname && fold(surname) !== fold(String(n.surname)) ? { surname } : {}),
      };
      if (Object.keys(other).length) {
        const act = `${other.given ?? n.given} ${other.surname ?? n.surname}`.trim();
        // Choisir la fiche a déjà dit que c'est la même personne : l'orthographe de l'arbre reste, sauf avis contraire.
        const decision = decide({ id: `${p.key}.name`, topic: "name", person: { key: p.key, name: nameOf(id) }, format: "text", tree: nameOf(id), act, suggested: "tree" });
        if (decision === "act") updateRow(db, "person_names", String(n.id), other);
      }
    }
    const sex = String((db.prepare("SELECT sex FROM persons WHERE id = ?").get(id) as Row).sex);
    if (p.sex === "U" || p.sex === sex) return;
    if (sex === "U") updateRow(db, "persons", id, { sex: p.sex });
    // Un père ne peut pas être une femme : la fiche choisie n'est pas la bonne.
    else if (roleSex(p.role)) throw new Invalid("act_sex");
    else if (decide({ id: `${p.key}.sex`, topic: "sex", person: { key: p.key, name: nameOf(id) }, format: "sex", tree: sex, act: p.sex, suggested: null }) === "act") updateRow(db, "persons", id, { sex: p.sex });
  };
  for (const p of order) {
    const id = ids.get(p.key);
    if (id && !created.has(id)) identity(p, id);
  }

  // ------------------------------------------------------------ Les filiations
  const couple = (a: string, b: string): string | null => {
    const f = db
      .prepare("SELECT id FROM families WHERE deleted_at IS NULL AND ((partner1_id = ? AND partner2_id = ?) OR (partner1_id = ? AND partner2_id = ?)) ORDER BY created_at LIMIT 1")
      .get(a, b, b, a) as Row | undefined;
    return f ? String(f.id) : null;
  };
  for (const [childKey, fatherKey, motherKey] of FILIATIONS[type]) {
    const child = ids.get(childKey)!;
    const father = ids.get(fatherKey);
    const mother = ids.get(motherKey);
    if (!father && !mother) continue;
    const join = (a: string | null, b: string | null) => addChild(db, (a && b && couple(a, b)) || newFamily(db, a, b), child, "biological");
    const f = parentFamily(child, father, mother);
    if (!f) {
      join(father ?? null, mother ?? null);
      continue;
    }
    const r = roles(db, f);
    const target = (key: string, current: string | null, incoming: string | undefined): string | null => {
      if (!incoming || incoming === current) return current;
      if (!current) return incoming;
      // Déjà décidé avant de créer la fiche (alreadyThere).
      if (created.has(incoming)) return incoming;
      const decision = decide({ id: `${key}.parent`, topic: "parent", person: { key: childKey, name: nameOf(child) }, format: "text", tree: nameOf(current), act: nameOf(incoming), suggested: null });
      return decision === "act" ? incoming : current;
    };
    const wanted = { father: target(fatherKey, r.father, father), mother: target(motherKey, r.mother, mother) };
    if (wanted.father === r.father && wanted.mother === r.mother) continue;
    if ((r.father === null || r.father === wanted.father) && (r.mother === null || r.mother === wanted.mother)) {
      const siblings = (db.prepare("SELECT child_id FROM family_children WHERE family_id = ? AND child_id <> ? AND deleted_at IS NULL").all(f.id, child) as Row[]).map((x) => nameOf(String(x.child_id)));
      for (const side of ["father", "mother"] as const) {
        const now = db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE id = ? AND deleted_at IS NULL").get(f.id) as unknown as FamilyRow;
        const places = roles(db, now);
        const incoming = wanted[side];
        if (!incoming || places[side] === incoming || now.partner1_id === incoming || now.partner2_id === incoming) continue;
        const slot = places[side === "father" ? "fatherSlot" : "motherSlot"];
        const free = now[slot] === null ? slot : slot === "partner1_id" ? "partner2_id" : "partner1_id";
        if (now[free] !== null) throw new Invalid("already_linked");
        fillPlace(db, f.id, free, incoming);
        // Compléter ce couple donne aussi ce parent aux frères et sœurs qui y sont : à savoir.
        if (siblings.length) warnings.push({ code: "siblings", name: nameOf(incoming), names: siblings });
      }
    } else {
      unlink(db, f.id, child);
      join(wanted.father, wanted.mother);
    }
  }

  // ---------------------------------------------------------------- Le couple
  let familyId: string | null = null;
  const [first, second] = type === "MARR" ? ["husband", "wife"] : ["deceased", "spouse"];
  if (ids.has(first!) && ids.has(second!)) {
    const [a, b] = [ids.get(first!)!, ids.get(second!)!];
    familyId = couple(a, b) ?? newFamily(db, a, b, "married");
    const kind = String((db.prepare("SELECT kind FROM families WHERE id = ?").get(familyId) as Row).kind);
    if (kind === "unknown") updateRow(db, "families", familyId, { kind: "married" });
    else if (kind !== "married" && decide({ id: "family.kind", topic: "union_kind", person: null, format: "kind", tree: kind, act: "married", suggested: null }) === "act") updateRow(db, "families", familyId, { kind: "married" });
  }
  for (const id of ids.values()) if (ancestors(db, id).has(id)) throw new Invalid("would_loop");

  // ---------------------------------------------------------------- La source
  let sourceId: string;
  if (entry.sourceId) {
    sourceId = entry.sourceId;
    const s = db.prepare("SELECT document_date_gedcom FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId) as Row | undefined;
    if (!s) throw new Invalid("source_not_found");
    if (entry.date && !s.document_date_gedcom) updateRow(db, "sources", sourceId, { document_date_gedcom: entry.date, document_date_sort: dateSortKey(entry.date) });
  } else {
    // Le titre nomme le sujet d'emblée : l'acte sert aussi à dater la naissance des parents,
    // et la règle des titres (sources/titles.ts) s'en remet au titre pour savoir de qui il s'agit.
    const subjects = SUBJECTS[type].map((k) => mainName(ids.get(k)!)).map((n) => ({ surname: String(n?.surname ?? ""), given: String(n?.given ?? "") }));
    sourceId = createSource(
      db,
      { ...entry.newSource, title: suggestSourceTitle(DOCUMENT_WORDS[type]!, subjects), titleAuto: true, kind: type === "BAPM" || type === "BURI" ? "parish" : "civil", documentDate: entry.typedDate },
      prefs,
    );
  }
  const cite = (column: "event_id" | "person_id" | "family_id", id: string, evidence: string) => {
    if (db.prepare(`SELECT 1 FROM citations WHERE source_id = ? AND ${column} = ? AND deleted_at IS NULL`).get(sourceId, id)) return;
    insertRow(db, "citations", { source_id: sourceId, event_id: null, person_id: null, family_id: null, [column]: id, quality: 3, evidence });
  };

  // ----------------------------------------------------------- Les événements
  const placeRow = (id: string) => db.prepare("SELECT id, name, department_code, country, merged_into_id FROM places WHERE id = ?").get(id) as Row;
  const placeLabel = (id: string) => {
    const p = placeRow(id);
    return placeShortLabel({ name: String(p.name), departmentCode: str(p.department_code) ?? undefined, country: str(p.country) ?? undefined });
  };
  const samePlace = (a: string, b: string) => a === b || (str(placeRow(a).merged_into_id) ?? a) === (str(placeRow(b).merged_into_id) ?? b);
  const placeOf = (body: Body | null) => ({ id: body ? placeFor(db, body, prefs) : null, detail: body ? text(body.placeDetail, 200) : null });

  const datePart = (e: Row | null, date: string | null, id: string, topic: ChoiceTopic, person: Choice["person"], separate = false): { values: Values; separate: boolean } => {
    const current = str(e?.date_gedcom);
    const values: Values = date ? { date_gedcom: date, date_sort: dateSortKey(date) } : {};
    if (!date || !current) return { values, separate: false };
    const relation = compareDates(current, date);
    if (relation === "same") return { values: {}, separate: false };
    const decision = decide({
      id,
      topic,
      person,
      format: "date",
      tree: current,
      act: date,
      options: separate ? ["tree", "act", "separate"] : undefined,
      suggested: relation === "finer" ? "act" : relation === "coarser" ? "tree" : null,
    });
    return { values: decision === "act" ? values : {}, separate: decision === "separate" };
  };
  const placePart = (e: Row | null, body: Body | null, id: string, topic: ChoiceTopic, person: Choice["person"]): Values => {
    const { id: placeId, detail } = placeOf(body);
    const v: Values = {};
    const current = str(e?.place_id);
    let kept = true;
    if (placeId) {
      if (!current) v.place_id = placeId;
      else if (!samePlace(current, placeId)) {
        if (decide({ id, topic, person, format: "text", tree: placeLabel(current), act: placeLabel(placeId), suggested: null }) === "act") v.place_id = placeId;
        else kept = false;
      }
    }
    const currentDetail = str(e?.place_detail);
    if (detail && kept) {
      // Un autre lieu : l'ancien hameau ne vaut plus.
      if (!currentDetail || (v.place_id && current)) v.place_detail = detail;
      else if (fold(currentDetail) !== fold(detail) && decide({ id: `${id}Detail`, topic: "place_detail", person, format: "text", tree: currentDetail, act: detail, suggested: null }) === "act") v.place_detail = detail;
    } else if (v.place_id && current && currentDetail) v.place_detail = null;
    return v;
  };
  const agePart = (e: Row | null, p: ActPerson, column: string): Values => {
    if (!p.age) return {};
    const current = str(e?.[column]);
    if (!current) return { [column]: p.age };
    if (current === p.age) return {};
    return decide({ id: `${p.key}.age`, topic: "age", person: { key: p.key, name: typedOr(p) }, format: "age", tree: current, act: p.age, suggested: null }) === "act" ? { [column]: p.age } : {};
  };
  const typedOr = (p: ActPerson) => {
    const id = ids.get(p.key) ?? (PRINCIPALS[type].includes(p.role) ? null : p.personId);
    return id ? nameOf(id) : typedName(p);
  };

  const owner: Values = type === "MARR" ? { family_id: familyId! } : { person_id: ids.get(SUBJECTS[type][0]!)! };
  const [ownerColumn, ownerId] = Object.entries(owner)[0] as [string, string];
  const existing = db
    .prepare(`SELECT * FROM events WHERE ${ownerColumn} = ? AND type IN (${EVENT_TYPES[type].map(() => "?").join(",")}) AND deleted_at IS NULL ORDER BY created_at, rowid`)
    .all(ownerId, ...EVENT_TYPES[type]) as Row[];
  const cited = db.prepare("SELECT 1 FROM citations WHERE event_id = ? AND source_id = ? AND deleted_at IS NULL");
  let event: Row | null =
    existing.find((e) => cited.get(String(e.id), sourceId)) ??
    existing.find((e) => entry.date && e.date_gedcom && compareDates(String(e.date_gedcom), entry.date) === "same") ??
    existing.find((e) => !entry.date || !e.date_gedcom || compareDates(String(e.date_gedcom), entry.date) !== "different") ??
    existing[0] ??
    null;
  const dated = datePart(event, entry.date, "event.date", "date", null, type === "MARR");
  if (dated.separate) {
    event = null;
    dated.values = { date_gedcom: entry.date, date_sort: entry.date ? dateSortKey(entry.date) : null };
  }
  const values: Values = { ...dated.values, ...placePart(event, entry.place, "event.place", "place", null) };
  if (entry.time) {
    const current = str(event?.time);
    if (!current || ((parseTimeInput(current) || current) !== entry.time && decide({ id: "event.time", topic: "time", person: null, format: "text", tree: current, act: entry.time, suggested: null }) === "act")) values.time = entry.time;
  }
  if (type === "MARR") {
    const r = roles(db, db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE id = ?").get(familyId!) as unknown as FamilyRow);
    for (const key of ["husband", "wife"]) Object.assign(values, agePart(event, acted.get(key)!, ids.get(key) === r.father ? "husband_age" : "wife_age"));
  } else if (type === "DEAT" || type === "BURI") Object.assign(values, agePart(event, acted.get("deceased")!, "age"));

  // L'acte est trouvé : la recherche de cet événement est terminée.
  let eventId: string;
  if (event) {
    eventId = String(event.id);
    if (entry.newSource) {
      const titles = (db.prepare("SELECT DISTINCT s.title FROM citations c JOIN sources s ON s.id = c.source_id AND s.deleted_at IS NULL WHERE c.event_id = ? AND c.deleted_at IS NULL").all(eventId) as Row[]).map((s) => String(s.title));
      if (titles.length) warnings.push({ code: "already_sourced", name: titles.join(", "), names: titles });
    }
    if (event.research_state !== "done") values.research_state = "done";
    if (Object.keys(values).length) updateRow(db, "events", eventId, values);
  } else eventId = insertRow(db, "events", { ...owner, type, ...values, research_state: "done" });
  // Citée d'abord ici : c'est de cet événement que la source tire son titre.
  cite("event_id", eventId, direct);

  // Naissance ou décès dits par l'acte sans en être l'objet.
  const vital = (p: ActPerson, tag: "BIRT" | "DEAT", date: string | null, place: Body | null, evidence: string) => {
    const id = ids.get(p.key);
    if (!id || (!date && !place)) return;
    const person = { key: p.key, name: nameOf(id) };
    const e = (db.prepare("SELECT * FROM events WHERE person_id = ? AND type = ? AND deleted_at IS NULL ORDER BY date_gedcom IS NULL, created_at, rowid LIMIT 1").get(id, tag) as Row | undefined) ?? null;
    const prefix = tag === "BIRT" ? "birth" : "death";
    const v: Values = { ...datePart(e, date, `${p.key}.${prefix}Date`, tag === "BIRT" ? "birth_date" : "death_date", person).values, ...placePart(e, place, `${p.key}.${prefix}Place`, "birth_place", person) };
    const target = e ? String(e.id) : insertRow(db, "events", { person_id: id, type: tag, ...v, research_state: prefs.entry.defaultResearchState });
    if (e && Object.keys(v).length) updateRow(db, "events", target, v);
    cite("event_id", target, evidence);
  };
  for (const p of order) {
    // Un baptême dit le jour de la naissance, une sépulture celui du décès ; ailleurs, c'est un rappel.
    if (type !== "BIRT") vital(p, "BIRT", p.birthDate, p.birthPlace, type === "BAPM" && p.key === "child" ? direct : "indirect");
    if (type === "BURI" && p.key === "deceased") vital(p, "DEAT", p.deathDate, null, direct);
  }

  // ------------------------------------------- Métiers, domiciles et naissances
  const sameDate = (e: Row) => (str(e.date_gedcom) ?? "") === (entry.date ?? "");
  /** Complète un fait que la personne a déjà (même date, ou sans date), sinon l'ajoute. */
  const fact = (personId: string, tag: "OCCU" | "RESI", same: (e: Row) => boolean, v: Values) => {
    const rows = (db.prepare("SELECT * FROM events WHERE person_id = ? AND type = ? AND deleted_at IS NULL ORDER BY created_at, rowid").all(personId, tag) as Row[]).filter(same);
    const known = rows.find(sameDate) ?? rows.find((e) => !e.date_gedcom);
    if (known) {
      const missing = Object.fromEntries(Object.entries({ ...v, date_gedcom: entry.date, date_sort: entry.date ? dateSortKey(entry.date) : null }).filter(([c, x]) => x !== null && !str(known[c]))) as Values;
      if (Object.keys(missing).length) updateRow(db, "events", String(known.id), missing);
      cite("event_id", String(known.id), direct);
      return;
    }
    const id = insertRow(db, "events", { person_id: personId, type: tag, ...v, date_gedcom: entry.date, date_sort: entry.date ? dateSortKey(entry.date) : null, research_state: "none" });
    cite("event_id", id, direct);
  };
  /** Métier et domicile ; rend vrai si l'âge de l'acte y a trouvé place. */
  const facts = (p: ActPerson, id: string, ageKept: boolean): boolean => {
    const age = ageKept ? null : p.age;
    for (const label of splitOccupations(p.occupation)) fact(id, "OCCU", (e) => fold(str(e.label) ?? "") === fold(label), { label, age });
    const { id: placeId, detail } = placeOf(p.residence);
    if (placeId || detail)
      fact(id, "RESI", (e) => (placeId ? Boolean(e.place_id) && samePlace(String(e.place_id), placeId) : !e.place_id) && fold(str(e.place_detail) ?? "") === fold(detail ?? ""), { place_id: placeId, place_detail: detail, age });
    return ageKept || !p.age || Boolean(p.occupation || placeId || detail);
  };
  const datedBirth = (id: string) => {
    const rows = db.prepare(`SELECT type, date_gedcom FROM events WHERE person_id = ? AND deleted_at IS NULL AND date_gedcom IS NOT NULL AND type IN (${BIRTH.map(() => "?").join(",")})`).all(id, ...BIRTH) as Row[];
    return str(BIRTH.map((tag) => rows.find((r) => r.type === tag)).find(Boolean)?.date_gedcom);
  };
  /** L'âge de l'acte : il date une naissance inconnue, ou contredit celle qu'on a. */
  const estimate = (p: ActPerson, id: string) => {
    if (!p.age) return;
    const known = datedBirth(id);
    if (known) {
      if (ageDisagrees(p.age, ageAt(known, entry.date))) warnings.push({ code: "age", name: nameOf(id), age: p.age, birth: known });
      return;
    }
    const date = birthFromAge(p.age, entry.date);
    if (!date) return;
    const accepted = entry.births[p.key] !== false;
    births.push({ key: p.key, name: nameOf(id), age: p.age, date, accepted });
    if (!accepted) return;
    const e = db.prepare("SELECT id FROM events WHERE person_id = ? AND type = 'BIRT' AND deleted_at IS NULL ORDER BY created_at LIMIT 1").get(id) as Row | undefined;
    const v: Values = { date_gedcom: date, date_sort: dateSortKey(date) };
    const target = e ? String(e.id) : insertRow(db, "events", { person_id: id, type: "BIRT", ...v, research_state: prefs.entry.defaultResearchState });
    if (e) updateRow(db, "events", target, v);
    cite("event_id", target, "indirect");
  };

  /** « Témoin : Jacques MARTIN, 45 ans, laboureur, demeurant à Villeneuve-Exemple (oncle de l'époux) » */
  const inWords = (p: ActPerson, only?: "age"): string => {
    const home = p.residence && [text(p.residence.placeDetail, 200), text(p.residence.placeId, 100) ? placeLabel(String(p.residence.placeId)) : p.residence.placeName && format.place(String(p.residence.placeName))].filter(Boolean).join(", ");
    const parts = [typedOr(p), p.age && ageText(p.age, "fr"), only ? null : p.occupation, !only && home && `demeurant à ${home}`].filter(Boolean).join(", ");
    return `${ROLE_WORDS[p.role]} : ${parts}${!only && p.note ? ` (${p.note})` : ""}`;
  };

  for (const p of order) {
    const id = ids.get(p.key);
    if (!id) {
      lines.push(inWords(p));
      continue;
    }
    const inEvent = SUBJECTS[type].includes(p.key) && (type === "MARR" || type === "DEAT" || type === "BURI");
    if (!facts(p, id, inEvent)) lines.push(inWords(p, "age"));
    estimate(p, id);
  }

  // ------------------------------------------- Témoins, déclarants, parrainage
  for (const p of entry.people) {
    if (PRINCIPALS[type].includes(p.role)) continue;
    const id = p.personId ?? (p.sameAs ? ids.get(p.sameAs) : undefined);
    if (!id) {
      // Le père refusé qui déclare : il est déjà nommé dans la note.
      lines.push(p.sameAs ? inWords({ ...p, surname: acted.get(p.sameAs)!.surname, given: acted.get(p.sameAs)!.given }) : inWords(p));
      continue;
    }
    if (!exists(db, "persons", id)) throw new Invalid("not_found");
    if (SUBJECTS[type].some((k) => ids.get(k) === id)) throw new Invalid("participant_is_subject");
    const same = db.prepare("SELECT id, note FROM event_participants WHERE event_id = ? AND person_id = ? AND role = ? AND deleted_at IS NULL").get(eventId, id, p.role) as Row | undefined;
    if (!same) insertRow(db, "event_participants", { event_id: eventId, person_id: id, role: p.role, note: p.note });
    else if (p.note && !same.note) updateRow(db, "event_participants", String(same.id), { note: p.note });
    if (p.sameAs) continue;
    if (!facts(p, id, false)) lines.push(inWords(p, "age"));
    estimate(p, id);
  }

  // Une fiche ou un couple que l'acte ne date pas le cite directement.
  for (const id of ids.values()) {
    const proved = db.prepare("SELECT 1 FROM citations c JOIN events e ON e.id = c.event_id WHERE c.source_id = ? AND c.deleted_at IS NULL AND (e.person_id = ? OR (e.id = ? AND e.family_id IN (SELECT id FROM families WHERE partner1_id = ? OR partner2_id = ?)))").get(sourceId, id, eventId, id, id);
    if (!proved) cite("person_id", id, direct);
  }
  if (familyId && type !== "MARR") cite("family_id", familyId, "indirect");

  const before = str((db.prepare("SELECT notes FROM events WHERE id = ?").get(eventId) as Row).notes);
  const added = [entry.notes, ...lines].filter((l): l is string => Boolean(l) && !(before ?? "").includes(l!));
  if (added.length) updateRow(db, "events", eventId, { notes: [before, ...added].filter(Boolean).join("\n") });

  return { personId: ids.get(SUBJECTS[type][0]!)!, eventId, sourceId, choices, births, warnings };
}

/** « Saisie d'après l'acte de naissance du 12 mars 1851 » : ce que montre l'historique. */
export const revisionSummary = (entry: ActEntry): string => {
  const who = SUBJECTS[entry.type].map((k) => entry.people.find((p) => p.key === k)!).map((p) => [p.given, p.surname].filter(Boolean).join(" ")).filter(Boolean).join(" et ");
  const date = longDate(entry.date);
  return [`Saisie d'après l'acte : ${DOCUMENT_WORDS[entry.type]}`, who, date].filter(Boolean).join(" - ").slice(0, 300);
};
