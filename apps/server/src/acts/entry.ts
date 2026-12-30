/**
 * La saisie d'un acte telle que l'écran l'envoie (apps/web/src/acts), vérifiée.
 *
 * Une page : l'acte (type, date, lieu, source) et ses personnes. Les personnes
 * principales ont une clé fixe, qui est leur rôle (child, father, husbandMother…) ;
 * les autres (témoins, déclarants, parrain, marraine, officiant) une clé libre,
 * et peuvent être plusieurs du même rôle.
 */
import { parseAgeInput, parseDateInput, parseTimeInput, type Preferences } from "@stemma84/core";
import { Invalid, text, type Body } from "../routes/edit.ts";
import { PARTICIPANT_ROLES } from "../persons/mentions.ts";

export const ACT_TYPES = ["BIRT", "BAPM", "MARR", "DEAT", "BURI"] as const;
export type ActType = (typeof ACT_TYPES)[number];

/** Personnes principales de chaque acte ; les premières en sont le sujet. */
export const PRINCIPALS: Record<ActType, string[]> = {
  BIRT: ["child", "father", "mother"],
  BAPM: ["child", "father", "mother"],
  MARR: ["husband", "wife", "husbandFather", "husbandMother", "wifeFather", "wifeMother"],
  DEAT: ["deceased", "spouse", "father", "mother"],
  BURI: ["deceased", "spouse", "father", "mother"],
};
export const SUBJECTS: Record<ActType, string[]> = { BIRT: ["child"], BAPM: ["child"], MARR: ["husband", "wife"], DEAT: ["deceased"], BURI: ["deceased"] };

/** Enfant, père, mère : les filiations que l'acte donne. */
export const FILIATIONS: Record<ActType, [string, string, string][]> = {
  BIRT: [["child", "father", "mother"]],
  BAPM: [["child", "father", "mother"]],
  MARR: [["husband", "husbandFather", "husbandMother"], ["wife", "wifeFather", "wifeMother"]],
  DEAT: [["deceased", "father", "mother"]],
  BURI: [["deceased", "father", "mother"]],
};

export type Sex = "M" | "F" | "U";
/** Sexe que donne le rôle ; les époux et le sujet disent le leur. */
export const roleSex = (role: string): Sex | null => (/father$/i.test(role) ? "M" : /mother$/i.test(role) ? "F" : null);

export interface ActPerson {
  key: string;
  role: string;
  /** Personne de l'arbre choisie ; sinon nouvelle fiche (principales) ou simple texte (témoins…). */
  personId: string | null;
  /** Témoin ou déclarant qui est aussi une personne principale de l'acte (le père déclare) : sa clé. */
  sameAs: string | null;
  surname: string | null;
  given: string | null;
  sex: Sex;
  /** Âge écrit dans l'acte, sous la forme gardée (« 35y »). */
  age: string | null;
  occupation: string | null;
  /** Domicile : champs d'un lieu (voir placeFor), et placeDetail. */
  residence: Body | null;
  birthDate: string | null;
  birthPlace: Body | null;
  deathDate: string | null;
  note: string | null;
}

export interface ActEntry {
  type: ActType;
  /** Date de l'acte, en GEDCOM ; `typedDate`, telle que tapée. */
  date: string | null;
  typedDate: string;
  time: string | null;
  place: Body | null;
  notes: string | null;
  /** Source de l'arbre, ou champs d'une nouvelle. */
  sourceId: string | null;
  newSource: Body | null;
  /** Image de l'arbre à reprendre pour la nouvelle source. */
  mediaId: string | null;
  people: ActPerson[];
  /** Décisions prises sur la page de vérification : identifiant du choix → « tree », « act »… */
  choices: Record<string, string>;
  /** Naissances estimées refusées : clé de la personne → false. */
  births: Record<string, boolean>;
}

