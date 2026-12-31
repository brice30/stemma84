/**
 * Le récit de famille : la vie des personnes d'une partie de l'arbre, écrite en
 * phrases, avec ses sources (écran Outils → Récit de famille).
 *
 * Il suit l'usage des généalogistes : un chapitre par génération, la numérotation
 * Sosa pour des ancêtres, d'Aboville pour des descendants, une source en note pour
 * chaque fait, une marque pour ce qui n'en a pas, et les questions encore ouvertes
 * à la fin. Rien n'est inventé : chaque phrase vient d'un champ de l'arbre, et un
 * âge ou une date calculés sont présentés comme tels.
 *
 * Le contenu est lu dans `db`, d'où les personnes vivantes et ce qui est privé ont
 * été retirés si on ne les a pas demandés (privacy/reader-view.ts). `base` est
 * l'arbre tel que le lecteur le voit : il ne sert qu'à suivre les liens et à ne
 * pas écrire « inconnu » là où quelqu'un est seulement masqué.
 */
import type { DatabaseSync } from "node:sqlite";
import { ageAt, ageText, calendarDay, computedAgeText, factDuring, factYears, fold, householdKind, notableFacts, notableInventions, parseGedcomDate, shortYear, type HistoryFact, type Preferences } from "@stemma84/core";
import { readHouseholds, type Household } from "../census/households.ts";
import { deedOf, type DeedPerson } from "../deeds/deeds.ts";
import { multipleBirths } from "../persons/births.ts";
import { privacyRules } from "../privacy/living.ts";
import { historyOf, localFacts, peopleArea } from "../persons/history.ts";
import { BIRTH, DEATH, personRecord, type PersonRecord, type PersonRef, type RecordCitation, type RecordEvent } from "../persons/record.ts";
import { enumerate, inPlace, isPhrase, numberText, ofName, phrase, rankText, timeText, whenText, word, type PhraseKey, type Run, type StoryLanguage } from "./phrases.ts";

export const STORY_SCOPES = ["ancestors", "paternal", "maternal", "descendants", "siblings", "person"] as const;
export type StoryScope = (typeof STORY_SCOPES)[number];
/** Personnes racontées au plus : au-delà, personne ne lirait, ni n'imprimerait. */
export const MAX_PEOPLE = 400;
/** Repères historiques par personne, au plus : le récit reste celui de la famille. */
const MAX_FACTS = 5;
/** Et grandes inventions. */
const MAX_INVENTIONS = 2;
/** Biens cités d'un acte notarié, au plus. */
const MAX_ASSETS = 10;
/** Texte repris d'un article de presse, avec les notes. */
const MAX_ARTICLE = 1500;
/** Personnes de l'acte sans fiche, telles que « Saisir un acte » les écrit dans la note (acts/apply.ts). */
const WITNESS_LINE = /^(Témoin|Déclarant|Parrain|Marraine|Officiant|Cité) : (.+)$/;
const WITNESS_ROLES: Record<string, PhraseKey | null> = { Témoin: "witness", Déclarant: "declarant", Parrain: "godfather", Marraine: "godmother", Officiant: "officiant", Cité: null };

export interface StoryOptions {
  personId: string;
  scope: StoryScope;
  generations: number;
  lang: StoryLanguage;
  /** Notes des fiches et des événements. */
  notes: boolean;
  /** Questions encore ouvertes, en annexe. */
  questions: boolean;
  /** Repères historiques : ce qui se passait pendant la vie de chacun, là où il a vécu. */
  history?: boolean;
  /** Sans les conclusions privées, même quand le récit montre le reste (jeton d'IA). */
  publicConclusions?: boolean;
  /** Les personnes vivantes sont demandées : les témoins d'un acte récent peuvent être nommés. */
  living?: boolean;
  /** Où lire les foyers recensés et les actes notariés : pour l'IA, une copie sans les vivants. */
  acts?: DatabaseSync;
}
export interface StoryParagraph {
  kind: "text" | "item" | "note" | "context";
  runs: Run[];
}
export interface StorySection {
  personId: string;
  number: string;
  name: string;
  years: string;
  portraitId: string | null;
  paragraphs: StoryParagraph[];
}
export interface StorySource {
  number: number;
  id: string;
  text: string;
  url: string | null;
  images: { id: string; mimeType: string }[];
}
export interface Story {
  title: string;
  intro: string[];
  method: string[];
  chapters: { title: string; sections: StorySection[] }[];
  questions: { personId: string; number: string; name: string; items: string[] }[];
  sources: StorySource[];
  /** Repères historiques cités, avec leur référence. */
  history: { title: string; years: string; source: string | null }[];
  /** Index : où l'on parle de chacun, par les numéros des personnes racontées. */
  people: { name: string; years: string; sections: { personId: string; number: string }[] }[];
  places: { name: string; sections: { personId: string; number: string }[] }[];
}

interface Kin {
  /** Parents et enfants, tels que l'arbre les relie. */
  parents: Map<string, { father: string | null; mother: string | null }>;
  children: Map<string, string[]>;
  families: Map<string, { partners: string[]; children: string[] }>;
}

function readKin(db: DatabaseSync): Kin {
  const sex = new Map((db.prepare("SELECT id, sex FROM persons WHERE deleted_at IS NULL").all() as { id: string; sex: string }[]).map((p) => [p.id, p.sex]));
  const parents: Kin["parents"] = new Map();
  const children: Kin["children"] = new Map();
  const families: Kin["families"] = new Map();
  for (const f of db.prepare("SELECT id, partner1_id AS a, partner2_id AS b FROM families WHERE deleted_at IS NULL").all() as { id: string; a: string | null; b: string | null }[])
    families.set(f.id, { partners: [f.a, f.b].filter((p): p is string => p !== null && sex.has(p)), children: [] });
  const couples = new Map((db.prepare("SELECT id, partner1_id AS a, partner2_id AS b FROM families WHERE deleted_at IS NULL").all() as { id: string; a: string | null; b: string | null }[]).map((f) => [f.id, f]));
  // Un enfant adopté a deux couples de parents : la filiation biologique est suivie d'abord.
  for (const c of db.prepare("SELECT family_id AS f, child_id AS c FROM family_children WHERE deleted_at IS NULL ORDER BY relation <> 'biological', position").all() as { f: string; c: string }[]) {
    const couple = couples.get(c.f);
    if (!couple || !sex.has(c.c)) continue;
    families.get(c.f)!.children.push(c.c);
    const [a, b] = [couple.a, couple.b].map((p) => (p && sex.has(p) ? p : null));
    if (!parents.has(c.c)) parents.set(c.c, sex.get(a ?? "") === "F" || sex.get(b ?? "") === "M" ? { father: b!, mother: a! } : { father: a!, mother: b! });
    for (const p of [a, b]) if (p) children.set(p, [...(children.get(p) ?? []), c.c]);
  }
  // Du plus vieux au plus jeune ; un enfant sans date garde la place qu'il a dans l'arbre.
  const births = new Map((db.prepare(`SELECT person_id AS id, MIN(date_sort) AS date FROM events WHERE deleted_at IS NULL AND date_sort IS NOT NULL AND type IN (${BIRTH.map(() => "?").join(",")}) GROUP BY person_id`).all(...BIRTH) as { id: string; date: string }[]).map((b) => [b.id, b.date]));
  const byBirth = (list: string[]) => {
    const dated = list.filter((id) => births.has(id)).sort((a, b) => births.get(a)!.localeCompare(births.get(b)!));
    list.forEach((id, i) => {
      if (births.has(id)) list[i] = dated.shift()!;
    });
  };
  for (const list of children.values()) byBirth(list);
  for (const f of families.values()) byBirth(f.children);
  return { parents, children, families };
}

