/**
 * Rattachement d'un dossier d'images existant : pour chaque fichier, on lit son
 * nom (readMediaFileName, packages/core) et on propose où le ranger.
 *
 * Deux pistes, croisées quand les deux donnent quelque chose :
 * - la COTE : une source dont la cote (lettres et chiffres seulement) se lit
 *   dans le nom du fichier, avec la même vue si la source en a une, et le même
 *   département que son dépôt si le nom en donne un ;
 * - la PERSONNE et le TYPE D'ACTE : l'événement de ce type (ou d'un type voisin :
 *   baptême pour une naissance…) de la personne qui porte ce nom et ces prénoms,
 *   et les sources qui le citent. Deux NOMS sans prénom (« mariage DUPONT MARTIN »)
 *   désignent un couple : l'événement est celui du couple formé d'un DUPONT et d'une MARTIN.
 *
 * Résultat par fichier :
 * - « known »     : un fichier du même nom et de la même taille est déjà dans l'arbre ;
 * - « source »    : une seule source trouvée, l'image y sera ajoutée ;
 * - « event »     : un seul événement trouvé, sans source : une source sera créée et citée ;
 * - « ambiguous » : plusieurs sources possibles, l'utilisateur choisit ;
 * - « none »      : rien trouvé.
 * Rien n'est modifié ici : l'utilisateur valide, puis l'écran envoie les fichiers.
 */
import type { DatabaseSync } from "node:sqlite";
import { DOCUMENT_WORDS, fold, readMediaFileName } from "@stemma84/core";

export interface FileToMatch {
  /** Chemin relatif dans le dossier choisi (« naissances/AD30/x.jpg »). */
  path: string;
  size: number;
}

