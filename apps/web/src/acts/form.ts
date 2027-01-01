/**
 * La page de saisie d'un acte : ses champs tels qu'ils sont tapés, ses rôles, le
 * brouillon gardé sur l'appareil, et ce qui part au serveur (/api/act-entry).
 */
import { TREE_BASE } from "../treeBase.ts";
import { emptyHousehold, emptyMember, filledMembers, isMemberFilled, memberBody, type MemberForm } from "./household.ts";
import { NO_PREVIOUS } from "./PreviousHousehold.tsx";

export const ACT_TYPES = ["BIRT", "BAPM", "MARR", "DEAT", "BURI"] as const;
export type ActType = (typeof ACT_TYPES)[number];

/** Personnes principales de chaque acte, dans l'ordre de la page (voir acts/entry.ts du serveur). */
export const PRINCIPALS: Record<ActType, string[]> = {
  BIRT: ["child", "father", "mother"],
  BAPM: ["child", "father", "mother"],
  MARR: ["husband", "husbandFather", "husbandMother", "wife", "wifeFather", "wifeMother"],
  DEAT: ["deceased", "spouse", "father", "mother"],
  BURI: ["deceased", "spouse", "father", "mother"],
};
/** Les autres : plusieurs du même rôle, ajoutées au besoin. */
export const OTHERS: Record<ActType, string[]> = {
  BIRT: ["declarant", "witness"],
  BAPM: ["godfather", "godmother", "witness", "officiant"],
  MARR: ["witness", "officiant"],
  DEAT: ["declarant", "witness"],
  BURI: ["witness", "officiant"],
};
export const isSubject = (key: string) => ["child", "husband", "wife", "deceased"].includes(key);

export interface PersonForm {
  key: string;
  role: string;
  /** Fiche de l'arbre choisie, et son nom pour l'afficher. */
  personId: string | null;
  personName: string;
  /** Témoin ou déclarant qui est une personne principale de l'acte. */
  sameAs: string;
  given: string;
  surname: string;
  sex: string;
  age: string;
  occupation: string;
  place: string;
  placeDetail: string;
  birthDate: string;
  birthPlace: string;
  deathDate: string;
  note: string;
}
export interface SourceRef {
  repositoryId: string;
  newRepository: { name: string; kind: string; departmentCode: string } | null;
  callNumber: string;
  view: string;
  recordNumber: string;
  url: string;
}
export interface ActForm {
  type: ActType;
  date: string;
  time: string;
  place: string;
  placeDetail: string;
  notes: string;
  source: SourceRef;
  people: PersonForm[];
  /** La page est un recensement : elle montre `household`, et garde `people` pour un retour à un acte. */
  census: boolean;
  household: MemberForm[];
  /** Foyer du recensement précédent : sa clé, « none » (aucun), ou vide (pas de réponse). */
  previous: string;
}

export const NO_SOURCE: SourceRef = { repositoryId: "", newRepository: null, callNumber: "", view: "", recordNumber: "", url: "" };
const sexOf = (role: string) => (/father$/i.test(role) || role === "husband" ? "M" : /mother$/i.test(role) || role === "wife" ? "F" : "U");
export const emptyPerson = (role: string, key = role): PersonForm => ({
  key,
  role,
  personId: null,
  personName: "",
  sameAs: "",
  given: "",
  surname: "",
  sex: sexOf(role),
  age: "",
  occupation: "",
  place: "",
  placeDetail: "",
  birthDate: "",
  birthPlace: "",
  deathDate: "",
  note: "",
});
export const emptyForm = (type: ActType = "BIRT"): ActForm => ({ type, date: "", time: "", place: "", placeDetail: "", notes: "", source: NO_SOURCE, people: PRINCIPALS[type].map((r) => emptyPerson(r)), census: false, household: emptyHousehold(), previous: "" });

/** Ce que l'on a commencé à taper sur une personne. */
export const isFilled = (p: PersonForm): boolean =>
  Boolean(p.personId || p.sameAs || [p.given, p.surname, p.age, p.occupation, p.place, p.placeDetail, p.birthDate, p.birthPlace, p.deathDate, p.note].some((v) => v.trim()));
