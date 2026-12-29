-- Conclusions écrites pour les cas difficiles (filiation incertaine, actes qui
-- se contredisent) : la question, les preuves pour et contre avec leurs actes,
-- la conclusion et son degré de certitude. Une conclusion ne change aucun lien
-- de l'arbre ; le récit de famille la reprend (story/story.ts).
CREATE TABLE conclusions (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES persons(id),
  question TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT 'other' CHECK (topic IN ('father', 'mother', 'other')),
  conclusion TEXT,
  certainty TEXT NOT NULL DEFAULT 'open' CHECK (certainty IN ('certain', 'probable', 'possible', 'open')),
  evidence TEXT NOT NULL DEFAULT '[]',   -- JSON : [{side: 'for' | 'against', text, sourceId | null}]
  is_private INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX conclusions_person ON conclusions(person_id);
