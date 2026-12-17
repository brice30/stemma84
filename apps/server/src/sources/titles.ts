/**
 * Titres standard des sources, recalculés automatiquement.
 *
 * Le titre d'une source suit la règle de standardSourceTitle (packages/core) :
 * « Acte de naissance - DUPONT Jean Pierre » ; le document est lu dans le titre
 * existant quand il le dit, sinon dans l'événement cité. Il est recalculé :
 * - à chaque modification qui peut le changer (nom d'une personne, type d'un
 *   événement, citation ajoutée ou retirée, membres d'un couple…) : edit()
 *   appelle sourcesTouchedSince() puis refreshSourceTitles() ;
 * - après un import GEDCOM et au démarrage du serveur, pour toutes les sources.
 *
 * Une source dont le titre a été forcé à la main (title_auto = 0) n'est jamais
 * recalculée. Au premier recalcul, l'ancien titre est gardé dans title_original.
 */
import type { DatabaseSync } from "node:sqlite";
import { sourceTitleParts, standardSourceTitle, type CitationSubject } from "@stemma84/core";
import { updateRow } from "../tree/write.ts";

/** Toutes les citations d'une source, dans l'ordre : événement cité et personnes. */
export function citationSubjects(db: DatabaseSync, sourceId: string): CitationSubject[] {
  const name = (id: string) =>
    db.prepare("SELECT surname, given FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position LIMIT 1").get(id) as
      | { surname: string | null; given: string | null }
      | undefined;
  const citations = db
    .prepare("SELECT event_id, person_id, family_id FROM citations WHERE source_id = ? AND deleted_at IS NULL ORDER BY created_at, id")
    .all(sourceId) as Record<string, string | null>[];
  return citations.map((c) => {
    const event = c.event_id
      ? (db.prepare("SELECT type, person_id, family_id FROM events WHERE id = ? AND deleted_at IS NULL").get(c.event_id) as Record<string, string | null> | undefined)
      : undefined;
    const familyId = event ? event.family_id : c.family_id;
    const personIds = familyId
      ? Object.values((db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ? AND deleted_at IS NULL").get(familyId) as Record<string, string | null> | undefined) ?? {})
      : [event ? event.person_id : c.person_id];
    const people = personIds
      .filter((id): id is string => Boolean(id))
      .map(name)
      .filter((n): n is { surname: string | null; given: string | null } => Boolean(n))
      .map((n) => ({ surname: n.surname ?? "", given: n.given ?? "" }));
    return { eventType: event?.type ?? null, people };
  });
}

/**
 * Ce que montre une source, pour nommer ses images : la citation retenue pour
 * son titre (voir sourceTitleParts), sinon la première.
 */
export function sourceSubject(db: DatabaseSync, sourceId: string): { eventType: string | null; people: { surname: string; given: string }[] } {
  const title = (db.prepare("SELECT title FROM sources WHERE id = ?").get(sourceId) as { title: string } | undefined)?.title;
  const all = citationSubjects(db, sourceId);
  const chosen = sourceTitleParts(title, all)?.citation ?? all[0];
  return chosen ? { eventType: chosen.eventType, people: chosen.people.map((p) => ({ surname: p.surname, given: p.given ?? "" })) } : { eventType: null, people: [] };
}

/** Titre standard d'une source, ou null s'il ne peut pas être calculé. */
export function standardTitleOf(db: DatabaseSync, sourceId: string, title?: string): string | null {
  const current = title ?? (db.prepare("SELECT title FROM sources WHERE id = ?").get(sourceId) as { title: string } | undefined)?.title;
  return standardSourceTitle(current, citationSubjects(db, sourceId));
}

/**
 * Recalcule le titre des sources données (toutes si `ids` est absent) dont le
 * titre est automatique. Renvoie le nombre de titres changés.
 */
export function refreshSourceTitles(db: DatabaseSync, ids?: Iterable<string>): number {
  const rows = (
    ids === undefined
      ? db.prepare("SELECT id, title, title_original FROM sources WHERE deleted_at IS NULL AND title_auto = 1").all()
      : [...new Set(ids)].map((id) => db.prepare("SELECT id, title, title_original FROM sources WHERE id = ? AND deleted_at IS NULL AND title_auto = 1").get(id)).filter(Boolean)
  ) as { id: string; title: string; title_original: string | null }[];
  let changed = 0;
  for (const s of rows) {
    const title = standardTitleOf(db, s.id, s.title);
    if (!title || title === s.title) continue;
    updateRow(db, "sources", s.id, { title, ...(s.title_original === null ? { title_original: s.title } : {}) });
    changed++;
  }
  return changed;
}

/** Numéro de la dernière ligne du journal des changements. */
export function lastChangeSeq(db: DatabaseSync): number {
  return Number((db.prepare("SELECT MAX(seq) AS seq FROM change_log").get() as { seq: number | null }).seq ?? 0);
}

/** Sources dont le titre peut avoir changé depuis la ligne `since` du journal des changements. */
export function sourcesTouchedSince(db: DatabaseSync, since: number): Set<string> {
  const found = new Set<string>();
  const add = (sql: string, ...args: string[]) => {
    for (const row of db.prepare(sql).all(...args) as { id: string }[]) found.add(row.id);
  };
  const ofEvents = "SELECT source_id AS id FROM citations WHERE deleted_at IS NULL AND event_id IN";
  const ofFamily = (f: string) => {
    add("SELECT source_id AS id FROM citations WHERE deleted_at IS NULL AND family_id = ?", f);
    add(`${ofEvents} (SELECT id FROM events WHERE family_id = ?)`, f);
  };
  const ofPerson = (p: string) => {
    add("SELECT source_id AS id FROM citations WHERE deleted_at IS NULL AND person_id = ?", p);
    add(`${ofEvents} (SELECT id FROM events WHERE person_id = ?)`, p);
    for (const f of db.prepare("SELECT id FROM families WHERE partner1_id = ? OR partner2_id = ?").all(p, p) as { id: string }[]) ofFamily(f.id);
  };
  const changes = db.prepare("SELECT DISTINCT table_name, row_id FROM change_log WHERE seq > ?").all(since) as { table_name: string; row_id: string }[];
  for (const { table_name: table, row_id: id } of changes) {
    switch (table) {
      case "sources":
        found.add(id);
        break;
      case "citations":
        add("SELECT source_id AS id FROM citations WHERE id = ?", id);
        break;
      case "events":
        add(`${ofEvents} (?)`, id);
        break;
      case "persons":
        ofPerson(id);
        break;
      case "person_names": {
        const name = db.prepare("SELECT person_id FROM person_names WHERE id = ?").get(id) as { person_id: string } | undefined;
        if (name) ofPerson(name.person_id);
        break;
      }
      case "families":
        ofFamily(id);
        break;
    }
  }
  return found;
}
