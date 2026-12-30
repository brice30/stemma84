-- Variantes d'un nom de famille : « DUPONT » et « DUPOND » sont le même nom
-- (is_same = 1), ou deux noms différents qu'il ne faut plus proposer (0).
-- Les noms reliés de proche en proche forment un groupe (persons/surnames.ts).
-- L'orthographe des fiches n'est jamais changée. Un import GEDCOM les garde.
CREATE TABLE surname_links (
  id TEXT PRIMARY KEY,
  name_a TEXT NOT NULL,
  name_b TEXT NOT NULL,
  is_same INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
