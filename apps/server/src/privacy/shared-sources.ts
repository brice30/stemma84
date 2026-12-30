/**
 * Un acte commun à une personne montrée et à une personne cachée (un recensement,
 * une page de registre) reste visible, mais son titre et le nom de ses fichiers
 * portent souvent le nom de la seconde : « Recensement - DUPONT Pierre ». Dans la
 * copie d'un lecteur, ce titre est refait d'après les seules personnes montrées,
 * et ces noms de fichiers sont remplacés.
 *
 * La transcription et l'image, elles, se lisent en entier : c'est l'acte même.
 */
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { documentFromTitle, fold } from "@stemma84/core";
import { standardTitleOf } from "../sources/titles.ts";

type Names = Map<string, Set<string>>;
/** Titre d'un acte dont on ne peut rien dire sans nommer quelqu'un de caché. */
const SOURCE_FALLBACK_TITLE = "Acte";

/** Mots des noms (sans accents), à partir de trois lettres. */
const words = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);

/** Pour chaque source, les mots des noms de ceux qu'elle cite ou qui prennent part aux événements cités. */
export function namesBySource(db: DatabaseSync): Names {
  const out: Names = new Map();
  const rows = db
    .prepare(
      `WITH cited AS (
         SELECT c.source_id, c.person_id, c.event_id, COALESCE(c.family_id, e.family_id) AS family_id, e.person_id AS event_person
         FROM citations c LEFT JOIN events e ON e.id = c.event_id),
       people AS (
         SELECT source_id, person_id AS id FROM cited UNION SELECT source_id, event_person FROM cited
         UNION SELECT cited.source_id, f.partner1_id FROM cited JOIN families f ON f.id = cited.family_id
         UNION SELECT cited.source_id, f.partner2_id FROM cited JOIN families f ON f.id = cited.family_id
         UNION SELECT cited.source_id, x.person_id FROM cited JOIN event_participants x ON x.event_id = cited.event_id)
       SELECT people.source_id AS source, n.given, n.surname FROM people JOIN person_names n ON n.person_id = people.id
       UNION ALL
       SELECT h.source_id, l.given, l.surname FROM census_households h JOIN census_lines l ON l.household_id = h.id WHERE h.source_id IS NOT NULL
       UNION ALL
       SELECT d.source_id, n.given, n.surname FROM deeds d JOIN deed_people p ON p.deed_id = d.id JOIN person_names n ON n.person_id = p.person_id`,
    )
    .all() as { source: string; given: string | null; surname: string | null }[];
  for (const r of rows) {
    const set = out.get(r.source) ?? out.set(r.source, new Set()).get(r.source)!;
    for (const w of words(`${r.given ?? ""} ${r.surname ?? ""}`)) set.add(w);
  }
  return out;
}

/** À appeler une fois les personnes cachées retirées ; `before` : namesBySource() d'avant. */
export function maskSharedSources(db: DatabaseSync, before: Names): void {
  const after = namesBySource(db);
  const read = db.prepare("SELECT title, title_original, title_auto FROM sources WHERE id = ?");
  const write = db.prepare("UPDATE sources SET title = ?, title_original = ? WHERE id = ?");
  const media = db.prepare("SELECT id, path, original_name FROM media WHERE source_id = ?");
  const rename = db.prepare("UPDATE media SET path = ?, original_name = ? WHERE id = ?");
  for (const [id, names] of before) {
    const shown = after.get(id);
    const hidden = [...names].filter((w) => !shown?.has(w));
    if (!hidden.length) continue;
    const s = read.get(id) as { title: string; title_original: string | null; title_auto: number } | undefined;
    if (!s) continue;
    const named = (text: string | null) => text !== null && words(text).some((w) => hidden.includes(w));
    if (named(s.title) || named(s.title_original)) {
      const document = s.title.split(/\s+-\s+/)[0]!;
      const standard = named(s.title) ? standardTitleOf(db, id) : s.title;
      const title = standard && !named(standard) ? standard : documentFromTitle(s.title) && !named(document) ? document : SOURCE_FALLBACK_TITLE;
      write.run(title, named(s.title_original) ? null : s.title_original, id);
    }
    for (const m of media.all(id) as { id: string; path: string; original_name: string | null }[]) {
      // Les noms de fichiers collent parfois les mots : on cherche partout dans le nom.
      const inFile = (text: string | null) => text !== null && hidden.some((w) => fold(text).includes(w));
      const base = path.posix.basename(m.path);
      if (!inFile(base) && !inFile(m.original_name)) continue;
      const plain = `${m.id}${path.posix.extname(base)}`;
      // Le vrai chemin se lit dans la vraie base (routes/media.ts, realPath).
      rename.run(inFile(base) ? path.posix.join(path.posix.dirname(m.path), plain) : m.path, inFile(m.original_name) ? plain : m.original_name, m.id);
    }
  }
}
