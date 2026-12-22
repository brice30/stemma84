-- Âge déclaré dans l'acte (balise GEDCOM AGE), en champs à part.
-- `age` : âge de la personne de l'événement ; `husband_age` / `wife_age` : âges des
-- époux pour un événement de couple (mariage, contrat…). Forme enregistrée :
-- « 35y », « 35y 3m », « <1y », « ~40y » (environ), ou le texte de l'acte tel quel.
-- Voir packages/core/src/ages.ts et docs/saisie.md (« Âge dans l'acte »).
ALTER TABLE events ADD COLUMN age TEXT;
ALTER TABLE events ADD COLUMN husband_age TEXT;
ALTER TABLE events ADD COLUMN wife_age TEXT;

-- Jusqu'ici l'import GEDCOM rangeait l'âge dans les détails, en lignes
-- « Âge : … », « Âge de l'époux : … », « Âge de l'épouse : … ». On les sort
-- de là : la valeur va dans la colonne, la ligne quitte les détails.
CREATE TEMP TABLE age_lines (prefix TEXT, col TEXT);
INSERT INTO age_lines VALUES ('Âge : ', 'age'), ('Âge de l''époux : ', 'husband_age'), ('Âge de l''épouse : ', 'wife_age');

-- Valeur d'une ligne : ce qui suit le préfixe, jusqu'à la fin de la ligne.
CREATE TEMP TABLE age_moves AS
SELECT e.id, l.col, l.prefix,
  CASE WHEN instr(rest, char(10)) > 0 THEN substr(rest, 1, instr(rest, char(10)) - 1) ELSE rest END AS value
FROM (
  SELECT e.id, l.prefix,
    substr(e.details, instr(char(10) || e.details, char(10) || l.prefix) + length(l.prefix)) AS rest
  FROM events e JOIN age_lines l ON instr(char(10) || e.details, char(10) || l.prefix) > 0
) AS r
JOIN events e ON e.id = r.id JOIN age_lines l ON l.prefix = r.prefix;

UPDATE events SET age = (SELECT trim(value) FROM age_moves m WHERE m.id = events.id AND m.col = 'age')
WHERE id IN (SELECT id FROM age_moves WHERE col = 'age');
UPDATE events SET husband_age = (SELECT trim(value) FROM age_moves m WHERE m.id = events.id AND m.col = 'husband_age')
WHERE id IN (SELECT id FROM age_moves WHERE col = 'husband_age');
UPDATE events SET wife_age = (SELECT trim(value) FROM age_moves m WHERE m.id = events.id AND m.col = 'wife_age')
WHERE id IN (SELECT id FROM age_moves WHERE col = 'wife_age');

-- Retrait des lignes déplacées (une par passage : un événement peut en avoir trois).
UPDATE events SET details = nullif(trim(replace(char(10) || details || char(10),
    char(10) || (SELECT m.prefix || m.value FROM age_moves m WHERE m.id = events.id AND m.col = 'age') || char(10), char(10)), char(10)), '')
WHERE id IN (SELECT id FROM age_moves WHERE col = 'age');
UPDATE events SET details = nullif(trim(replace(char(10) || details || char(10),
    char(10) || (SELECT m.prefix || m.value FROM age_moves m WHERE m.id = events.id AND m.col = 'husband_age') || char(10), char(10)), char(10)), '')
WHERE id IN (SELECT id FROM age_moves WHERE col = 'husband_age');
UPDATE events SET details = nullif(trim(replace(char(10) || details || char(10),
    char(10) || (SELECT m.prefix || m.value FROM age_moves m WHERE m.id = events.id AND m.col = 'wife_age') || char(10), char(10)), char(10)), '')
WHERE id IN (SELECT id FROM age_moves WHERE col = 'wife_age');

DROP TABLE age_moves;
DROP TABLE age_lines;