/** Quelque chose a été tapé ; `blank`, la page à l'ouverture, dont la cote peut être déjà remplie. */
export const isStarted = (f: ActForm, blank: ActForm = emptyForm()): boolean =>
  Boolean(f.date.trim() || f.notes.trim() || f.people.some(isFilled) || f.household.some(isMemberFilled)) ||
  (["time", "place", "placeDetail", "previous"] as const).some((k) => f[k].trim() !== "" && f[k] !== blank[k]) ||
  JSON.stringify(f.source) !== JSON.stringify({ ...NO_SOURCE, ...blank.source });

/** Changer de type garde ce qui est tapé : le sujet et les parents passent à leur nouvelle place. */
export function withType(form: ActForm, type: ActType): ActForm {
  if (type === form.type) return form;
  const same: Record<string, string[]> = { child: ["deceased", "husband"], deceased: ["child", "husband"], husband: ["child", "deceased"], father: ["husbandFather"], mother: ["husbandMother"], husbandFather: ["father"], husbandMother: ["mother"], wife: ["spouse"], spouse: ["wife"] };
  const before = new Map(form.people.filter((p) => PRINCIPALS[form.type].includes(p.key)).map((p) => [p.key, p]));
  const principals = PRINCIPALS[type].map((key) => {
    const p = [key, ...(same[key] ?? [])].map((k) => before.get(k)).find((x) => x !== undefined);
    return p ? { ...p, key, role: key, sex: p.sex === "U" ? sexOf(key) : p.sex } : emptyPerson(key);
  });
  const others = form.people
    .filter((p) => !PRINCIPALS[form.type].includes(p.key) && isFilled(p))
    .map((p) => ({ ...p, role: OTHERS[type].includes(p.role) ? p.role : "witness", sameAs: PRINCIPALS[type].includes(p.sameAs) ? p.sameAs : "" }));
  return { ...form, type, people: [...principals, ...others] };
}

/** Une clé libre pour une personne de plus. */
export const nextKey = (form: ActForm): string => {
  for (let n = 1; ; n++) if (!form.people.some((p) => p.key === `p${n}`)) return `p${n}`;
};

/** Un lieu tapé, tel que le serveur l'attend (placeBody, people/editing.tsx). */
export type PlaceReader = (typed: string) => Record<string, unknown>;
const place = (read: PlaceReader, typed: string, detail = "") => {
  if (!typed.trim() && !detail.trim()) return null;
  const body = typed.trim() ? read(typed) : {};
  // Un brouillon repris plus tard ne sait plus d'où venait « Vienne (38) » : le libellé le dit encore.
  const label = "placeName" in body && body.placeDepartment === undefined && body.placeCountry === undefined ? /^(.+?)\s*\(([^()]+)\)$/.exec(typed.trim()) : null;
  const where = label && (/^(\d{2,3}|2[AB])$/i.test(label[2]!) ? { placeName: label[1], placeDepartment: label[2] } : { placeName: label[1], placeCountry: label[2] });
  return { ...body, ...where, placeDetail: detail };
};

export interface EntryContext {
  /** Source de l'arbre à compléter ; null : une nouvelle source. */
  sourceId: string | null;
  /** Image de l'arbre à reprendre pour la nouvelle source. */
  mediaId: string | null;
  choices: Record<string, string>;
  births: Record<string, boolean>;
  /** Liens de parenté cochés sur la page de vérification d'un recensement. */
  links?: Record<string, boolean>;
  /** Foyer déjà enregistré que l'on corrige. */
  householdId?: string | null;
}

function sourceBody(form: ActForm, context: EntryContext) {
  const { newRepository, ...source } = form.source;
  return {
    source: context.sourceId
      ? { id: context.sourceId }
      : { new: { ...source, repositoryId: source.repositoryId || null, ...(newRepository?.name.trim() ? { newRepository } : {}) } },
    mediaId: context.sourceId ? null : context.mediaId,
  };
}

