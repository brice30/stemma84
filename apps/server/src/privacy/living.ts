/**
 * Qui est considéré comme vivant, pour le cacher aux lecteurs (voir reader-view.ts)
 * et pour les anniversaires du tableau de bord.
 *
 * Une personne est tenue pour décédée dès qu'on en a un indice :
 *   - un décès, une inhumation ou une crémation, même sans date ;
 *   - une naissance ou un baptême d'il y a 100 ans ou plus ;
 *   - un événement de l'une de ses unions (mariage, contrat…) d'il y a 80 ans ou plus ;
 *   - la naissance ou le baptême d'un de ses enfants d'il y a 80 ans ou plus.
 * Une date imprécise ne compte que par le plus tard qu'elle permet : « entre 1920
 * et 1960 » vaut 1960, et « après 1920 » ne prouve rien.
 * Sans aucun de ces indices, elle est tenue pour vivante, même sans date :
 * dans le doute, on cache. Les deux durées et le cas des personnes sans aucune
 * date se règlent dans Réglages → Comptes et partage (préférences, `privacy`).
 */
import type { DatabaseSync } from "node:sqlite";
import { calendarDay, parseGedcomDate, withDefaults, type PrivacyRules } from "@stemma84/core";
import { BIRTH, DEATH } from "../persons/record.ts";

export function privacyRules(db: DatabaseSync): PrivacyRules {
  const row = db.prepare("SELECT value FROM preferences WHERE id = 1").get();
  return withDefaults(row ? JSON.parse(String(row.value)) : {}).privacy;
}

const list = (values: string[]) => values.map((v) => `'${v}'`).join(",");
/**
 * Ajoute à la base la fonction SQL `latest_year(date_gedcom, date_sort)` : l'année la plus tardive
 * que la date permet, 9999 si elle n'a pas de limite (« après 1920 ») ou ne se lit pas.
 */
export function addLatestYear(db: DatabaseSync): void {
  db.function("latest_year", { deterministic: true }, (gedcom, sort) => {
    if (!gedcom) return sort ? Number(String(sort).slice(0, 4)) || 9999 : 9999;
    const latest = parseGedcomDate(String(gedcom))?.latest ?? null;
    return latest === null ? 9999 : calendarDay(latest).year;
  });
}
const year = (alias: string) => `latest_year(${alias}.date_gedcom, ${alias}.date_sort)`;

/**
 * Ancêtres des personnes nées il y a assez longtemps (`parentYears`) pour que leurs parents
 * soient tenus pour décédés : tous le sont, même sans date. Pour l'impression seulement ;
 * les comptes et les liens de partage gardent la règle plus prudente de livingPersonIds.
 */
export function ancestorsOfThePast(db: DatabaseSync, parents: Record<string, { fatherId: string | null; motherId: string | null }>, now = new Date()): Set<string> {
  addLatestYear(db);
  const limit = now.getFullYear() - privacyRules(db).parentYears;
  const old = db.prepare(`SELECT 1 FROM events e WHERE e.person_id = ? AND e.deleted_at IS NULL AND e.type IN (${list(BIRTH)}) AND e.date_sort IS NOT NULL AND ${year("e")} <= ? LIMIT 1`);
  const past = new Set<string>();
  const queue = Object.keys(parents).filter((id) => old.get(id, limit));
  for (let id = queue.pop(); id !== undefined; id = queue.pop())
    for (const parent of [parents[id]?.fatherId, parents[id]?.motherId])
      if (parent && !past.has(parent)) {
        past.add(parent);
        queue.push(parent);
      }
  return past;
}

export function livingPersonIds(db: DatabaseSync, now = new Date()): Set<string> {
  addLatestYear(db);
  const rules = privacyRules(db);
  const born = now.getFullYear() - rules.livingYears;
  const parent = now.getFullYear() - rules.parentYears;
  // Sans aucune date, ni la sienne, ni celle d'une union ou de la naissance d'un enfant : au choix du propriétaire.
  const dated = rules.undatedIsLiving
    ? ""
    : `AND (EXISTS (SELECT 1 FROM events e WHERE e.person_id = p.id AND e.deleted_at IS NULL AND e.date_sort IS NOT NULL)
              OR EXISTS (SELECT 1 FROM families f JOIN events e ON e.family_id = f.id AND e.deleted_at IS NULL
                         WHERE f.deleted_at IS NULL AND (f.partner1_id = p.id OR f.partner2_id = p.id) AND e.date_sort IS NOT NULL)
              OR EXISTS (SELECT 1 FROM families f
                           JOIN family_children c ON c.family_id = f.id AND c.deleted_at IS NULL
                           JOIN events e ON e.person_id = c.child_id AND e.deleted_at IS NULL AND e.type IN (${list(BIRTH)})
                         WHERE f.deleted_at IS NULL AND (f.partner1_id = p.id OR f.partner2_id = p.id) AND e.date_sort IS NOT NULL))`;
  const rows = db
    .prepare(
      `SELECT p.id FROM persons p WHERE p.deleted_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM events e WHERE e.person_id = p.id AND e.deleted_at IS NULL AND e.type IN (${list(DEATH)}))
         AND NOT EXISTS (SELECT 1 FROM events e WHERE e.person_id = p.id AND e.deleted_at IS NULL AND e.type IN (${list(BIRTH)})
                           AND e.date_sort IS NOT NULL AND ${year("e")} <= ?)
         AND NOT EXISTS (SELECT 1 FROM families f JOIN events e ON e.family_id = f.id AND e.deleted_at IS NULL
                         WHERE f.deleted_at IS NULL AND (f.partner1_id = p.id OR f.partner2_id = p.id)
                           AND e.date_sort IS NOT NULL AND ${year("e")} <= ?)
         AND NOT EXISTS (SELECT 1 FROM families f
                           JOIN family_children c ON c.family_id = f.id AND c.deleted_at IS NULL
                           JOIN events e ON e.person_id = c.child_id AND e.deleted_at IS NULL AND e.type IN (${list(BIRTH)})
                         WHERE f.deleted_at IS NULL AND (f.partner1_id = p.id OR f.partner2_id = p.id)
                           AND e.date_sort IS NOT NULL AND ${year("e")} <= ?)
         ${dated}`,
    )
    .all(born, parent, parent) as { id: string }[];
  return new Set(rows.map((r) => String(r.id)));
}
