-- Une personne peut avoir plusieurs professions au cours de sa vie : chacune
-- devient un événement OCCU (date, lieu et source facultatifs), le métier dans
-- events.label. L'ancien champ unique persons.occupation (« laboureur, cultivateur »)
-- est converti puis vidé. Pas d'entrée dans change_log : la synchronisation
-- n'existe pas encore, et toutes les copies passent par cette migration.

-- Professions déjà en événement (importées avec une date) : le métier passe de details à label.
UPDATE events
SET label = trim(CASE WHEN instr(details, char(10)) > 0 THEN substr(details, 1, instr(details, char(10)) - 1) ELSE details END),
    details = CASE WHEN instr(details, char(10)) > 0 THEN substr(details, instr(details, char(10)) + 1) ELSE NULL END
WHERE type = 'OCCU' AND (label IS NULL OR label = '') AND details IS NOT NULL;

-- Le champ unique, découpé aux virgules : un événement par métier qui n'existe pas déjà.
WITH RECURSIVE parts(person_id, item, rest) AS (
  SELECT id, '', occupation || ',' FROM persons WHERE occupation IS NOT NULL AND trim(occupation) <> '' AND deleted_at IS NULL
  UNION ALL
  SELECT person_id, trim(substr(rest, 1, instr(rest, ',') - 1)), substr(rest, instr(rest, ',') + 1) FROM parts WHERE rest <> ''
)
INSERT INTO events (id, type, label, person_id, research_state, created_at, updated_at, version)
SELECT lower(hex(randomblob(16))), 'OCCU', item, person_id, 'none',
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now') || '-00000000-server'
FROM parts p
WHERE item <> ''
  AND NOT EXISTS (SELECT 1 FROM events e WHERE e.person_id = p.person_id AND e.type = 'OCCU' AND e.deleted_at IS NULL AND lower(e.label) = lower(p.item));

UPDATE persons SET occupation = NULL WHERE occupation IS NOT NULL;