/** Qui raconter, par génération, avec son numéro. */
function choose(kin: Kin, o: StoryOptions): { id: string; number: string }[][] {
  if (o.scope === "person") return [[{ id: o.personId, number: "1" }]];
  // La fratrie : les enfants des deux mêmes parents ; les demi-frères et sœurs n'en sont pas.
  const origin = o.scope === "siblings" ? kin.parents.get(o.personId) : undefined;
  const sameParents = (id: string) => kin.parents.get(id)?.father === origin?.father && kin.parents.get(id)?.mother === origin?.mother;
  const siblings = [...new Set(kin.children.get(origin?.father ?? origin?.mother ?? "") ?? [])].filter(sameParents);
  const first = siblings.length ? siblings : [o.personId];
  const down = o.scope === "descendants" || o.scope === "siblings";
  const seen = new Set(first);
  const levels = [first.map((id, i) => ({ id, number: String(i + 1) }))];
  while (levels.length < (o.scope === "siblings" ? 2 : o.generations)) {
    const next: { id: string; number: string }[] = [];
    for (const p of levels.at(-1)!) {
      if (down) {
        const children = [...new Set(kin.children.get(p.id) ?? [])];
        children.forEach((id, i) => {
          if (!seen.has(id)) next.push({ id, number: `${p.number}.${i + 1}` });
          seen.add(id);
        });
        continue;
      }
      const { father, mother } = kin.parents.get(p.id) ?? { father: null, mother: null };
      const sosa = BigInt(p.number);
      for (const [id, number] of [[father, sosa * 2n], [mother, sosa * 2n + 1n]] as const) {
        if (!id || (number === 3n && o.scope === "paternal") || (number === 2n && o.scope === "maternal") || seen.has(id)) continue;
        seen.add(id);
        next.push({ id, number: String(number) });
      }
    }
    if (next.length === 0) break;
    levels.push(next);
  }
  // Les parents ouvrent le récit. La place est gardée même sans eux : le titre des chapitres en dépend.
  if (o.scope === "siblings") levels.unshift([[origin?.father, "I"], [origin?.mother, "II"]].flatMap(([id, number]) => (id && !seen.has(id) ? [{ id, number: number! }] : [])));
  return levels;
}

