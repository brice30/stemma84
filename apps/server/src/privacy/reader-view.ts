/**
 * Ce que voit un lecteur (compte « lecteur » ou lien de partage) : une copie de
 * la base, en mémoire, d'où sont retirés avant toute réponse
 *
 *   - les personnes vivantes (voir living.ts) et les fiches privées : leurs noms,
 *     événements, notes, photos, citations, recherches et corrections ;
 *   - les unions où l'un des conjoints est caché : la date et le lieu du mariage,
 *     les notes du couple (l'autre conjoint et les enfants visibles restent) ;
 *   - les sources, médias, événements et notes privés ;
 *   - les sources qui ne servaient qu'aux personnes cachées (leur titre porte le
 *     nom de la personne) et leurs images ;
 *   - les lieux où ne se passe plus rien de visible (le lieu d'un mariage caché) ;
 *   - les dictionnaires de saisie (noms, prénoms, métiers tapés), inutiles en lecture ;
 *   - tout ce qui a été supprimé (gardé d'ordinaire pour l'historique), le journal
 *     des modifications, les comptes, sessions, jetons et le journal d'activité.
 *
 * Toutes les routes de lecture répondent à un lecteur depuis cette copie (voir
 * db/store.ts) : rien ne peut lui être envoyé par oubli, même par un écran ajouté
 * plus tard. La copie est refaite quand l'arbre a changé.
 */
import { DatabaseSync } from "node:sqlite";
import { livingPersonIds } from "./living.ts";

/** Tables de l'arbre : celles dont un changement oblige à refaire la copie. */
const TREE_TABLES = [
  "persons", "person_names", "families", "family_children", "notes", "places", "dictionary_entries", "events",
  "event_participants", "repositories", "sources", "citations", "media", "media_links", "research_tasks",
  "corrections", "gedcom_extras", "preferences",
];
/** Tables vidées dans la copie : comptes, sécurité et historique. */
const WIPED_TABLES = ["dictionary_entries", "change_log", "revisions", "audit_log", "sessions", "api_tokens", "login_failures", "users", "check_ignored",
  "oauth_clients", "oauth_requests", "oauth_grants"];
/** Tables où les lignes supprimées (deleted_at) sont effacées pour de bon. */
const SOFT_DELETED = TREE_TABLES.filter((t) => t !== "preferences");

let cache: { source: DatabaseSync; fingerprint: string; copy: DatabaseSync } | null = null;

/** Empreinte de l'état de l'arbre : nombre de lignes et dernière modification de chaque table. */
function fingerprint(db: DatabaseSync): string {
  const parts = TREE_TABLES.map((t) => `(SELECT COUNT(*) || '/' || IFNULL(MAX(updated_at), '') FROM ${t})`);
  const row = db.prepare(`SELECT ${parts.join(" || '|' || ")} AS f`).get() as { f: string };
  // L'année compte aussi : une personne peut cesser d'être « vivante » au 1er janvier.
  return `${new Date().getFullYear()}|${row.f}`;
}

/** La copie pour les lecteurs, refaite seulement si l'arbre a changé depuis la dernière. */
export function readerDatabase(db: DatabaseSync): DatabaseSync {
  const f = fingerprint(db);
  if (cache && cache.source === db && cache.fingerprint === f) return cache.copy;
  const copy = memoryCopy(db);
  sanitize(copy);
  cache?.copy.close();
  cache = { source: db, fingerprint: f, copy };
  return copy;
}

/** Copie en mémoire de toute la base. */
export function memoryCopy(db: DatabaseSync): DatabaseSync {
  const bytes = db.serialize();
  // Une base en mode WAL (octets 18 et 19 de l'en-tête à 2) ne s'ouvre pas en
  // mémoire : la copie repasse en mode classique (1), le contenu est le même.
  bytes[18] = 1;
  bytes[19] = 1;
  const copy = new DatabaseSync(":memory:");
  copy.deserialize(bytes);
  return copy;
}

