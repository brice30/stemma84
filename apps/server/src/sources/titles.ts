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
 *
 * Citée par plusieurs événements du même type mais de personnes différentes,
 * la source prend les personnes dont les noms figurent dans title_original
 * (sinon dans le titre actuel) ; si rien ne permet de choisir, son titre ne
 * change plus (voir sourceTitleParts). Les citations sont lues dans l'ordre de
 * saisie : date de création, puis ordre d'enregistrement.
 *
 * Un recensement saisi par foyer porte toujours le nom de son chef de ménage.
 */
import type { DatabaseSync } from "node:sqlite";
import { DOCUMENT_WORDS, documentFromTitle, documentProves, eventTypeOfDocument, sourceTitleParts, standardSourceTitle, suggestSourceTitle, type CitationSubject } from "@stemma84/core";
import { updateRow } from "../tree/write.ts";

/** Toutes les citations d'une source, dans l'ordre de saisie : événement cité et personnes. */
export function citationSubjects(db: DatabaseSync, sourceId: string): CitationSubject[] {
  const name = (id: string) =>
    db.prepare("SELECT surname, given FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position LIMIT 1").get(id) as
      | { surname: string | null; given: string | null }
      | undefined;
  const citations = db
    .prepare("SELECT event_id, person_id, family_id, evidence FROM citations WHERE source_id = ? AND deleted_at IS NULL ORDER BY created_at, rowid")
    .all(sourceId) as Record<string, string | null>[];
  return citations.map((c) => {
    const event = c.event_id
      ? (db.prepare("SELECT type, person_id, family_id FROM events WHERE id = ? AND deleted_at IS NULL").get(c.event_id) as Record<string, string | null> | undefined)
      : undefined;
    const familyId = event ? event.family_id : c.family_id;
    const personIds = familyId
      ? Object.values((db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ? AND deleted_at IS NULL").get(familyId) as Record<string, string | null> | undefined) ?? {})
      : [event ? event.person_id : c.person_id];
    const named = personIds
      .filter((id): id is string => Boolean(id))
      .map((id) => ({ id, n: name(id) }))
      .filter((x): x is { id: string; n: { surname: string | null; given: string | null } } => Boolean(x.n));
    return {
      eventType: event?.type ?? null,
      people: named.map(({ n }) => ({ surname: n.surname ?? "", given: n.given ?? "" })),
      personIds: named.map(({ id }) => id),
      evidence: c.evidence ?? undefined,
    };
  });
}

/** Le chef du ménage saisi d'après cette source, sous le nom de sa fiche s'il en a une ; null si elle n'a pas de ménage. */
function headOfHousehold(db: DatabaseSync, sourceId: string): { surname: string; given: string } | null {
  const head = db
    .prepare(
      `SELECT COALESCE(n.surname, l.surname) AS surname, COALESCE(n.given, l.given) AS given FROM census_households h
       JOIN census_lines l ON l.household_id = h.id AND l.deleted_at IS NULL
       LEFT JOIN person_names n ON n.person_id = l.person_id AND n.position = 0 AND n.deleted_at IS NULL
       WHERE h.source_id = ? AND h.deleted_at IS NULL ORDER BY l.position LIMIT 1`,
    )
    .get(sourceId) as { surname: string | null; given: string | null } | undefined;
  return head && (head.surname || head.given) ? { surname: head.surname ?? "", given: head.given ?? "" } : null;
}

const titlesOf = (db: DatabaseSync, sourceId: string) =>
  db.prepare("SELECT title, title_original FROM sources WHERE id = ?").get(sourceId) as { title: string; title_original: string | null } | undefined;

/**
 * Ce que montre une source, pour nommer ses images : la citation retenue pour
 * son titre (voir sourceTitleParts), sinon la première. `ambiguous` : plusieurs
 * citations sans rapport et rien pour choisir ; le nom n'a alors que le type d'acte.
 */
export function sourceSubject(
  db: DatabaseSync,
  sourceId: string,
): { eventType: string | null; people: { surname: string; given: string }[]; ambiguous: boolean } {
  const head = headOfHousehold(db, sourceId);
  if (head) return { eventType: "CENS", people: [head], ambiguous: false };
  const titles = titlesOf(db, sourceId);
  const all = citationSubjects(db, sourceId);
  const parts = sourceTitleParts(titles?.title, all, titles?.title_original);
  if (parts && !parts.citation) return { eventType: parts.conflict[0]?.eventType ?? null, people: [], ambiguous: true };
  const chosen = parts?.citation ?? all[0];
  // Un acte de décès cité seulement pour dater une naissance, ou rattaché à la
  // personne sans événement, reste un acte de décès : son titre le dit.
  const document = documentFromTitle(titles?.title) ?? documentFromTitle(titles?.title_original);
  const cited = chosen?.eventType ?? null;
  const eventType = document && !documentProves(document, cited) ? eventTypeOfDocument(document) : cited;
  return { eventType, people: (chosen?.people ?? []).map((p) => ({ surname: p.surname, given: p.given ?? "" })), ambiguous: false };
}

/**
 * Type d'acte d'une source pour les filtres (Médias, Sources) : BIRT, BAPM, MARR…
 * Le baptême sous toutes ses balises, la crémation avec l'inhumation ; PRESS pour
 * un article ; null si rien ne le dit.
 */
export function actType(db: DatabaseSync, sourceId: string, kind: string | null): string | null {
  if (kind === "press") return "PRESS";
  const { eventType } = sourceSubject(db, sourceId);
  return eventType === "CHR" ? "BAPM" : eventType === "CREM" ? "BURI" : eventType;
}

/** Titre standard d'une source, ou null s'il ne peut pas être calculé. */
export function standardTitleOf(db: DatabaseSync, sourceId: string, title?: string): string | null {
  // Un article de presse a son propre titre (genre, journal, date) : la règle des actes ne s'y applique pas.
  if (db.prepare("SELECT kind FROM sources WHERE id = ?").get(sourceId)?.kind === "press") return null;
  const head = headOfHousehold(db, sourceId);
  if (head) return suggestSourceTitle(DOCUMENT_WORDS.CENS!, [head]);
  const titles = titlesOf(db, sourceId);
  return standardSourceTitle(title ?? titles?.title, citationSubjects(db, sourceId), titles?.title_original);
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
      case "media":
        // Image ajoutée, déplacée ou remise dans l'ordre : ses noms de fichier suivent.
        add("SELECT source_id AS id FROM media WHERE id = ? AND source_id IS NOT NULL", id);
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
