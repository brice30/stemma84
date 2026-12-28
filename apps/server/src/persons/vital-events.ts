/**
 * Naissance et décès que toute personne a forcément eus.
 *
 *   - Une personne créée reçoit aussitôt une naissance, vide, à compléter.
 *   - Saisir une naissance (ou un décès) complète l'événement vide déjà là, au
 *     lieu d'en ajouter un second.
 *   - `missingVitals` : les personnes sans décès alors qu'une date de plus de
 *     cent ans les concerne, et celles sans naissance ni baptême. L'écran
 *     Corrections propose d'ajouter l'événement ; rien n'est ajouté tout seul.
 *
 * La date prise en compte est la plus récente possible : « après 1900 » ne
 * prouve rien, « vers 1850 » si.
 */
import type { DatabaseSync } from "node:sqlite";
import { parseGedcomDate, type Preferences } from "@stemma84/core";
import { insertRow } from "../tree/write.ts";
import { BIRTH, DEATH } from "./record.ts";

type Row = Record<string, unknown>;
export const DEATH_AFTER_YEARS = 100;

/** Ajoute un événement sans date ni lieu, à compléter. */
export function addVitalEvent(db: DatabaseSync, personId: string, type: "BIRT" | "DEAT", prefs: Preferences): string {
  return insertRow(db, "events", { person_id: personId, type, research_state: prefs.entry.defaultResearchState });
}

/** La naissance ou le décès encore vide de cette personne : ni date, ni lieu, ni texte, ni source, ni image. */
export function emptyVitalEvent(db: DatabaseSync, personId: string, type: string): string | null {
  if (type !== "BIRT" && type !== "DEAT") return null;
  const blank = ["label", "date_gedcom", "time", "place_id", "place_detail", "details", "notes", "tags", "age"].map((c) => `COALESCE(e.${c}, '') = ''`);
  const row = db
    .prepare(
      `SELECT e.id FROM events e WHERE e.person_id = ? AND e.type = ? AND e.deleted_at IS NULL AND ${blank.join(" AND ")}
         AND NOT EXISTS (SELECT 1 FROM citations x WHERE x.event_id = e.id AND x.deleted_at IS NULL)
         AND NOT EXISTS (SELECT 1 FROM media_links x WHERE x.event_id = e.id AND x.deleted_at IS NULL)
         AND NOT EXISTS (SELECT 1 FROM event_participants x WHERE x.event_id = e.id AND x.deleted_at IS NULL)
       ORDER BY e.created_at LIMIT 1`,
    )
    .get(personId, type) as Row | undefined;
  return row ? String(row.id) : null;
}

/** Ce qui montre que la personne vivait il y a plus de cent ans. */
export interface Evidence {
  /** Son propre événement, celui d'une union, celui d'un enfant, ou d'un descendant plus lointain. */
  from: "own" | "union" | "child" | "descendant";
  type: string;
  date: string;
  /** L'enfant ou le descendant. */
  personId: string | null;
}
export interface MissingVitals {
  deaths: { personId: string; evidence: Evidence }[];
  births: { personId: string }[];
}

export function missingVitals(db: DatabaseSync, now = new Date()): MissingVitals {
  const limit = Date.UTC(now.getUTCFullYear() - DEATH_AFTER_YEARS, now.getUTCMonth(), now.getUTCDate()) / 86400000;
  const persons = (db.prepare("SELECT id FROM persons WHERE deleted_at IS NULL").all() as Row[]).map((r) => String(r.id));
  const types = new Map<string, Set<string>>();
  // Le plus ancien événement daté d'une personne ou d'un couple, s'il a plus de cent ans.
  const oldest = new Map<string, { type: string; date: string; latest: number }>();
  for (const e of db.prepare("SELECT type, person_id, family_id, date_gedcom FROM events WHERE deleted_at IS NULL").all() as Row[]) {
    const who = String(e.person_id ?? e.family_id);
    types.set(who, (types.get(who) ?? new Set()).add(String(e.type)));
    const latest = e.date_gedcom ? (parseGedcomDate(String(e.date_gedcom))?.latest ?? null) : null;
    if (latest === null || latest >= limit) continue;
    const known = oldest.get(who);
    if (!known || latest < known.latest) oldest.set(who, { type: String(e.type), date: String(e.date_gedcom), latest });
  }
  const unions = new Map<string, string[]>();
  for (const f of db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE deleted_at IS NULL").all() as Row[])
    for (const p of [f.partner1_id, f.partner2_id]) if (p) unions.set(String(p), [...(unions.get(String(p)) ?? []), String(f.id)]);
  const children = new Map<string, string[]>();
  for (const c of db.prepare("SELECT family_id, child_id FROM family_children WHERE deleted_at IS NULL").all() as Row[])
    children.set(String(c.family_id), [...(children.get(String(c.family_id)) ?? []), String(c.child_id)]);

  /** Sa propre trace, sinon celle de ses unions. */
  const ownTrace = (id: string): Omit<Evidence, "personId"> | null => {
    const own = oldest.get(id);
    if (own) return { from: "own", type: own.type, date: own.date };
    for (const f of unions.get(id) ?? []) {
      const union = oldest.get(f);
      if (union) return { from: "union", type: union.type, date: union.date };
    }
    return null;
  };
  /** Sinon celle du descendant le plus proche : ses parents sont nés avant lui. */
  const evidence = (id: string): Evidence | null => {
    const own = ownTrace(id);
    if (own) return { ...own, personId: null };
    const seen = new Set([id]);
    let level = [id];
    for (let depth = 1; level.length; depth++) {
      const next = level.flatMap((p) => (unions.get(p) ?? []).flatMap((f) => children.get(f) ?? [])).filter((c) => !seen.has(c) && seen.add(c));
      for (const c of next) {
        const trace = ownTrace(c);
        if (trace) return { from: depth === 1 ? "child" : "descendant", type: trace.type, date: trace.date, personId: c };
      }
      level = next;
    }
    return null;
  };

  const has = (id: string, list: string[]) => list.some((type) => types.get(id)?.has(type));
  return {
    deaths: persons
      .filter((id) => !has(id, DEATH))
      .flatMap((personId) => {
        const found = evidence(personId);
        return found ? [{ personId, evidence: found }] : [];
      }),
    births: persons.filter((id) => !has(id, BIRTH)).map((personId) => ({ personId })),
  };
}
