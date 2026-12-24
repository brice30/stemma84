-- L'acte que vise une recherche : quand cet événement reçoit une source citée,
-- la recherche passe « trouvée » d'elle-même, et revient « à faire » si la
-- source est retirée (voir apps/server/src/research/auto.ts).
-- Rempli à la création (« Actualiser » des actes sans source, propositions de
-- l'IA), par le rattrapage, ou au moment où la recherche se ferme. Les
-- recherches plus anciennes en sont dépourvues : l'acte est alors retrouvé
-- d'après la personne (ou le couple), le type et la date attendue.
ALTER TABLE research_tasks ADD COLUMN event_id TEXT REFERENCES events(id);
CREATE INDEX research_tasks_event ON research_tasks(event_id);