const fullName = (p: { given: string; surname: string }) => [p.given, p.surname.toUpperCase()].filter(Boolean).join(" ") || "?";
const lower = (s: string) => (/^[A-ZÀ-Þ][a-zà-ÿ]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** Les notes sont écrites avec un peu de mise en forme (« **Grade** : ») : le récit n'en garde que le texte. */
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").trim();

export function writeStory(db: DatabaseSync, base: DatabaseSync, o: StoryOptions, criteria: Preferences["completeness"], hides: boolean): Story {
  const L = o.lang;
  const kin = readKin(base);
  const exists = db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL");
  const shown = (id: string) => exists.get(id) !== undefined;
  const levels = choose(kin, o);
  let room = MAX_PEOPLE;
  let truncated = false;
  const told = levels.map((level) =>
    level.filter((p) => {
      if (!shown(p.id)) return false;
      if (room-- > 0) return true;
      truncated = true;
      return false;
    }),
  );
  const numbers = new Map(told.flat().map((p) => [p.id, p.number]));

  const records = new Map<string, PersonRecord | null>();
  const record = (id: string) => {
    if (!records.has(id)) {
      const found = personRecord(db, id, criteria);
      if (found && o.publicConclusions) found.conclusions = found.conclusions.filter((c) => !c.isPrivate);
      records.set(id, found);
    }
    return records.get(id)!;
  };
  const dateIn = (r: PersonRecord | null, types: string[]) => types.map((type) => r?.events.find((e) => e.type === type && e.date)).find(Boolean) ?? null;
  const birthDate = (id: string | null | undefined) => (id ? (dateIn(record(id), BIRTH)?.date ?? null) : null);

  const sourceRow = db.prepare("SELECT s.view, s.url FROM sources s WHERE s.id = ?");
  const evidenceRow = db.prepare("SELECT s.title, s.call_number, r.name AS repository FROM sources s LEFT JOIN repositories r ON r.id = s.repository_id WHERE s.id = ?");
  const evidenceImages = db.prepare("SELECT id, mime_type AS mimeType FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position, created_at, rowid");
  const sources = new Map<string, StorySource>();
  const local = o.history ? localFacts(db) : [];
  const cited = new Map<string, HistoryFact>();
  const cite = (citations: RecordCitation[]): Run[] => {
    if (citations.length === 0) return [{ unsourced: true }];
    return citations.map((c) => {
      let s = sources.get(c.sourceId);
      if (!s) {
        const { view, url } = sourceRow.get(c.sourceId) as { view: string | null; url: string | null };
        // Le titre donne souvent déjà la cote ou la vue : elles ne sont pas répétées.
        const extra = [c.repository, c.callNumber, view ? phrase(L, "noteView", "U", { view }).join("") : null].filter((x): x is string => Boolean(x) && !c.title.includes(x!));
        s = { number: sources.size + 1, id: c.sourceId, text: [c.title, ...extra].join(", "), url, images: c.images.map(({ id, mimeType }) => ({ id, mimeType })) };
        sources.set(c.sourceId, s);
      }
      return { source: s.number };
    });
  };

  /** Les actes d'une preuve, numérotés avec les autres sources. */
  const citeEvidence = (sourceId: string): Run[] => {
    const s = evidenceRow.get(sourceId) as { title: string; call_number: string | null; repository: string | null } | undefined;
    if (!s) return [];
    const images = evidenceImages.all(sourceId) as unknown as RecordCitation["images"];
    return cite([{ sourceId, title: s.title, repository: s.repository, callNumber: s.call_number, images } as RecordCitation]);
  };

  /** Une conclusion : la question, ce qui va dans un sens et dans l'autre, puis le degré et la conclusion. */
  const concluded = (c: PersonRecord["conclusions"][number]): StoryParagraph[] => {
    const side = (which: "for" | "against"): Run[] => {
      const items = c.evidence.filter((e) => e.side === which);
      if (!items.length) return [];
      return [word(L, which === "for" ? "evidenceFor" : "evidenceAgainst"), ...items.flatMap((e, i) => [i ? " ; " : "", plain(e.text) || e.sourceTitle || "", ...(e.sourceId ? citeEvidence(e.sourceId) : [])]), ". "];
    };
    return [
      { kind: "text", runs: [`${word(L, "question")}${c.question} `, ...side("for"), ...side("against"), word(L, `certainty_${c.certainty}`), c.conclusion ? plain(c.conclusion) : ""] },
    ];
  };

  const acts = o.acts ?? db;
  let households: Map<string, Household> | null = null;
  /** Le foyer recensé où se trouve cet événement. */
  const householdAt = (eventId: string) => (households ??= new Map(readHouseholds(acts).flatMap((h) => h.members.flatMap((m) => (m.eventId ? [[m.eventId, h] as const] : []))))).get(eventId);
  let twins: Map<string, string[]> | null = null;
  const bornWith = (id: string) =>
    ((twins ??= new Map(multipleBirths(db).filter((b) => b.status !== "dismissed").flatMap((b) => b.members.map((m) => [m, b.members.filter((x) => x !== m)] as const)))).get(id) ?? []).filter(shown);
  /** Foyers, actes notariés et articles déjà racontés, et avec qui. */
  const toldWith = new Map<string, string>();

  const sameName = (text: string, p: { given: string; surname: string }) => {
    const words = new Set(fold(text).split(/[^\p{L}\d]+/u));
    const all = [...fold(p.surname).split(/[^\p{L}\d]+/u), fold(p.given).split(/[^\p{L}\d]+/u)[0]!].filter(Boolean);
    return all.length > 0 && all.every((w) => words.has(w));
  };
  let hiddenNames: { given: string; surname: string }[] | null = null;
  /** Ce nom écrit est-il celui d'une personne masquée dans ce récit ? */
  const isHidden = (text: string) =>
    (hiddenNames ??= db === base ? [] : (base.prepare("SELECT n.person_id AS id, IFNULL(n.given, '') AS given, IFNULL(n.surname, '') AS surname FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL WHERE n.deleted_at IS NULL").all() as { id: string; given: string; surname: string }[]).filter((n) => !shown(n.id))).some((n) => sameName(text, n));
  const lastPrivateYear = new Date().getFullYear() - privacyRules(base).livingYears;
  /** Tous ceux que l'acte nomme sont-ils tenus pour morts ? */
  const isOld = (gedcom: string | null) => {
    const latest = parseGedcomDate(gedcom)?.latest ?? null;
    return latest !== null && calendarDay(latest).year <= lastPrivateYear;
  };
  /** La note d'un événement, partagée : les témoins sans fiche, puis le reste. */
  const witnesses = (e: RecordEvent): { named: string[]; rest: string } => {
    if (!o.living && !isOld(e.date)) return { named: [], rest: e.notes ?? "" };
    const named: string[] = [];
    const rest = (e.notes ?? "").split("\n").filter((line) => {
      const m = WITNESS_LINE.exec(line.trim());
      if (!m) return true;
      const [name, ...more] = m[2]!.split(", ");
      if (isHidden(name!)) return false;
      const role = WITNESS_ROLES[m[1]!];
      if (!e.participants.some((p) => sameName(name!, p.person))) named.push([name, role && word(L, role), ...more].filter(Boolean).join(", "));
      return false;
    });
    return { named, rest: rest.join("\n") };
  };

  // Index, remplis au fil de l'écriture.
  let current = { personId: "", number: "" };
  const people = new Map<string, Story["people"][number]>();
  const places = new Map<string, Story["places"][number]>();
  const note = <T extends { sections: { personId: string; number: string }[] }>(map: Map<string, T>, key: string, make: () => T) => {
    const entry = map.get(key) ?? make();
    map.set(key, entry);
    if (!entry.sections.some((s) => s.personId === current.personId)) entry.sections.push(current);
  };
  const mention = (p: PersonRef): Run[] => {
    note(people, p.id, () => ({ name: [p.surname.toUpperCase(), p.given].filter(Boolean).join(" ") || "?", years: p.years, sections: [] }));
    const number = numbers.get(p.id);
    return [{ person: p.id, text: fullName(p), ...(number && p.id !== current.personId && o.scope !== "person" ? { number } : {}) }];
  };
  const placeOf = (e: RecordEvent) => {
    if (!e.place) return "";
    note(places, e.place.short, () => ({ name: e.place!.short, sections: [] }));
    return inPlace(L, e.place.short) + (e.placeDetail ? ` (${e.placeDetail})` : "");
  };
  const spaced = (s: string) => (s ? ` ${s}` : "");
  const facts = (e: RecordEvent) => {
    const where = spaced(placeOf(e));
    const day = parseGedcomDate(e.date);
    // Une heure ne se dit qu'avec un jour précis.
    const time = day?.qualifier === "exact" && day.precision === "day" ? timeText(L, e.time) : "";
    return { when: spaced(whenText(L, e.date)) + (time ? (where ? `, ${time},` : ` ${time}`) : ""), where };
  };
  const ageFor = (e: RecordEvent, id: string) => {
    const a = e.ages.find((x) => x.personId === id);
    // Un âge impossible trahit une date fausse (Outils → Contrôle) : il n'est pas raconté.
    if (a?.computed && a.computed.maxYears > 115) return "";
    return a ? (a.computed ? computedAgeText(a.computed, L) : ageText(a.stated, L)) : "";
  };
  /** La phrase, son point, puis ses sources. */
  const sentence = (runs: Run[], marks: Run[] = []): Run[] => [...runs, ...marks, ". "];

  /** Le degré le plus faible des conclusions sur ce parent, dit après son nom ; rien s'il est certain. */
  const doubtful = (r: PersonRecord, topic: "father" | "mother"): Run[] => {
    const weakest = (["open", "possible", "probable"] as const).find((c) => r.conclusions.some((x) => x.topic === topic && x.certainty === c));
    return weakest ? [` (${word(L, `link_${weakest}`)})`] : [];
  };

  const childOf = (r: PersonRecord): Run[] => {
    const origin = r.parents[0];
    const known = ([["father", origin?.father], ["mother", origin?.mother]] as const).filter((x): x is readonly ["father" | "mother", PersonRef] => Boolean(x[1]));
    if (known.length === 0) return [];
    if (L === "en") return [`, ${r.sex === "M" ? "son" : r.sex === "F" ? "daughter" : "child"} of `, ...enumerate(L, known.map(([topic, p]) => [...mention(p), ...doubtful(r, topic)]))];
    return [`, ${r.sex === "M" ? "fils" : r.sex === "F" ? "fille" : "enfant"} `, ...enumerate(L, known.map(([topic, p]) => [ofName(fullName(p)), ...mention(p), ...doubtful(r, topic)]))];
  };

  /** « , fille de X et de Y, » : la virgule se referme si la phrase continue. */
  const aside = (parents: Run[], goesOn: boolean): Run[] => (parents.length && goesOn ? [...parents, ","] : parents);

  /** Ce que l'acte dit de plus : témoins, parrain, marraine, et les notes si elles sont demandées. */
  const extras = (e: RecordEvent): Run[] => {
    const { named } = witnesses(e);
    return [
      ...(e.participants.length ? sentence(phrase(L, "named", "U", { list: enumerate(L, e.participants.map((p) => [...mention(p.person), p.role === "other" ? "" : ` (${word(L, p.role as PhraseKey)})`])) })) : []),
      ...(named.length ? sentence(phrase(L, "namedText", "U", { list: named.join(" ; ") })) : []),
    ];
  };
  const eventNotes = (e: RecordEvent): StoryParagraph[] => (o.notes ? [e.details, witnesses(e).rest].filter((x): x is string => Boolean(x?.trim())).map((x) => ({ kind: "note" as const, runs: [plain(x)] })) : []);

  const genericEvent = (e: RecordEvent, sex: string): Run[] => {
    const known = isPhrase(e.type) && /^[A-Z]{4}$|^DIV$/.test(e.type);
    const runs = known ? [...phrase(L, e.type as PhraseKey, sex, facts(e)), ...(e.label ? [` (${e.label})`] : [])] : phrase(L, "other", sex, { ...facts(e), label: e.label ?? word(L, "otherEvent") });
    return [...sentence(runs, cite(e.citations)), ...extras(e)];
  };

  const refOf = (id: string): PersonRef => {
    const r = record(id)!;
    return { id, sex: r.sex, given: r.names[0]?.given ?? "", surname: r.names[0]?.surname ?? "", years: r.years };
  };
  const nameOf = (id: string) => refOf(id).given || fullName(refOf(id));

  /** Un recensement et ceux qui vivaient là ; null si l'on n'en connaît pas d'autre. Aucune parenté n'est déduite. */
  const census = (r: PersonRecord, e: RecordEvent): Run[] | null => {
    const h = householdAt(e.id);
    const me = h?.members.find((m) => m.personId === r.id);
    if (!h || !me) return null;
    // Saisi fiche par fiche et sans adresse : la page peut réunir plusieurs foyers, on s'en tient aux proches.
    const sure = h.householdId !== null || Boolean(h.placeDetail);
    const kinOf = new Set([...r.parents.flatMap((p) => [p.father, p.mother, ...p.siblings]), ...r.unions.flatMap((u) => [u.partner, ...u.children])].flatMap((p) => (p ? [p.id] : [])));
    const seen = new Set([r.id]);
    const others = h.members.filter((m) => {
      if (!m.personId) return true;
      if (seen.has(m.personId) || !shown(m.personId) || (!sure && !kinOf.has(m.personId))) return false;
      seen.add(m.personId);
      return true;
    });
    if (!others.length) return null;
    const marks = e.citations.length || !h.sourceId ? cite(e.citations) : citeEvidence(h.sourceId);
    const before = toldWith.get(h.key);
    if (before) return sentence(phrase(L, "censusTold", r.sex, { ...facts(e), person: nameOf(before) }), marks);
    if (sure) toldWith.set(h.key, r.id);
    // Le lien écrit est celui avec le chef : il ne se dit tel quel qu'à côté du chef.
    const kind = householdKind(me.relation);
    const self = me.relation && (kind === "family" || kind === "other") ? phrase(L, "censusSelf", r.sex, { relation: me.relation }) : [];
    const list = others.map((m): Run[] => {
      const k = householdKind(m.relation);
      const link = k === "head" ? word(L, "censusHead") : kind === "head" || k === "other" ? (m.relation ?? m.occupation) : null;
      const detail = [link, ageText(m.age, L)].filter(Boolean).join(", ");
      return [...(m.personId ? mention(refOf(m.personId)) : [fullName({ given: m.given ?? "", surname: m.surname ?? "" })]), detail ? ` (${detail})` : ""];
    });
    return [...sentence(phrase(L, "census", r.sex, { ...facts(e), self, list: enumerate(L, list) }), marks), ...(h.hidden ? sentence([word(L, "censusHidden")]) : [])];
  };

  const sourceDate = db.prepare("SELECT document_date_gedcom AS date, document_date_sort AS sort FROM sources WHERE id = ?");
  /** Un acte notarié détaillé : le rôle de la personne ; le reste de l'acte, une seule fois dans le récit. */
  const deed = (r: PersonRecord, sourceId: string): { sort: string; paragraphs: StoryParagraph[] } | null => {
    const d = deedOf(acts, sourceId);
    const mine = d?.people.filter((p) => p.person?.id === r.id) ?? [];
    if (!d || !mine.length) return null;
    const { date, sort } = sourceDate.get(sourceId) as { date: string | null; sort: string | null };
    /** « héritier (fils aîné ; part : un tiers) » ; déjà entre parenthèses, sans en rouvrir. */
    const part = (p: DeedPerson, sex: string, inside = false) => {
      const role = p.role === "other" ? "" : phrase(L, `role_${p.role}` as PhraseKey, sex).join("");
      const more = [p.relation, p.share && phrase(L, "deedShare", "U", { share: p.share }).join("")].filter(Boolean).join(" ; ");
      return role && more ? (inside ? `${role} ; ${more}` : `${role} (${more})`) : role || more;
    };
    const roles = mine.map((p) => part(p, r.sex)).filter(Boolean);
    const notary = [d.notary, d.notaryPlace].filter(Boolean).join(", ");
    const runs = sentence(
      phrase(L, "deed", r.sex, {
        when: spaced(whenText(L, date)),
        deed: word(L, `deed_${d.type}` as PhraseKey),
        role: roles.length ? phrase(L, "deedAs", "U", { list: enumerate(L, roles.map((x) => [x])) }) : "",
        notary: notary ? phrase(L, "deedNotary", "U", { notary }) : "",
      }),
      citeEvidence(sourceId),
    );
    const out: StoryParagraph[] = [{ kind: "text", runs }];
    const before = toldWith.get(`deed ${sourceId}`);
    if (before) runs.push(...sentence(phrase(L, "deedTold", "U", { person: nameOf(before) })));
    else {
      toldWith.set(`deed ${sourceId}`, r.id);
      const others = d.people.filter((p) => p.person?.id !== r.id && (p.person ? shown(p.person.id) : p.name));
      if (others.length)
        runs.push(
          ...sentence(
            phrase(L, "named", "U", {
              list: enumerate(L, others.map((p) => {
                const said = part(p, p.person ? record(p.person.id)!.sex : "U", true);
                return [...(p.person ? mention(refOf(p.person.id)) : [p.name!]), said ? ` (${said})` : ""];
              })),
            }),
          ),
        );
      if (d.assets.length) {
        const list = d.assets.slice(0, MAX_ASSETS).map((a) => {
          const what = [a.description ? plain(a.description).replace(/\s*\.$/, "") : word(L, `asset_${a.kind}` as PhraseKey), a.location].filter(Boolean).join(", ");
          return `${a.kind === "debt" && a.description ? `${word(L, "deedDebt")} – ` : ""}${what}${a.amount ? ` (${a.amount})` : ""}`;
        });
        if (d.assets.length > MAX_ASSETS) list.push(phrase(L, "deedMore", "U", { n: String(d.assets.length - MAX_ASSETS) }).join(""));
        runs.push(...sentence(phrase(L, "deedAssets", "U", { list: list.join(" ; ") })));
        // Un montant illisible, ou approximatif : le total serait faux.
        if (d.assets.filter((a) => a.amount).length > 1 && !d.totals.unread && d.totals.sums.every((x) => !x.about))
          runs.push(...sentence(phrase(L, d.totals.sums.some((x) => x.debts) ? "deedTotalNet" : "deedTotal", "U", { total: d.totals.sums.map((x) => x.net).join(" ; ") })));
      }
      if (o.notes && d.notes?.trim()) out.push({ kind: "note", runs: [plain(d.notes)] });
    }
    return { sort: sort ?? "", paragraphs: out };
  };

  const pressRows = db.prepare(
    `SELECT s.id, s.document, s.page, s.article_genre AS genre, s.document_date_gedcom AS date, s.transcription, MAX(CASE WHEN c.person_id = ?1 THEN c.note END) AS role
     FROM sources s JOIN citations c ON c.source_id = s.id AND c.deleted_at IS NULL
     LEFT JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL
     LEFT JOIN families f ON f.id = COALESCE(e.family_id, c.family_id) AND f.deleted_at IS NULL
     WHERE s.deleted_at IS NULL AND s.kind = 'press' AND (c.person_id = ?1 OR e.person_id = ?1 OR f.partner1_id = ?1 OR f.partner2_id = ?1)
     GROUP BY s.id ORDER BY s.document_date_sort IS NULL, s.document_date_sort, s.title`,
  );
  /** Les articles de presse qui parlent d'elle ; leur texte, avec les notes, une seule fois dans le récit. */
  const press = (r: PersonRecord): StoryParagraph[] =>
    (pressRows.all(r.id) as Record<"id" | "document" | "page" | "genre" | "date" | "transcription" | "role", string | null>[]).flatMap((a) => {
      const role = a.role?.trim();
      const what = [word(L, `press_${a.genre ?? "other"}` as PhraseKey), a.document, a.page && phrase(L, "pressPage", "U", { page: a.page }).join("")].filter(Boolean).join(", ") + (role ? (L === "fr" ? ` (« ${role} »)` : ` (“${role}”)`) : "");
      const out: StoryParagraph[] = [{ kind: "text", runs: sentence(phrase(L, "press", r.sex, { when: spaced(whenText(L, a.date)), what }), citeEvidence(a.id!)) }];
      const text = plain(a.transcription ?? "");
      if (o.notes && text && !toldWith.has(`press ${a.id}`)) {
        toldWith.set(`press ${a.id}`, r.id);
        const cut = text.length > MAX_ARTICLE ? `${text.slice(0, MAX_ARTICLE).replace(/\s+\S*$/, "")} […]` : text;
        out.push({ kind: "note", runs: [L === "fr" ? `« ${cut} »` : `“${cut}”`] });
      }
      return out;
    });

  function section(id: string, number: string): StorySection {
    const r = record(id)!;
    current = { personId: id, number };
    const sex = r.sex;
    const self: PersonRef = { id, sex, given: r.names[0]?.given ?? "", surname: r.names[0]?.surname ?? "", years: r.years };
    const name = mention(self);
    const say = (key: PhraseKey, values: Record<string, string | Run[]> = {}) => phrase(L, key, sex, { name, ...values });
    const out: StoryParagraph[] = [];
    const paragraph = (runs: Run[], ...after: StoryParagraph[]) => {
      if (runs.length) out.push({ kind: "text", runs });
      out.push(...after);
    };
    const used = new Set<string>();
    const take = (...types: string[]) => types.flatMap((type) => r.events.filter((e) => e.type === type && !used.has(e.id))).map((e) => (used.add(e.id), e));
    const told = (e: RecordEvent) => Boolean(e.date || e.place);

    // Naissance, baptême, parents.
    const births = take("BIRT");
    const baptisms = take("CHR", "BAPM");
    const birth = births.find(told);
    const baptism = baptisms.find(told);
    const parents = childOf(r);
    const start: Run[] = [];
    if (birth) {
      start.push(...sentence(say("birth", { ...facts(birth), parents }), cite(birth.citations)));
      for (const e of births.filter((x) => x !== birth && told(x))) start.push(...sentence(say("otherInfo", facts(e)), cite(e.citations)));
      start.push(...extras(birth));
    } else if (r.estimatedBirth) {
      const from = [...r.events, ...r.unions.flatMap((u) => u.events)].find((e) => e.id === r.estimatedBirth!.eventId);
      start.push(...sentence(say("birthEstimated", { when: spaced(whenText(L, r.estimatedBirth.date)), age: ageText(r.estimatedBirth.age, L), date: spaced(whenText(L, r.estimatedBirth.eventDate)) }), from ? cite(from.citations) : []));
      if (parents.length) start.push(...sentence(say("birthParents", { parents: [String(parents[0]).replace(/^, /, ""), ...parents.slice(1)] })));
    } else if (baptism) start.push(...sentence(say("baptismOnly", { ...facts(baptism), parents }), cite(baptism.citations)), ...extras(baptism));
    else start.push(...sentence(say("birthUnknown", { parents })));
    if (baptism && (birth || r.estimatedBirth)) start.push(...sentence(say("baptism", facts(baptism)), cite(baptism.citations)), ...extras(baptism));

    const origin = r.parents[0];
    const born = (birth ?? baptism)?.date ?? null;
    if (origin && born) {
      const ageOf = (p: PersonRef | null) => computedAgeText(ageAt(birthDate(p?.id), born), L);
      const [father, mother] = [ageOf(origin.father), ageOf(origin.mother)];
      if (father && mother) start.push(...sentence(say("parentsAges", { father, mother })));
      else if (father || mother) start.push(...sentence(say(father ? "fatherAge" : "motherAge", { father, mother })));
    }
    if (origin) {
      // Un frère ou une sœur masqués : le nombre et le rang seraient faux.
      const complete = (kin.families.get(origin.familyId)?.children.length ?? 0) === origin.siblings.length + 1;
      const n = origin.siblings.length + 1;
      if (complete && n > 1) {
        const order = [id, ...origin.siblings.map((s) => s.id)].map((x) => ({ x, date: dateIn(record(x), BIRTH)?.dateSort ?? null }));
        const rank = order.filter((s) => s.date !== null && s.date < (order[0]!.date ?? "")).length + 1;
        const clear = order.every((s) => s.date !== null) && new Set(order.map((s) => s.date)).size === n;
        start.push(...sentence(clear ? say("siblingRank", { rank: rankText(L, rank, rank === n, sex), n: numberText(L, n) }) : say("siblings", { n: numberText(L, n) })));
      }
      const together = bornWith(id);
      if (together.length) start.push(...sentence(say("bornWith", { list: enumerate(L, together.map((x) => mention(refOf(x)))) })));
      // Un parent perdu pendant l'enfance.
      const ownDeath = dateIn(r, DEATH)?.dateSort;
      for (const [parent, key] of [[origin.father, "fatherDies"], [origin.mother, "motherDies"]] as const) {
        const death = parent ? dateIn(record(parent.id), DEATH) : null;
        const age = death ? ageAt(born, death.date) : null;
        if (death && age && age.maxYears < 21 && (!ownDeath || ownDeath > (death.dateSort ?? ""))) start.push(...sentence(say(key, { age: computedAgeText(age, L), when: spaced(whenText(L, death.date)) })));
      }
    }
    paragraph(start, ...[...births, ...baptisms].flatMap(eventNotes));

    // Métiers, domiciles, puis le reste de la vie dans l'ordre des dates.
    const life: Run[] = [];
    const notes: StoryParagraph[] = [];
    const jobs = take("OCCU").filter((e) => e.label);
    if (jobs.length)
      life.push(
        ...sentence(
          say("occupations", {
            list: enumerate(L, jobs.map((e) => {
              const { when, where } = facts(e);
              const detail = `${when}${where}`.trim();
              return [lower(e.label!) + (detail ? ` (${detail})` : ""), ...cite(e.citations)];
            }), "then"),
          }),
        ),
      );
    const homes = take("RESI").filter((e) => e.place);
    // Les recensements : avec le foyer quand on le connaît, sinon comme un domicile.
    const counted: Run[] = [];
    const own = take("CENS");
    const couple = r.unions.flatMap((u) => u.events.filter((e) => e.type === "CENS"));
    for (const e of [...own, ...couple].sort((a, b) => (a.dateSort ?? "9999").localeCompare(b.dateSort ?? "9999"))) {
      const runs = census(r, e);
      if (runs) counted.push(...runs);
      else if (e.place) homes.push(e);
      else continue;
      used.add(e.id);
    }
    homes.sort((a, b) => (a.dateSort ?? "9999").localeCompare(b.dateSort ?? "9999"));
    if (homes.length) life.push(...sentence(say("homes", { list: enumerate(L, homes.map((e) => [`${facts(e).where}${facts(e).when}`.trim(), ...cite(e.citations)]), "then") })));
    life.push(...counted);
    notes.push(...[...jobs, ...homes.filter((e) => e.type === "RESI"), ...own].flatMap(eventNotes));
    const deaths = take("DEAT");
    const ends = take("BURI", "CREM");
    const after = take("PROB");
    for (const e of r.events.filter((x) => !used.has(x.id))) {
      life.push(...genericEvent(e, sex));
      notes.push(...eventNotes(e));
    }
    paragraph(life, ...notes);

    // Unions et enfants.
    for (const u of r.unions) {
      const couple = kin.families.get(u.familyId);
      const other = couple?.partners.find((p) => p !== id) ?? null;
      const wedding = u.events.find((e) => e.type === "MARR");
      const runs: Run[] = [];
      // Le couple est raconté une fois : avec le premier des deux qui a sa place dans le récit.
      const elsewhere = u.partner && sectionsDone.has(u.partner.id);
      const partnerRecord = u.partner ? record(u.partner.id) : null;
      const partner = u.partner ? mention(u.partner) : [];
      const partnerParents = partnerRecord && !numbers.has(u.partner!.id) ? childOf(partnerRecord) : [];
      if (!u.partner) runs.push(...sentence(say(other ? "marriesHidden" : "partnerUnknown")));
      else if (wedding) {
        runs.push(...sentence(say("marries", { partner, parents: aside(partnerParents, Boolean(wedding.date || wedding.place)), ...facts(wedding) }), cite(wedding.citations)));
        const [own, theirs] = [ageFor(wedding, id), ageFor(wedding, u.partner.id)];
        if (!elsewhere && own) runs.push(...sentence(theirs ? say("ages", { own, partner: u.partner.given || fullName(u.partner), other: theirs }) : say("ownAge", { own })));
        if (!elsewhere) runs.push(...extras(wedding));
      } else runs.push(...sentence(say("partner", { partner, parents: partnerParents })));
      if (elsewhere) {
        runs.push(...sentence(say("told", { partner: u.partner!.given || fullName(u.partner!) })));
        paragraph(runs);
      } else {
        const others = u.events.filter((e) => e !== wedding && !used.has(e.id));
        for (const e of others) runs.push(...genericEvent(e, "U"));
        // Le conjoint qui n'a pas de place à lui dans le récit : sa vie en deux phrases.
        if (partnerRecord && !numbers.has(partnerRecord.id)) {
          const start = [...BIRTH].map((type) => partnerRecord.events.find((e) => e.type === type && told(e))).find(Boolean);
          const end = [...DEATH].map((type) => partnerRecord.events.find((e) => e.type === type && told(e))).find(Boolean);
          if (start) runs.push(...sentence(phrase(L, "spouseLife", partnerRecord.sex, { name: u.partner!.given || fullName(u.partner!), ...facts(start) }), cite(start.citations)));
          if (end) runs.push(...sentence(phrase(L, "spouseDeath", partnerRecord.sex, { name: u.partner!.given || fullName(u.partner!), ...facts(end) }), cite(end.citations)));
        }
        const all = (couple?.children.length ?? 0) === u.children.length;
        if (u.children.length) runs.push(...phrase(L, !all ? "someChildren" : u.children.length === 1 ? "child" : "children", sex, { n: upper(numberText(L, u.children.length)) }));
        paragraph(
          runs,
          ...[...u.children].sort((a, b) => couple!.children.indexOf(a.id) - couple!.children.indexOf(b.id)).map((c): StoryParagraph => {
            const child = record(c.id);
            const age = ageAt(birthDate(c.id), dateIn(child, DEATH)?.date);
            return { kind: "item", runs: [...mention(c), ...(c.years ? [` (${c.years})`] : []), ...(age && age.maxYears < 15 ? phrase(L, "childDied", c.sex, { age: computedAgeText(age, L) }) : [])] };
          }),
          ...u.events.flatMap(eventNotes),
          ...(o.notes ? u.notes.map((n) => ({ kind: "note" as const, runs: [plain([n.title, n.text].filter(Boolean).join(" : "))] })) : []),
        );
      }
      // Veuvage : seulement si les deux dates le disent, et sans divorce entre-temps.
      const lost = partnerRecord ? dateIn(partnerRecord, DEATH) : null;
      const ownEnd = dateIn(r, DEATH);
      const age = lost ? computedAgeText(ageAt(born, lost.date), L) : "";
      if (lost?.dateSort && ownEnd?.dateSort && lost.dateSort < ownEnd.dateSort && age && !u.events.some((e) => e.type === "DIV" || e.type === "ANUL"))
        paragraph(sentence(say("widowed", { partner: u.partner!.given || fullName(u.partner!), when: spaced(whenText(L, lost.date)), age })));
    }

    // Actes notariés : ceux de son vivant, puis ceux de sa succession.
    const ownDeath = dateIn(r, DEATH)?.dateSort ?? "9999";
    const deeds = [...new Set(r.deeds.map((d) => d.sourceId))].flatMap((sourceId) => deed(r, sourceId) ?? []);
    out.push(...deeds.filter((d) => d.sort < ownDeath).flatMap((d) => d.paragraphs));

    // Décès.
    const end: Run[] = [];
    const death = deaths.find(told);
    if (death) {
      const age = ageFor(death, id);
      end.push(...sentence(say("death", { ...facts(death), age: age ? (L === "fr" ? `, à ${age}` : `, aged ${age}`) : "" }), cite(death.citations)));
      for (const e of deaths.filter((x) => x !== death && told(x))) end.push(...sentence(say("otherInfo", facts(e)), cite(e.citations)));
      end.push(...extras(death));
    }
    for (const e of ends.filter(told)) end.push(...sentence(say(e.type === "CREM" ? "cremation" : "burial", facts(e)), cite(e.citations)), ...extras(e));
    if (r.labels.diedForFrance) end.push(...sentence(say("france")));
    for (const e of after) end.push(...genericEvent(e, sex));
    paragraph(end, ...[...deaths, ...ends, ...after].flatMap(eventNotes));

    out.push(...deeds.filter((d) => d.sort >= ownDeath).flatMap((d) => d.paragraphs), ...press(r));

    // L'époque : des repères à côté de la vie, jamais présentés comme la cause de quoi que ce soit.
    const bornSort = (birth ?? baptism)?.dateSort;
    const lastSort = dateIn(r, DEATH)?.dateSort ?? [...r.events, ...r.unions.flatMap((u) => u.events)].map((e) => e.dateSort ?? "").sort().at(-1);
    if (o.history && born && bornSort && lastSort) {
      const lived = historyOf(peopleArea(db, [id]), local).filter((f) => factDuring(f, bornSort, lastSort));
      const around = [...notableFacts(lived, MAX_FACTS), ...notableInventions(lived, MAX_INVENTIONS)].sort((a, b) => a.sort.localeCompare(b.sort));
      const items = around.map((f, i) => {
        cited.set(f.id, f);
        const age = f.sort > bornSort ? computedAgeText(ageAt(born, f.date), L) : "";
        // « Choléra de 1832 » dit déjà son année.
        const years = f[L].title.includes(f.sort.slice(0, 4)) ? "" : `, ${factYears(f, L)}`;
        return `${i ? " ; " : ""}${f[L].title}${years}${age ? ` (${age})` : ""}`;
      });
      if (items.length) out.push({ kind: "context", runs: [word(L, "historyAround"), ...items, "."] });
    }

    // Les cas difficiles ; ceux qui restent ouverts vont avec les questions, à la fin, quand elles sont demandées.
    for (const c of r.conclusions) if (c.certainty !== "open" || !o.questions) out.push(...concluded(c));

    // Notes de la fiche ; celles de recherche restent dans l'application.
    if (o.notes) for (const n of r.notes.filter((x) => x.kind !== "research" && x.text.trim())) out.push({ kind: "note", runs: [plain([n.title, n.text].filter(Boolean).join(n.text.includes("\n") ? "\n" : " : "))] });
    sectionsDone.add(id);
    return { personId: id, number: o.scope === "person" ? "" : number, name: fullName(self), years: r.years, portraitId: r.portraitId, paragraphs: out };
  }

  const sectionsDone = new Set<string>();
  const chapterTitle = (i: number) => {
    if (o.scope === "person") return word(L, "chapterPerson");
    if (o.scope === "siblings") return word(L, i === 0 ? "up1" : i === 1 ? "chapterSiblings" : "chapterNephews");
    if (i === 0) return word(L, "chapterStart");
    const key = `${o.scope === "descendants" ? "down" : "up"}${i}`;
    return isPhrase(key) ? word(L, key) : phrase(L, "generation", "U", { n: String(i + 1) }).join("");
  };
  const chapters = told.map((level, i) => ({ title: chapterTitle(i), sections: level.map((p) => section(p.id, p.number)) })).filter((c) => c.sections.length > 0);

  const root = shown(o.personId) ? record(o.personId) : null;
  const rootName = root ? fullName({ given: root.names[0]?.given ?? "", surname: root.names[0]?.surname ?? "" }) : null;
  const titleKey = !rootName ? "titleHidden" : o.scope === "person" ? "titlePerson" : o.scope === "siblings" ? "titleSiblings" : o.scope === "descendants" ? "titleDescendants" : "titleAncestors";
  const title = phrase(L, titleKey, "U", { name: rootName ?? "" }).join("");

  return {
    title,
    intro: introduction(),
    method: [
      ...(sources.size ? [word(L, "methodSources")] : []),
      word(L, "methodUnsourced"),
      ...(chapters.some((c) => c.sections.some((s) => record(s.personId)!.conclusions.length)) ? [word(L, "methodCertainty")] : []),
      ...(o.scope === "person" ? [] : [word(L, o.scope === "siblings" ? "methodSiblings" : o.scope === "descendants" ? "methodAboville" : "methodSosa")]),
      ...(cited.size ? [word(L, "methodHistory")] : []),
      ...(hides ? [word(L, "methodHidden")] : []),
      ...(truncated ? [phrase(L, "methodTruncated", "U", { n: String(MAX_PEOPLE) }).join("")] : []),
    ],
    chapters,
    questions: o.questions ? questions() : [],
    sources: [...sources.values()],
    history: [...cited.values()].sort((a, b) => a.sort.localeCompare(b.sort)).map((f) => ({ title: f[L].title, years: factYears(f, L), source: f.source })),
    people: [...people.values()].sort((a, b) => fold(a.name).localeCompare(fold(b.name))),
    places: [...places.values()].sort((a, b) => fold(a.name).localeCompare(fold(b.name))),
  };

  /** De qui il s'agit, quand, où, et de quels métiers : tiré des personnes racontées. */
  function introduction(): string[] {
    const list = chapters.flatMap((c) => c.sections);
    if (o.scope === "person" || list.length === 0) return [];
    const years = list.flatMap((s) => [dateIn(record(s.personId), BIRTH), dateIn(record(s.personId), DEATH)]).flatMap((e) => (e?.date ? [Number(/\d{4}/.exec(shortYear(e.date) ?? "")?.[0])] : []));
    const known = years.filter(Boolean);
    const [from, to] = [Math.min(...known), Math.max(...known)];
    const span = known.length > 1 && from < to ? phrase(L, "introYears", "U", { from: String(from), to: String(to) }).join("") : "";
    const out = [`${list.length === 1 ? word(L, "introOne") : phrase(L, "intro", "U", { n: String(list.length), g: String(chapters.length), years: span }).join("")}.`];
    const top = (values: string[], n: number, least = 2) => {
      const count = new Map<string, number>();
      for (const v of values.filter(Boolean)) count.set(v, (count.get(v) ?? 0) + 1);
      return [...count].filter(([, c]) => c >= least).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([v]) => v);
    };
    const add = (key: PhraseKey, values: string[]) => {
      if (values.length > 1) out.push(`${phrase(L, key, "U", { list: enumerate(L, values.map((v) => [v])) }).join("")}.`);
    };
    const all = list.map((s) => record(s.personId)!);
    add("introNames", top(all.map((r) => r.names[0]?.surname.toUpperCase() ?? ""), 4));
    add("introPlaces", top(all.flatMap((r) => [...new Set([...r.events, ...r.unions.flatMap((u) => u.events)].map((e) => e.place?.short ?? ""))]), 4).map((p) => inPlace(L, p)));
    add("introJobs", top(all.flatMap((r) => r.occupations.map(lower)), 4));
    return out;
  }

  /** Ce qu'un généalogiste chercherait ensuite, pour chacun. */
  function questions(): Story["questions"] {
    return chapters.flatMap((c) =>
      c.sections.flatMap((s) => {
        const r = record(s.personId)!;
        const items: string[] = [];
        const has = (types: string[]) => r.events.filter((e) => types.includes(e.type) && (e.date || e.place));
        const births = has(BIRTH);
        if (births.length === 0) items.push(word(L, "askBirth"));
        else if (!births.some((e) => e.citations.length)) items.push(word(L, "askBirthAct"));
        const origin = kin.parents.get(s.personId);
        if (!origin?.father && !origin?.mother && !(r.labels.fatherUnfindable && r.labels.motherUnfindable)) items.push(word(L, "askParents"));
        for (const u of r.unions) {
          const wedding = u.events.find((e) => e.type === "MARR");
          if (u.partner && ((wedding && !wedding.date) || (!wedding && u.kind === "married"))) items.push(phrase(L, "askMarriage", "U", { name: fullName(u.partner) }).join(""));
        }
        const deaths = has(DEATH);
        // Sans décès noté, la question ne se pose que si la personne est née il y a plus d'un siècle.
        const old = Number(births.find((e) => e.dateSort)?.dateSort?.slice(0, 4) ?? 9999) < new Date().getFullYear() - 100;
        if (deaths.length === 0 && (old || r.events.some((e) => DEATH.includes(e.type)))) items.push(word(L, "askDeath"));
        else if (deaths.length && !deaths.some((e) => e.citations.length)) items.push(word(L, "askDeathAct"));
        for (const c of r.conclusions.filter((x) => x.certainty === "open")) {
          const sides = (["for", "against"] as const).flatMap((which) => {
            const list = c.evidence.filter((e) => e.side === which).map((e) => plain(e.text) || e.sourceTitle).join(" ; ");
            return list ? [`${word(L, which === "for" ? "evidenceFor" : "evidenceAgainst")}${list}.`] : [];
          });
          items.push([c.question, ...sides, c.conclusion ? plain(c.conclusion) : ""].filter(Boolean).join(" "));
        }
        for (const t of r.research.filter((x) => x.status === "todo" || x.status === "in_progress")) {
          const what = [t.expectedDate, t.whereToSearch].filter(Boolean).join(", ");
          if (what) items.push(phrase(L, "askResearch", "U", { what }).join(""));
        }
        return items.length ? [{ personId: s.personId, number: s.number, name: s.name, items }] : [];
      }),
    );
  }
}