export interface MatchResult {
  status: "known" | "source" | "event" | "ambiguous" | "none";
  sourceId: string | null;
  sourceTitle: string | null;
  eventId: string | null;
  eventType: string | null;
  person: string | null;
  view: string | null;
  /** Titre et genre de la source à créer (status « event »). */
  newSourceTitle: string | null;
  newSourceKind: string | null;
  candidates: { sourceId: string; title: string }[];
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
const compact = (s: string) => fold(s).replace(/[^a-z0-9]/g, "");

/** Genre de source selon l'acte (pour une source créée). */
export const KIND_OF: Record<string, string> = { CENS: "census", MILI: "military", WILL: "notarial", PROB: "notarial", MARC: "notarial" };

/** Les vues d'une source : « 71 », « 71, 73 », « 13-18 » ou « 13 à 18 » couvrent les vues dites. */
function viewMatches(sourceView: string | null, view: string | null): boolean {
  if (!sourceView || !view) return true;
  // Un fichier de deux vues (« 12-13 ») se reconnaît à la première.
  const n = Number.parseInt(view, 10);
  const ranges = [...sourceView.matchAll(/(\d+)(?:\s*(?:-|à|a)\s*(\d+))?/g)];
  return ranges.length === 0 || ranges.some((r) => n >= Number(r[1]) && n <= Number(r[2] ?? r[1]));
}

export function matchMediaFiles(db: DatabaseSync, files: FileToMatch[]): MatchResult[] {
  // Tout est lu une fois : quelques milliers de lignes au plus.
  const known = new Set(
    (db.prepare("SELECT original_name, size_bytes FROM media WHERE deleted_at IS NULL").all() as Row[]).map((m) => `${String(m.original_name)}|${Number(m.size_bytes)}`),
  );
  const sources = (
    db
      .prepare(
        `SELECT s.id, s.title, s.call_number, s.view, r.department_code
         FROM sources s LEFT JOIN repositories r ON r.id = s.repository_id
         WHERE s.deleted_at IS NULL`,
      )
      .all() as Row[]
  ).map((s) => ({ id: String(s.id), title: String(s.title), call: compact(str(s.call_number) ?? ""), view: str(s.view), department: str(s.department_code) }));
  const titleOf = new Map(sources.map((s) => [s.id, s.title]));

  // Les personnes, rangées par NOM replié.
  const bySurname = new Map<string, { personId: string; given: string; label: string }[]>();
  for (const n of db
    .prepare("SELECT n.person_id, n.surname, n.given FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL WHERE n.deleted_at IS NULL")
    .all() as Row[]) {
    const key = fold(String(n.surname));
    const list = bySurname.get(key) ?? [];
    list.push({ personId: String(n.person_id), given: fold(String(n.given)).replace(/-/g, " "), label: `${String(n.surname).toUpperCase()} ${String(n.given)}`.trim() });
    bySurname.set(key, list);
  }

  const eventsOf = db.prepare(
    `SELECT e.id, e.type FROM events e
     WHERE e.deleted_at IS NULL AND (e.person_id = ?1 OR e.family_id IN (SELECT id FROM families WHERE deleted_at IS NULL AND (partner1_id = ?1 OR partner2_id = ?1)))`,
  );
  // Les couples, pour « mariage DUPONT MARTIN » : NOMS repliés de chaque partenaire.
  const surnamesOf = new Map<string, Set<string>>();
  for (const [key, list] of bySurname) for (const p of list) (surnamesOf.get(p.personId) ?? surnamesOf.set(p.personId, new Set()).get(p.personId)!).add(key);
  const labelOf = new Map([...bySurname.values()].flat().map((p) => [p.personId, p.label]));
  const familyEvents = db
    .prepare(
      `SELECT e.id, e.type, f.partner1_id, f.partner2_id FROM events e JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL
       WHERE e.deleted_at IS NULL`,
    )
    .all() as Row[];
  const sourcesOfEvent = db.prepare("SELECT DISTINCT source_id FROM citations WHERE event_id = ? AND deleted_at IS NULL");

  return files.map((file): MatchResult => {
    const clues = readMediaFileName(file.path);
    const name = file.path.split(/[\\/]/).pop() ?? file.path;
    const result: MatchResult = {
      status: "none",
      sourceId: null,
      sourceTitle: null,
      eventId: null,
      eventType: null,
      person: null,
      view: clues.view,
      newSourceTitle: null,
      newSourceKind: null,
      candidates: [],
    };
    if (known.has(`${name}|${file.size}`)) return { ...result, status: "known" };

    // Piste 1 : la cote (au moins 4 signes, pour ne pas trouver « 3E » partout).
    const byCall = sources.filter(
      (s) =>
        s.call.length >= 4 &&
        clues.compact.includes(s.call) &&
        viewMatches(s.view, clues.view) &&
        (!clues.departmentCode || !s.department || s.department.toUpperCase() === clues.departmentCode),
    );

    // Piste 2 : la personne et le type d'acte.
    let people: { personId: string; label: string }[] = [];
    if (clues.surname) {
      const given = clues.given ? fold(clues.given) : null;
      people = (bySurname.get(fold(clues.surname)) ?? []).filter((p) => !given || p.given === given || p.given.startsWith(`${given} `) || given.startsWith(`${p.given} `));
      people = [...new Map(people.map((p) => [p.personId, p])).values()];
    }
    let events: { id: string; type: string; person: string }[] = [];
    for (const type of clues.eventTypes) {
      events = people.flatMap((p) =>
        (eventsOf.all(p.personId) as Row[]).filter((e) => String(e.type) === type).map((e) => ({ id: String(e.id), type, person: p.label })),
      );
      if (events.length) break; // le type le plus probable d'abord, les voisins ensuite
    }
    const words = clues.surname ? clues.surname.split(" ").map(fold) : [];
    if (events.length === 0 && words.length === 2 && !clues.given && !bySurname.has(fold(clues.surname!))) {
      const [a, b] = words as [string, string];
      const has = (id: unknown, key: string) => surnamesOf.get(String(id))?.has(key) ?? false;
      for (const type of clues.eventTypes) {
        events = familyEvents
          .filter((e) => String(e.type) === type && ((has(e.partner1_id, a) && has(e.partner2_id, b)) || (has(e.partner1_id, b) && has(e.partner2_id, a))))
          .map((e) => ({ id: String(e.id), type, person: [labelOf.get(String(e.partner1_id)), labelOf.get(String(e.partner2_id))].filter(Boolean).join(" et ") }));
        if (events.length) break;
      }
    }
    events = [...new Map(events.map((e) => [e.id, e])).values()];
    const byEvent = [...new Set(events.flatMap((e) => (sourcesOfEvent.all(e.id) as Row[]).map((r) => String(r.source_id))))].filter((id) => titleOf.has(id));
    if (people.length === 1) result.person = people[0]!.label;
    else if (events.length === 1) result.person = events[0]!.person;

    // Décision : d'abord ce que les deux pistes ont en commun.
    const both = byCall.filter((s) => byEvent.includes(s.id)).map((s) => s.id);
    const one = (id: string): MatchResult => ({ ...result, status: "source", sourceId: id, sourceTitle: titleOf.get(id) ?? null });
    if (both.length === 1) return one(both[0]!);
    if (byCall.length === 1) return one(byCall[0]!.id);
    if (byEvent.length === 1) return one(byEvent[0]!);
    // Plusieurs sources pour la personne : celle dont la vue est celle du fichier.
    if (clues.view && byEvent.length > 1) {
      const sameView = byEvent.filter((id) => {
        const v = sources.find((s) => s.id === id)?.view ?? null;
        return v !== null && viewMatches(v, clues.view);
      });
      if (sameView.length === 1) return one(sameView[0]!);
    }
    if (events.length === 1 && byEvent.length === 0) {
      const e = events[0]!;
      return {
        ...result,
        status: "event",
        eventId: e.id,
        eventType: e.type,
        person: e.person,
        newSourceTitle: `${DOCUMENT_WORDS[e.type] ?? "Document"} - ${e.person}`,
        newSourceKind: KIND_OF[e.type] ?? "civil",
      };
    }
    const possible = [...new Set([...both, ...byEvent, ...byCall.map((s) => s.id)])].slice(0, 8);
    if (possible.length > 1) return { ...result, status: "ambiguous", candidates: possible.map((id) => ({ sourceId: id, title: titleOf.get(id) ?? "" })) };
    return result;
  });
}