/** Retire de la base (une copie !) tout ce qu'un lecteur ne doit pas voir. */
export function sanitize(db: DatabaseSync, now = new Date()): void {
  db.exec("PRAGMA foreign_keys = OFF");
  for (const t of SOFT_DELETED) db.exec(`DELETE FROM ${t} WHERE deleted_at IS NOT NULL`);

  const hidden = [...livingPersonIds(db, now)];
  db.exec("CREATE TEMP TABLE hp (id TEXT PRIMARY KEY); CREATE TEMP TABLE hf (id TEXT PRIMARY KEY); CREATE TEMP TABLE he (id TEXT PRIMARY KEY);");
  db.exec("CREATE TEMP TABLE hs (id TEXT PRIMARY KEY); CREATE TEMP TABLE hm (id TEXT PRIMARY KEY);");
  const addHidden = db.prepare("INSERT OR IGNORE INTO hp VALUES (?)");
  for (const id of hidden) addHidden.run(id);
  db.exec(`
    INSERT OR IGNORE INTO hp SELECT id FROM persons WHERE is_private = 1;
    INSERT INTO hf SELECT id FROM families WHERE partner1_id IN (SELECT id FROM hp) OR partner2_id IN (SELECT id FROM hp);
    INSERT INTO he SELECT id FROM events
      WHERE is_private = 1 OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);

    -- Sources touchées : on les retirera si plus rien de visible ne les cite.
    CREATE TEMP TABLE touched AS SELECT DISTINCT source_id AS id FROM citations
      WHERE event_id IN (SELECT id FROM he) OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);

    DELETE FROM citations WHERE event_id IN (SELECT id FROM he) OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);
    DELETE FROM event_participants WHERE event_id IN (SELECT id FROM he) OR person_id IN (SELECT id FROM hp);
    DELETE FROM media_links WHERE person_id IN (SELECT id FROM hp) OR event_id IN (SELECT id FROM he);
    DELETE FROM notes WHERE is_private = 1 OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);
    DELETE FROM research_tasks WHERE person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);
    DELETE FROM corrections WHERE person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf) OR event_id IN (SELECT id FROM he);
    DELETE FROM gedcom_extras WHERE owner_id IN (SELECT id FROM hp UNION SELECT id FROM he UNION SELECT id FROM hf);
    DELETE FROM events WHERE id IN (SELECT id FROM he);
    DELETE FROM person_names WHERE person_id IN (SELECT id FROM hp);
    DELETE FROM family_children WHERE child_id IN (SELECT id FROM hp);
    UPDATE families SET partner1_id = NULL WHERE partner1_id IN (SELECT id FROM hp);
    UPDATE families SET partner2_id = NULL WHERE partner2_id IN (SELECT id FROM hp);
    DELETE FROM families WHERE partner1_id IS NULL AND partner2_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM family_children c WHERE c.family_id = families.id);

    -- Sources privées, et sources qui ne servaient qu'aux personnes cachées.
    INSERT INTO hs SELECT id FROM sources WHERE is_private = 1
      OR (id IN (SELECT id FROM touched) AND NOT EXISTS (SELECT 1 FROM citations c WHERE c.source_id = sources.id));
    DELETE FROM citations WHERE source_id IN (SELECT id FROM hs);
    UPDATE research_tasks SET result_source_id = NULL WHERE result_source_id IN (SELECT id FROM hs);
    DELETE FROM sources WHERE id IN (SELECT id FROM hs);

    -- Médias privés, images des sources retirées, photos des personnes cachées.
    INSERT INTO hm SELECT id FROM media WHERE is_private = 1 OR source_id IN (SELECT id FROM hs)
      OR id IN (SELECT portrait_media_id FROM persons WHERE id IN (SELECT id FROM hp));
    DELETE FROM media_links WHERE media_id IN (SELECT id FROM hm);
    UPDATE persons SET portrait_media_id = NULL WHERE portrait_media_id IN (SELECT id FROM hm);
    DELETE FROM media WHERE id IN (SELECT id FROM hm);
    -- Un média qui ne tenait plus qu'à des personnes cachées (sans source ni lien) n'a plus de raison d'être montré.
    DELETE FROM media WHERE source_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM media_links l WHERE l.media_id = media.id)
      AND NOT EXISTS (SELECT 1 FROM persons p WHERE p.portrait_media_id = media.id);

    DELETE FROM persons WHERE id IN (SELECT id FROM hp);

    -- Notes privées des lieux.
    UPDATE places SET notes = NULL WHERE notes_private = 1;

    -- Lieux qui ne servent plus à rien de visible (ni événement, ni recherche, ni commune absorbée).
    DELETE FROM places WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.place_id = places.id)
      AND NOT EXISTS (SELECT 1 FROM research_tasks r WHERE r.place_id = places.id)
      AND NOT EXISTS (SELECT 1 FROM places p2 WHERE p2.merged_into_id = places.id);
  `);
  for (const t of WIPED_TABLES) db.exec(`DELETE FROM ${t}`);
  db.exec("DROP TABLE hp; DROP TABLE hf; DROP TABLE he; DROP TABLE hs; DROP TABLE hm; DROP TABLE touched;");
}
