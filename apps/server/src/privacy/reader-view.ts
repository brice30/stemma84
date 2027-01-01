/**
 * Ce que voit un lecteur (compte « lecteur » ou lien de partage) : une copie de
 * la base, en mémoire, d'où sont retirés avant toute réponse, sauf ce que le
 * propriétaire a choisi de lui montrer (voir ReaderShows)
 *
 *   - les personnes vivantes (voir living.ts) et les fiches privées : leurs noms,
 *     événements, notes, photos, citations, recherches et corrections ;
 *   - les unions où l'un des conjoints est caché : la date et le lieu du mariage,
 *     les notes du couple (l'autre conjoint et les enfants visibles restent) ;
 *   - les sources, médias, événements, notes et recherches privés ;
 *   - les sources qui ne servaient qu'aux personnes cachées (leur titre porte le
 *     nom de la personne) et leurs images ; un acte commun reste, sans le nom des
 *     personnes cachées dans son titre ni ses noms de fichiers (shared-sources.ts) ;
 *   - dans les foyers recensés, les lignes des personnes cachées (vidées, pour dire
 *     qu'il manque quelqu'un), et, tant que les vivants sont cachés, les noms sans
 *     fiche et les notes d'un recensement trop récent pour que tous soient morts ;
 *   - dans les actes notariés détaillés, de même, les personnes cachées ; et tous les biens dès
 *     qu'une personne est cachée ou que l'acte est trop récent ;
 *   - les lieux où ne se passe plus rien de visible (le lieu d'un mariage caché) ;
 *   - les images de ces lieux, celles marquées privées, et l'acte ou le portrait d'une
 *     personne cachée qu'on aurait aussi rangé dans un lieu ;
 *   - les dictionnaires de saisie (noms, prénoms, métiers tapés), inutiles en lecture ;
 *   - tout ce qui a été supprimé (gardé d'ordinaire pour l'historique), le journal
 *     des modifications, les comptes, sessions, jetons et le journal d'activité.
 *
 * Un compte limité à une branche (branch.ts) ne garde que les personnes de sa
 * branche ; en sortent aussi les sources et les images qui ne servent à aucune
 * d'elles. Un éditeur limité lit cette copie, mais y voit tout ce qui est de sa
 * branche, vivants et données privées compris.
 *
 * Toutes les routes de lecture répondent à un lecteur depuis cette copie (voir
 * db/store.ts) : rien ne peut lui être envoyé par oubli, même par un écran ajouté
 * plus tard. La copie est refaite quand l'arbre a changé.
 */
import { DatabaseSync } from "node:sqlite";
import { branchMembers, type Branch } from "./branch.ts";
import { maskSharedSources, namesBySource } from "./shared-sources.ts";
import { addLatestYear, livingPersonIds, privacyRules } from "./living.ts";
import { nameKey } from "../persons/surnames.ts";

/** Ce que le propriétaire choisit de montrer à un lecteur ou par un lien ; masqué par défaut. */
export interface ReaderShows {
  /** Les personnes vivantes. */
  living: boolean;
  /** Les fiches marquées privées. */
  privatePeople: boolean;
  /** Les événements, sources, images, notes et recherches marqués privés. */
  privateActs: boolean;
}
export const SHOWS_NOTHING_MORE: ReaderShows = { living: false, privatePeople: false, privateActs: false };
export const SHOWS_ALL: ReaderShows = { living: true, privatePeople: true, privateActs: true };
/** Une copie remplacée sert encore aux requêtes en cours : fermée un peu plus tard. */
const CLOSE_AFTER_MS = 60_000;

