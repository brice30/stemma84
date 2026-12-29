-- Journal des dépouillements : les registres déjà parcourus aux archives, qu'on
-- y ait trouvé quelque chose ou non, pour ne pas les relire. Indépendant des
-- personnes et des lieux de l'arbre (la commune est écrite en clair) : un import
-- GEDCOM qui remplace l'arbre le garde.
CREATE TABLE search_log (
  id TEXT PRIMARY KEY,
  commune TEXT NOT NULL,
  department_code TEXT,
  acts TEXT NOT NULL,                 -- codes séparés par des virgules, voir routes/search-log.ts
  year_from INTEGER NOT NULL,
  year_to INTEGER NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('found', 'nothing', 'partial')),
  searched_for TEXT,                  -- les noms ou les actes cherchés
  register TEXT,                      -- cote, vues
  url TEXT,
  searched_on TEXT,                   -- AAAA-MM-JJ
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);

-- Le dépôt d'archives où chercher, pour la feuille de route. NULL : les
-- Archives départementales du département de la recherche.
ALTER TABLE research_tasks ADD COLUMN repository_id TEXT REFERENCES repositories(id);