const object = (v: unknown): Body | null => {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object" || Array.isArray(v)) throw new Invalid();
  return v as Body;
};

/** Un lieu tapé ou choisi, ou null s'il est vide. */
function place(v: unknown): Body | null {
  const b = object(v);
  return b && (text(b.placeId, 100) || text(b.placeName, 200) || text(b.placeDetail, 200)) ? b : null;
}

export function readEntry(body: Body, prefs: Preferences): ActEntry {
  if (!ACT_TYPES.includes(body.type as ActType)) throw new Invalid();
  const type = body.type as ActType;
  const date = (v: unknown): string | null => {
    const gedcom = parseDateInput(text(v, 100) ?? "", prefs.entry.dateOrder);
    if (gedcom === null) throw new Invalid("date_unreadable");
    return gedcom || null;
  };
  const time = parseTimeInput(text(body.time, 40));
  if (time === null) throw new Invalid("time_unreadable");
  if (!Array.isArray(body.people) || body.people.length > 60) throw new Invalid();
  const keys = new Set<string>();
  const people = body.people.map((raw): ActPerson => {
    const p = object(raw) ?? {};
    const key = text(p.key, 40);
    const role = text(p.role, 40);
    if (!key || !role || keys.has(key) || !/^[a-zA-Z0-9_-]+$/.test(key)) throw new Invalid();
    keys.add(key);
    const principal = PRINCIPALS[type].includes(role);
    if (principal ? key !== role : !PARTICIPANT_ROLES.includes(role) || PRINCIPALS[type].includes(key)) throw new Invalid();
    const sex = roleSex(role) ?? ((["M", "F", "U"].includes(p.sex as string) ? p.sex : "U") as Sex);
    return {
      key,
      role,
      personId: text(p.personId, 100),
      sameAs: principal ? null : text(p.sameAs, 40),
      surname: text(p.surname, 200),
      given: text(p.given, 200),
      sex,
      age: parseAgeInput(text(p.age, 60)) || null,
      occupation: text(p.occupation, 200),
      residence: place(p.residence),
      birthDate: date(p.birthDate),
      birthPlace: place(p.birthPlace),
      deathDate: date(p.deathDate),
      note: text(p.note, 1000),
    };
  });
  const present = people.filter((p) => p.personId || p.sameAs || p.surname || p.given);
  for (const s of SUBJECTS[type]) if (!present.some((p) => p.key === s)) throw new Invalid("act_subject_required");
  // Un âge ou un métier sans nom serait perdu sans rien dire.
  if (people.some((p) => !present.includes(p) && (p.age || p.occupation || p.residence || p.birthDate || p.birthPlace || p.deathDate || p.note))) throw new Invalid("act_name_missing");
  for (const p of present) if (p.sameAs && !present.some((o) => o.key === p.sameAs && PRINCIPALS[type].includes(o.role))) throw new Invalid();
  const chosen = present.filter((p) => PRINCIPALS[type].includes(p.role) && p.personId).map((p) => p.personId);
  if (new Set(chosen).size !== chosen.length) throw new Invalid("act_same_person");

  const source = object(body.source) ?? {};
  const sourceId = text(source.id, 100);
  const newSource = object(source.new);
  if ((sourceId === null) === (newSource === null)) throw new Invalid();
  const strings = (v: unknown, ok: (x: unknown) => boolean) => Object.fromEntries(Object.entries(object(v) ?? {}).filter(([, x]) => ok(x)));
  return {
    type,
    date: date(body.date),
    typedDate: text(body.date, 100) ?? "",
    time: time || null,
    place: place(body.place),
    notes: text(body.notes, 10000),
    sourceId,
    newSource,
    mediaId: newSource ? text(body.mediaId, 100) : null,
    people: present,
    choices: strings(body.choices, (x) => typeof x === "string") as Record<string, string>,
    births: strings(body.births, (x) => typeof x === "boolean") as Record<string, boolean>,
  };
}
