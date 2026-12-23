-- Historique des modifications (révisions), comme celui de Gramps Web.
-- Une révision regroupe tout ce qu'un enregistrement a changé d'un coup (une
-- personne et son nom, un lien et la famille créée…) : qui, quand, et pourquoi
-- (saisie, proposition de l'IA acceptée, annulation, synchronisation).
-- Voir apps/server/src/routes/revisions.ts et docs/historique.md.
CREATE TABLE revisions (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  user_id TEXT,
  username TEXT,
  -- edit : saisie ; proposal : proposition de l'IA acceptée ; undo : annulation d'une révision ;
  -- sync : modifications reçues de l'application Windows.
  kind TEXT NOT NULL DEFAULT 'edit' CHECK (kind IN ('edit', 'proposal', 'undo', 'sync')),
  -- Phrase lisible quand il y en a une (résumé de la proposition de l'IA).
  summary TEXT,
  -- Révision annulée par celle-ci (kind = undo), et révision qui a annulé celle-ci.
  undoes TEXT,
  undone_by TEXT
);
CREATE INDEX revisions_created ON revisions(created_at);

-- Chaque ligne du journal des changements sait à quelle révision elle appartient,
-- et garde les valeurs d'avant des colonnes changées (JSON ; NULL pour une création),
-- ce qui permet de montrer l'avant / après et d'annuler.
-- Les changements d'avant cette version n'ont ni révision ni valeurs d'avant.
ALTER TABLE change_log ADD COLUMN revision_id TEXT;
ALTER TABLE change_log ADD COLUMN previous TEXT;
CREATE INDEX change_log_revision ON change_log(revision_id);