/** Un foyer à envoyer à /api/census ; les lignes vides n'y sont pas. */
export function toHousehold(form: ActForm, context: EntryContext, read: PlaceReader): Record<string, unknown> {
  return {
    date: form.date,
    place: place(read, form.place, form.placeDetail),
    notes: form.notes,
    ...sourceBody(form, context),
    previous: form.previous === NO_PREVIOUS ? "" : form.previous,
    births: context.births,
    links: context.links ?? {},
    ...(context.householdId ? { householdId: context.householdId } : {}),
    members: filledMembers(form.household).map(memberBody),
  };
}
/** Ce qu'il faut au serveur pour chercher les fiches et le foyer précédent. */
export const toHouseholdQuestion = (form: ActForm, read: PlaceReader): Record<string, unknown> => ({
  date: form.date,
  place: place(read, form.place, form.placeDetail),
  members: filledMembers(form.household).map((m, i) => ({ ...memberBody(m, i), hintId: m.hintId, doubtful: m.doubt !== "" })),
});

/** La saisie à envoyer ; les lignes vides n'y sont pas. */
export function toEntry(form: ActForm, context: EntryContext, read: PlaceReader): Record<string, unknown> {
  return {
    type: form.type,
    date: form.date,
    time: form.time,
    place: place(read, form.place, form.placeDetail),
    notes: form.notes,
    ...sourceBody(form, context),
    choices: context.choices,
    births: context.births,
    people: form.people.filter(isFilled).map((p) =>
      p.sameAs
        ? { key: p.key, role: p.role, sameAs: p.sameAs, note: p.note }
        : {
            key: p.key,
            role: p.role,
            personId: p.personId,
            given: p.given,
            surname: p.surname,
            sex: p.sex,
            age: p.age,
            occupation: p.occupation,
            residence: place(read, p.place, p.placeDetail),
            birthDate: asksBirth(form.type, p.key) ? p.birthDate : "",
            birthPlace: asksBirth(form.type, p.key) && form.type !== "BAPM" ? place(read, p.birthPlace) : null,
            deathDate: form.type === "BURI" && p.key === "deceased" ? p.deathDate : "",
            note: p.note,
          },
    ),
  };
}

/** L'acte dit-il quand cette personne est née ? Le baptisé, les époux, le défunt. */
export const asksBirth = (type: ActType, key: string): boolean => type !== "BIRT" && isSubject(key);

// ------------------------------------------------------------------ Brouillon

export interface Draft {
  form: ActForm;
  /** L'acte de la source, ou un autre acte de la même page. */
  other: boolean;
  savedAt: string;
  /** Recensement : liens et naissances déjà acceptés. */
  links?: Record<string, boolean>;
  births?: Record<string, boolean>;
}
const draftKey = (sourceId: string | undefined) => `stemma84.act${TREE_BASE}.${sourceId ?? "new"}`;

export function readDraft(sourceId: string | undefined): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(sourceId)) ?? "null") as Draft | null;
    if (!d || !ACT_TYPES.includes(d.form?.type) || !Array.isArray(d.form.people)) return null;
    // Un brouillon d'une version précédente peut ne pas avoir tous les champs.
    return { ...d, form: { ...emptyForm(d.form.type), ...d.form, source: { ...NO_SOURCE, ...d.form.source }, people: d.form.people.map((p) => ({ ...emptyPerson(p.role, p.key), ...p })), household: (d.form.household ?? emptyHousehold()).map((m) => ({ ...emptyMember(m.key), ...m })) } };
  } catch {
    return null;
  }
}
/** Rend faux si l'appareil refuse de garder le brouillon. */
export function keepDraft(sourceId: string | undefined, draft: Draft | null): boolean {
  try {
    if (draft) localStorage.setItem(draftKey(sourceId), JSON.stringify(draft));
    else localStorage.removeItem(draftKey(sourceId));
    return true;
  } catch {
    return false;
  }
}
