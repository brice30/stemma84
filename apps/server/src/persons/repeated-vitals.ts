/**
 * Naissances et décès en double : une personne a deux naissances (ou deux décès),
 * l'une avec une source, l'autre sans. Cela arrive après un import, ou quand un
 * acte est saisi à côté d'une date déjà notée. Outils → Ménage propose de réunir
 * l'événement sans source dans celui qui en a une.
 *
 * Quand aucun des deux n'a de source, ou quand les deux en ont, rien n'est
 * proposé : on ne sait pas lequel garder, et le Contrôle des données le signale.
 */
import type { DatabaseSync } from "node:sqlite";
import { parseGedcomDate } from "@stemma84/core";
import { followCitations } from "../research/auto.ts";
import { fuseEvents } from "./merge.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export interface VitalSide {
  id: string;
  date: string | null;
  place: string | null;
  placeDetail: string | null;
}
export interface RepeatedVital {
  personId: string;
  person: { surname: string; given: string };
  type: "BIRT" | "DEAT";
  /** L'événement gardé : il a une source. */
  kept: VitalSide & { sources: { id: string; title: string }[] };
  /** L'événement sans source, réuni dans l'autre. */
  dropped: VitalSide;
  /**
   * same : il ne dit rien de plus ; completes : il apporte une date ou un lieu qui
   * manque ; differs : sa date ou son lieu n'est pas le même, et ne sera pas gardé.
   */
  comparison: "same" | "completes" | "differs";
}

const LIVE_SOURCE = `FROM citations c JOIN sources s ON s.id = c.source_id AND s.deleted_at IS NULL WHERE c.deleted_at IS NULL AND c.event_id`;

/** Deux dates peuvent-elles désigner le même jour ? Une date absente ou non comprise n'exclut rien. */
function overlap(a: string | null, b: string | null): boolean {
  const [x, y] = [parseGedcomDate(a), parseGedcomDate(b)];
  if (!x || !y) return true;
  return (x.earliest ?? -Infinity) <= (y.latest ?? Infinity) && (y.earliest ?? -Infinity) <= (x.latest ?? Infinity);
}

function compare(kept: Row, dropped: Row): RepeatedVital["comparison"] {
  const pairs = ["date_gedcom", "place_id", "place_detail"].map((c) => [str(kept[c])?.toLowerCase(), str(dropped[c])?.toLowerCase()] as const);
  if (pairs.some(([k, d]) => k && d && k !== d)) return "differs";
  return pairs.some(([k, d]) => !k && d) ? "completes" : "same";
}

/** Les événements sans source à réunir dans la naissance ou le décès sourcé de la même personne. */
export function repeatedVitals(db: DatabaseSync): RepeatedVital[] {
  const rows = db
    .prepare(
      `SELECT e.id, e.person_id, e.type, e.date_gedcom, e.place_id, e.place_detail, p.name AS place_name, p.department_code AS place_dep,
              EXISTS (SELECT 1 ${LIVE_SOURCE} = e.id) AS sourced,
              (SELECT n.surname FROM person_names n WHERE n.person_id = e.person_id AND n.deleted_at IS NULL ORDER BY n.position, n.created_at LIMIT 1) AS surname,
              (SELECT n.given FROM person_names n WHERE n.person_id = e.person_id AND n.deleted_at IS NULL ORDER BY n.position, n.created_at LIMIT 1) AS given
       FROM events e JOIN persons x ON x.id = e.person_id AND x.deleted_at IS NULL LEFT JOIN places p ON p.id = e.place_id
       WHERE e.deleted_at IS NULL AND e.type IN ('BIRT', 'DEAT')
         AND EXISTS (SELECT 1 FROM events o WHERE o.person_id = e.person_id AND o.type = e.type AND o.id <> e.id AND o.deleted_at IS NULL)
       ORDER BY surname COLLATE NOCASE, given COLLATE NOCASE, e.person_id, e.type, e.created_at, e.id`,
    )
    .all() as Row[];
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = `${r.person_id} ${r.type}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const side = (e: Row): VitalSide => ({
    id: String(e.id),
    date: str(e.date_gedcom),
    place: e.place_name ? `${e.place_name}${e.place_dep ? ` (${e.place_dep})` : ""}` : null,
    placeDetail: str(e.place_detail),
  });
  const sources = db.prepare(`SELECT DISTINCT s.id, s.title ${LIVE_SOURCE} = ? ORDER BY s.title`);
  const found: RepeatedVital[] = [];
  for (const group of groups.values()) {
    const sourced = group.filter((e) => Number(e.sourced) === 1);
    if (!sourced.length) continue;
    for (const dropped of group.filter((e) => Number(e.sourced) === 0)) {
      // Plusieurs événements sourcés : celui dont la date s'accorde, le premier à défaut.
      const kept = sourced.find((e) => overlap(str(e.date_gedcom), str(dropped.date_gedcom))) ?? sourced[0]!;
      found.push({
        personId: String(dropped.person_id),
        person: { surname: str(dropped.surname) ?? "", given: str(dropped.given) ?? "" },
        type: dropped.type as RepeatedVital["type"],
        kept: { ...side(kept), sources: (sources.all(String(kept.id)) as Row[]).map((s) => ({ id: String(s.id), title: String(s.title) })) },
        dropped: side(dropped),
        comparison: compare(kept, dropped),
      });
    }
  }
  return found;
}

/**
 * Réunit ces événements sans source (`pairs` : gardé et écarté, tels qu'ils étaient
 * montrés). La liste est relue : une paire qui n'y est plus est laissée. Rend le nombre réuni.
 */
export function fuseRepeatedVitals(db: DatabaseSync, pairs: { keptId: string; droppedId: string }[]): number {
  const wanted = new Set(pairs.map((p) => `${p.keptId} ${p.droppedId}`));
  const now = repeatedVitals(db).filter((r) => wanted.has(`${r.kept.id} ${r.dropped.id}`));
  for (const r of now) fuseEvents(db, r.kept.id, r.dropped.id);
  // Une recherche notée sur l'événement écarté est trouvée : celui qu'on garde a sa source.
  followCitations(db, now.map((r) => r.kept.id));
  return now.length;
}
