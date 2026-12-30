-- Journal des recherches de l'IA : ce que l'assistant a cherché, où, et ce que cela a donné,
-- pour ne pas refaire la même recherche. Il l'écrit lui-même : ce n'est pas dans l'arbre.
-- Aucune clé étrangère : une ligne survit à la fiche, au jeton et à un import.
CREATE TABLE ai_searches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,              -- compte dont l'IA a fait la recherche
  token_name TEXT,
  person_id TEXT,                     -- NULL : pas d'une fiche en particulier
  person_label TEXT,                  -- nom de la fiche au moment de la recherche
  looked_for TEXT NOT NULL,           -- ce qui était cherché
  searched_in TEXT NOT NULL,          -- site, fonds, registre, ou l'arbre lui-même
  terms TEXT,                         -- mots, orthographes, années essayés
  url TEXT,
  result TEXT NOT NULL CHECK (result IN ('found', 'nothing', 'partial')),
  summary TEXT,                       -- ce qui a été trouvé, ce qui manque
  why_again TEXT,                     -- recherche refaite : ce qui a changé depuis la précédente
  created_at TEXT NOT NULL
);
CREATE INDEX ai_searches_person ON ai_searches(person_id, created_at);
CREATE INDEX ai_searches_user ON ai_searches(user_id, created_at);
