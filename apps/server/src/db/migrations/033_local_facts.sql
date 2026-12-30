-- Faits d'histoire locale ajoutés par l'utilisateur (inondation, fermeture d'une
-- usine, construction d'un pont) : ils complètent le catalogue des grands faits
-- (packages/core/src/history.ts) dans la chronologie, la frise et le récit.
-- Rattachés à aucune personne : un import GEDCOM qui remplace l'arbre les garde.
CREATE TABLE local_facts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date_gedcom TEXT NOT NULL,
  date_sort TEXT NOT NULL,
  end_gedcom TEXT,                    -- fin d'une période
  end_sort TEXT,
  commune TEXT,                       -- en clair ; vide : tout le département, ou partout
  department_code TEXT,
  description TEXT,
  source TEXT,                        -- d'où vient le fait
  url TEXT,
  is_private INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