/** Tables de l'arbre : celles dont un changement oblige à refaire la copie. */
const TREE_TABLES = [
  "persons", "person_names", "families", "family_children", "notes", "places", "dictionary_entries", "events",
  "event_participants", "repositories", "sources", "citations", "media", "media_links", "research_tasks",
  "corrections", "gedcom_extras", "multiple_births", "conclusions", "census_households", "census_lines", "deeds", "deed_people", "deed_assets", "local_facts", "surname_links", "preferences",
];
/** Tables vidées dans la copie : comptes, sécurité et historique. */
const WIPED_TABLES = ["dictionary_entries", "change_log", "revisions", "audit_log", "sessions", "api_tokens", "login_failures", "users", "check_ignored",
  "oauth_clients", "oauth_requests", "oauth_grants", "proposals", "sync_devices", "sync_conflicts",
  // Le journal des dépouillements nomme qui l'on veut : jamais montré aux lecteurs.
  "search_log",
  // Un récit gardé peut nommer des personnes vivantes ou privées.
  "stories",
  // Ce que la famille a écrit au propriétaire, avec des noms et des adresses.
  "contributions",
  // Ce que l'IA a cherché, sur n'importe qui.
  "ai_searches"];
/** Tables où les lignes supprimées (deleted_at) sont effacées pour de bon. */
const SOFT_DELETED = TREE_TABLES.filter((t) => t !== "preferences");

/** Une copie par combinaison de choix utilisée, toutes tirées du même état de l'arbre. */
const caches = new WeakMap<DatabaseSync, { fingerprint: string; copies: Map<string, DatabaseSync> }>();

/**
 * Empreinte de l'état de l'arbre : dernier numéro du journal, qui ne fait que monter, plus le nombre de
 * lignes et la dernière modification de chaque table pour ce qui n'y passe pas. Les dates seules ne
 * suffisent pas : un portable à l'heure en avance cacherait les modifications suivantes.
 */
function fingerprint(db: DatabaseSync): string {
  const parts = TREE_TABLES.map((t) => `(SELECT COUNT(*) || '/' || IFNULL(MAX(updated_at), '') FROM ${t})`);
  parts.push("(SELECT IFNULL(MAX(seq), 0) FROM change_log)", "IFNULL((SELECT value FROM preferences WHERE id = 1), '')");
  const row = db.prepare(`SELECT ${parts.join(" || '|' || ")} AS f`).get() as { f: string };
  // L'année compte aussi : une personne peut cesser d'être « vivante » au 1er janvier.
  return `${new Date().getFullYear()}|${row.f}`;
}

