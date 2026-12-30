-- Récits de famille retouchés et gardés (Outils → Récit de famille). Un récit est
-- une copie : il ne change pas quand l'arbre change, et l'arbre ne change pas avec lui.
-- `person_id` n'est pas une clé étrangère : le récit survit à la fiche et à un import.
CREATE TABLE stories (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  person_id TEXT NOT NULL,            -- personne de départ
  story_settings TEXT NOT NULL,       -- étendue, générations, langue, cases cochées (JSON)
  story_content TEXT NOT NULL,        -- texte et empreintes des fiches au moment du récit (JSON, gzip, base64)
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
