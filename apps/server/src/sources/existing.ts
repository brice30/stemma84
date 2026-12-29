/**
 * L'acte est-il déjà dans l'arbre ? Avant qu'un import d'images crée la source
 * d'un événement qui n'en a pas (« Rattacher un dossier », ou une proposition de
 * l'IA), on cherche les sources qui pourraient être ce même acte. Rien n'est
 * décidé ici : l'utilisateur choisit entre l'une d'elles et une nouvelle source.
 *
 * Une source est retenue quand son type d'acte convient, et que :
 * - sa cote et sa vue sont celles de l'image, et elle n'est citée nulle part ou
 *   cite la même personne (une page porte souvent plusieurs actes : celui d'une
 *   autre personne n'est pas un doublon) ;
 * - ou elle n'est citée nulle part et son titre nomme la personne.
 */
import type { DatabaseSync } from "node:sqlite";
import { fold } from "@stemma84/core";
import { actType, citationSubjects } from "./titles.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v));

/** Lettres et chiffres seulement : « 5 E 1234 » et « 5E1234 » sont la même cote. */
export const compact = (s: string) => fold(s).replace(/[^a-z0-9]/g, "");

/** Les vues d'une source : « 71 », « 71, 73 », « 13-18 » ou « 13 à 18 » couvrent les vues dites. */
export function viewMatches(sourceView: string | null, view: string | null): boolean {
  if (!sourceView || !view) return true;
  // Un fichier de deux vues (« 12-13 ») se reconnaît à la première.
  const n = Number.parseInt(view, 10);
  const ranges = [...sourceView.matchAll(/(\d+)(?:\s*(?:-|à|a)\s*(\d+))?/g)];
  return ranges.length === 0 || ranges.some((r) => n >= Number(r[1]) && n <= Number(r[2] ?? r[1]));
}

/** Actes qui se remplacent : le baptême tient lieu de naissance, l'inhumation de décès, les bans de mariage. */
const FAMILY_OF_ACT: Record<string, string> = { BIRT: "BIRT", BAPM: "BIRT", CHR: "BIRT", MARR: "MARR", MARB: "MARR", MARC: "MARR", DEAT: "DEAT", BURI: "DEAT", CREM: "DEAT" };
const family = (type: string) => FAMILY_OF_ACT[type] ?? type;

export interface ExistingSource {
  sourceId: string;
  title: string;
  callNumber: string | null;
  view: string | null;
  images: number;
  /** Citée par au moins un événement, une personne ou un couple. */
  cited: boolean;
}

export interface ActClues {
  eventId: string;
  /** Cote de l'acte, si on la connaît. */
  callNumber?: string | null;
  /** Nom du fichier, lettres et chiffres seulement : la cote d'une source peut s'y lire. */
  fileName?: string | null;
  view?: string | null;
  departmentCode?: string | null;
}

/** Au plus ce nombre de sources proposées. */
const MAX_FOUND = 8;

/** Prépare la recherche (les sources sont lues une fois), puis répond pour chaque acte. */
export function existingSourceFinder(db: DatabaseSync): (clues: ActClues) => ExistingSource[] {
  const sources = (
    db
      .prepare(
        `SELECT s.id, s.title, s.title_original, s.kind, s.call_number, s.view, r.department_code,
                EXISTS (SELECT 1 FROM citations c WHERE c.source_id = s.id AND c.deleted_at IS NULL) AS cited
         FROM sources s LEFT JOIN repositories r ON r.id = s.repository_id
         WHERE s.deleted_at IS NULL ORDER BY s.created_at, s.rowid`,
      )
      .all() as Row[]
  ).map((s) => ({
    id: String(s.id),
    title: String(s.title),
    words: new Set(fold(`${String(s.title)} ${str(s.title_original) ?? ""}`).split(/[^a-z0-9]+/)),
    kind: String(s.kind),
    callNumber: str(s.call_number),
    call: compact(str(s.call_number) ?? ""),
    view: str(s.view),
    department: str(s.department_code)?.toUpperCase() ?? null,
    cited: Boolean(s.cited),
  }));
  const types = new Map<string, string | null>();
  const typeOf = (s: (typeof sources)[number]) => {
    if (!types.has(s.id)) types.set(s.id, actType(db, s.id, s.kind));
    return types.get(s.id)!;
  };
  const eventById = db.prepare(
    `SELECT e.type, e.person_id, f.partner1_id, f.partner2_id FROM events e LEFT JOIN families f ON f.id = e.family_id AND f.deleted_at IS NULL
     WHERE e.id = ? AND e.deleted_at IS NULL`,
  );
  const namesOf = db.prepare("SELECT surname, given FROM person_names WHERE person_id = ? AND deleted_at IS NULL");
  const imagesOf = db.prepare("SELECT COUNT(*) AS n FROM media WHERE source_id = ? AND deleted_at IS NULL");

  return ({ eventId, callNumber, fileName, view, departmentCode }) => {
    const event = eventById.get(eventId) as Row | undefined;
    if (!event) return [];
    const type = family(String(event.type));
    const people = [event.person_id, event.partner1_id, event.partner2_id].filter(Boolean).map(String);
    // Chaque personne par ses noms : tout le NOM et le premier prénom, en mots repliés.
    const names = people.map((id) =>
      (namesOf.all(id) as Row[])
        .map((n) => ({ surname: fold(String(n.surname ?? "")).split(/[^a-z0-9]+/).filter(Boolean), given: fold(String(n.given ?? "")).split(/[^a-z0-9]+/).filter(Boolean)[0] }))
        .filter((n) => n.surname.length > 0),
    );
    const call = compact(callNumber ?? "");
    const file = compact(fileName ?? "");
    const named = (words: Set<string>) =>
      names.length > 0 && names.every((list) => list.some((n) => n.surname.every((w) => words.has(w)) && (people.length > 1 || !n.given || words.has(n.given))));

    const found: { source: (typeof sources)[number]; rank: number }[] = [];
    for (const s of sources) {
      if (departmentCode && s.department && s.department !== departmentCode.toUpperCase()) continue;
      // Une cote trop courte (« 3E ») se lirait dans n'importe quel nom de fichier.
      const samePage = Boolean(s.call) && (s.call === call || (s.call.length >= 4 && file.includes(s.call)));
      if (call && s.call && !samePage) continue;
      const byName = !s.cited && named(s.words);
      if (!samePage && !byName) continue;
      if (!viewMatches(s.view, view ?? null)) continue;
      const act = typeOf(s);
      if (act && family(act) !== type) continue;
      if (s.cited && !citationSubjects(db, s.id).some((c) => (c.personIds ?? []).some((p) => people.includes(p)))) continue;
      found.push({ source: s, rank: (samePage ? 0 : 2) + (byName || s.cited ? 0 : 1) });
    }
    return found
      .sort((a, b) => a.rank - b.rank)
      .slice(0, MAX_FOUND)
      .map(({ source: s }) => ({
        sourceId: s.id,
        title: s.title,
        callNumber: s.callNumber,
        view: s.view,
        images: Number((imagesOf.get(s.id) as Row).n),
        cited: s.cited,
      }));
  };
}