/** La copie pour un lecteur, refaite seulement si l'arbre a changé depuis la dernière. */
export function readerDatabase(db: DatabaseSync, shows: ReaderShows = SHOWS_NOTHING_MORE, branch: Branch | null = null): DatabaseSync {
  const f = fingerprint(db);
  let cache = caches.get(db);
  if (!cache || cache.fingerprint !== f) {
    const old = [...(cache?.copies.values() ?? [])];
    if (old.length) setTimeout(() => old.forEach((copy) => copy.close()), CLOSE_AFTER_MS).unref();
    cache = { fingerprint: f, copies: new Map() };
    caches.set(db, cache);
  }
  const key = [shows.living, shows.privatePeople, shows.privateActs].map(Number).join("") + (branch ? ` ${branch.kind} ${branch.personId}` : "");
  let copy = cache.copies.get(key);
  if (!copy) {
    copy = memoryCopy(db);
    sanitize(copy, new Date(), shows, branch);
    cache.copies.set(key, copy);
  }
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
export function sanitize(db: DatabaseSync, now = new Date(), shows: ReaderShows = SHOWS_NOTHING_MORE, branch: Branch | null = null): void {
  // Conditions SQL : « est privé et doit être masqué ».
  const privatePerson = shows.privatePeople ? "0" : "is_private = 1";
  const privateAct = shows.privateActs ? "0" : "is_private = 1";
  db.exec("PRAGMA foreign_keys = OFF");
  for (const t of SOFT_DELETED) db.exec(`DELETE FROM ${t} WHERE deleted_at IS NOT NULL`);

  const names = namesBySource(db);
  const hidden = shows.living ? [] : [...livingPersonIds(db, now)];
  db.exec("CREATE TEMP TABLE hp (id TEXT PRIMARY KEY); CREATE TEMP TABLE hf (id TEXT PRIMARY KEY); CREATE TEMP TABLE he (id TEXT PRIMARY KEY);");
  db.exec("CREATE TEMP TABLE hs (id TEXT PRIMARY KEY); CREATE TEMP TABLE hm (id TEXT PRIMARY KEY);");
  const addHidden = db.prepare("INSERT OR IGNORE INTO hp VALUES (?)");
  for (const id of hidden) addHidden.run(id);
  if (branch) {
    const members = branchMembers(db, branch);
    for (const p of db.prepare("SELECT id FROM persons").all() as { id: string }[]) if (!members.has(p.id)) addHidden.run(p.id);
  }
  /** Année du plus récent recensement dont tous les inscrits sont tenus pour morts. */
  const oldCensus = shows.living ? 9999 : now.getFullYear() - privacyRules(db).livingYears;
  addLatestYear(db);
  const recent = shows.living ? "0" : `latest_year(date_gedcom, date_sort) > ${oldCensus}`;
  /** Rien n'est masqué : une source que rien ne cite peut se montrer. */
  const showsAll = shows.living && shows.privatePeople && shows.privateActs && !branch;
  db.exec(`
    INSERT OR IGNORE INTO hp SELECT id FROM persons WHERE ${privatePerson};
    INSERT INTO hf SELECT id FROM families WHERE partner1_id IN (SELECT id FROM hp) OR partner2_id IN (SELECT id FROM hp);
    INSERT INTO he SELECT id FROM events
      WHERE ${privateAct} OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);

    -- Sources touchées : on les retirera si plus rien de visible ne les cite.
    CREATE TEMP TABLE touched AS SELECT DISTINCT source_id AS id FROM citations
      WHERE event_id IN (SELECT id FROM he) OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);

    DELETE FROM citations WHERE event_id IN (SELECT id FROM he) OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);
    DELETE FROM event_participants WHERE event_id IN (SELECT id FROM he) OR person_id IN (SELECT id FROM hp);
    DELETE FROM media_links WHERE place_id IS NOT NULL AND (${privateAct}
      OR media_id IN (SELECT media_id FROM media_links WHERE person_id IN (SELECT id FROM hp) OR event_id IN (SELECT id FROM he)));
    DELETE FROM media_links WHERE person_id IN (SELECT id FROM hp) OR event_id IN (SELECT id FROM he);
    DELETE FROM notes WHERE ${privateAct} OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);
    DELETE FROM research_tasks WHERE ${privateAct} OR person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf);
    DELETE FROM conclusions WHERE ${privateAct} OR person_id IN (SELECT id FROM hp);
    DELETE FROM corrections WHERE person_id IN (SELECT id FROM hp) OR family_id IN (SELECT id FROM hf) OR event_id IN (SELECT id FROM he);
    DELETE FROM gedcom_extras WHERE owner_id IN (SELECT id FROM hp UNION SELECT id FROM he UNION SELECT id FROM hf);
    -- Foyers recensés : une ligne vidée reste, elle dit qu'une personne est masquée.
    UPDATE census_lines SET person_id = NULL, event_id = NULL, surname = NULL, given = NULL, sex = 'U', age = NULL, birth_year = NULL, occupation = NULL, relation = NULL
      WHERE person_id IN (SELECT id FROM hp) OR event_id IN (SELECT id FROM he)
        OR (person_id IS NULL AND household_id IN (SELECT id FROM census_households WHERE ${recent}));
    UPDATE census_households SET notes = NULL WHERE ${recent};
    UPDATE census_households SET previous_event_id = NULL WHERE previous_event_id IN (SELECT id FROM he);
    -- Actes notariés : une ligne vidée dit qu'une personne est masquée ; les biens en diraient trop.
    CREATE TEMP TABLE hd AS SELECT d.id FROM deeds d JOIN sources s ON s.id = d.source_id WHERE ${shows.living ? "0" : `latest_year(s.document_date_gedcom, s.document_date_sort) > ${oldCensus}`};
    CREATE TEMP TABLE hdp AS SELECT DISTINCT deed_id AS id FROM deed_people WHERE person_id IN (SELECT id FROM hp);
    UPDATE deed_people SET person_id = NULL, name = NULL, deed_role = 'other', relation = NULL, share = NULL
      WHERE person_id IN (SELECT id FROM hp) OR (person_id IS NULL AND (deed_id IN (SELECT id FROM hd)${branch ? " OR 1" : ""}));
    DELETE FROM deed_assets WHERE deed_id IN (SELECT id FROM hd UNION SELECT id FROM hdp);
    UPDATE deeds SET notes = NULL WHERE id IN (SELECT id FROM hd UNION SELECT id FROM hdp);
    DELETE FROM events WHERE id IN (SELECT id FROM he);
    -- Naissances multiples : sans les enfants cachés, et sans elles s'il n'en reste qu'un.
    UPDATE multiple_births SET member_ids = (SELECT json_group_array(value) FROM json_each(member_ids) WHERE value NOT IN (SELECT id FROM hp));
    DELETE FROM multiple_births WHERE json_array_length(member_ids) < 2;
    DELETE FROM person_names WHERE person_id IN (SELECT id FROM hp);
    DELETE FROM family_children WHERE child_id IN (SELECT id FROM hp);
    UPDATE families SET partner1_id = NULL WHERE partner1_id IN (SELECT id FROM hp);
    UPDATE families SET partner2_id = NULL WHERE partner2_id IN (SELECT id FROM hp);
    DELETE FROM families WHERE partner1_id IS NULL AND partner2_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM family_children c WHERE c.family_id = families.id);

    -- Sources privées, et sources que plus rien de visible ne cite : on ne sait pas de qui elles parlent
    -- (l'acte d'une personne vivante supprimée, par exemple). Un vieux recensement saisi se montre seul.
    INSERT INTO hs SELECT id FROM sources WHERE ${privateAct}
      OR (${showsAll ? "0" : "1"} AND NOT EXISTS (SELECT 1 FROM citations c WHERE c.source_id = sources.id)
        ${branch ? "" : `AND (id IN (SELECT id FROM touched) OR NOT EXISTS (SELECT 1 FROM census_households h WHERE h.source_id = sources.id AND NOT (${recent})))`});
    DELETE FROM citations WHERE source_id IN (SELECT id FROM hs);
    UPDATE research_tasks SET result_source_id = NULL WHERE result_source_id IN (SELECT id FROM hs);
    -- Une preuve tirée d'un acte retiré disparaît avec lui.
    UPDATE conclusions SET evidence = (SELECT json_group_array(json(value)) FROM json_each(evidence)
      WHERE json_extract(value, '$.sourceId') IS NULL OR json_extract(value, '$.sourceId') NOT IN (SELECT id FROM hs));
    DELETE FROM sources WHERE id IN (SELECT id FROM hs);
    DELETE FROM census_households WHERE source_id IN (SELECT id FROM hs)
      OR NOT EXISTS (SELECT 1 FROM census_lines l WHERE l.household_id = census_households.id AND ${branch ? "l.person_id IS NOT NULL" : "(l.surname IS NOT NULL OR l.given IS NOT NULL)"});
    DELETE FROM census_lines WHERE household_id NOT IN (SELECT id FROM census_households);
    DELETE FROM deeds WHERE source_id IN (SELECT id FROM hs);
    DELETE FROM deed_people WHERE deed_id NOT IN (SELECT id FROM deeds);
    DELETE FROM deed_assets WHERE deed_id NOT IN (SELECT id FROM deeds);
    UPDATE census_households SET previous_id = NULL WHERE previous_id NOT IN (SELECT id FROM census_households);

    -- Médias privés, images des sources retirées, photos des personnes cachées.
    INSERT INTO hm SELECT id FROM media WHERE ${privateAct} OR source_id IN (SELECT id FROM hs)
      OR id IN (SELECT portrait_media_id FROM persons WHERE id IN (SELECT id FROM hp));
    DELETE FROM media_links WHERE media_id IN (SELECT id FROM hm);
    UPDATE persons SET portrait_media_id = NULL WHERE portrait_media_id IN (SELECT id FROM hm);
    DELETE FROM media WHERE id IN (SELECT id FROM hm);
    -- Un média qui ne tenait plus qu'à des personnes cachées (sans source ni lien) n'a plus de raison d'être montré.
    DELETE FROM media WHERE source_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM media_links l WHERE l.media_id = media.id)
      AND NOT EXISTS (SELECT 1 FROM persons p WHERE p.portrait_media_id = media.id);

    DELETE FROM persons WHERE id IN (SELECT id FROM hp);
    -- Recherches qui ne disent pas de qui il s'agit : pas forcément de cette branche.
    ${branch ? "DELETE FROM research_tasks WHERE person_id IS NULL AND family_id IS NULL;" : ""}
    -- Corrections dans le même cas : leur texte peut nommer une personne cachée, et elles n'ont pas de case « privée ».
    ${showsAll ? "" : "DELETE FROM corrections WHERE person_id IS NULL AND family_id IS NULL AND event_id IS NULL;"}

    -- Faits d'histoire locale marqués privés.
    DELETE FROM local_facts WHERE ${privateAct};

    -- Notes privées des lieux.
    ${shows.privateActs ? "" : "UPDATE places SET notes = NULL WHERE notes_private = 1;"}

    -- Lieux qui ne servent plus à rien de visible (ni événement, ni recherche, ni commune absorbée).
    DELETE FROM places WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.place_id = places.id)
      AND NOT EXISTS (SELECT 1 FROM research_tasks r WHERE r.place_id = places.id)
      AND NOT EXISTS (SELECT 1 FROM census_households h WHERE h.place_id = places.id)
      AND NOT EXISTS (SELECT 1 FROM places p2 WHERE p2.merged_into_id = places.id);
    -- Les images des lieux retirés partent avec eux, sauf si un acte ou un portrait les montre aussi.
    CREATE TEMP TABLE lost AS SELECT media_id AS id FROM media_links WHERE place_id NOT IN (SELECT id FROM places);
    DELETE FROM media_links WHERE place_id NOT IN (SELECT id FROM places);
    DELETE FROM media WHERE id IN (SELECT id FROM lost) AND source_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM media_links l WHERE l.media_id = media.id)
      AND NOT EXISTS (SELECT 1 FROM persons p WHERE p.portrait_media_id = media.id);
  `);
  // Variantes d'un nom que plus personne de visible ne porte : elles le trahiraient.
  const shown = new Set((db.prepare("SELECT DISTINCT surname FROM person_names WHERE surname IS NOT NULL").all() as { surname: string }[]).map((n) => nameKey(n.surname)));
  for (const l of db.prepare("SELECT id, name_a, name_b FROM surname_links").all() as { id: string; name_a: string; name_b: string }[])
    if (!shown.has(nameKey(l.name_a)) || !shown.has(nameKey(l.name_b))) db.prepare("DELETE FROM surname_links WHERE id = ?").run(l.id);
  maskSharedSources(db, names);
  if (branch) startFrom(db, branch.personId);
  for (const t of WIPED_TABLES) db.exec(`DELETE FROM ${t}`);
  db.exec("DROP TABLE hp; DROP TABLE hf; DROP TABLE he; DROP TABLE hs; DROP TABLE hm; DROP TABLE hd; DROP TABLE hdp; DROP TABLE touched; DROP TABLE lost;");
}

/** L'individu principal est hors de la branche : les écrans partent de la personne de la branche. */
function startFrom(db: DatabaseSync, personId: string): void {
  const row = db.prepare("SELECT value FROM preferences WHERE id = 1").get() as { value: string } | undefined;
  const value = (row ? JSON.parse(row.value) : {}) as { general?: { rootPersonId?: unknown } };
  const root = value.general?.rootPersonId;
  if (typeof root === "string" && db.prepare("SELECT 1 FROM persons WHERE id = ?").get(root)) return;
  value.general = { ...value.general, rootPersonId: personId };
  db.prepare("INSERT INTO preferences (id, value, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value").run(JSON.stringify(value), new Date().toISOString());
}
