-- Naissances multiples (jumeaux, triplés…) : ce que l'utilisateur en a dit.
-- Les naissances multiples sont détectées d'après les dates (voir
-- persons/births.ts) ; une ligne ici confirme ou écarte l'une d'elles, ou en
-- ajoute une que les dates ne montrent pas (date incomplète).
-- member_ids : les enfants de cette naissance (identifiants, liste JSON).
CREATE TABLE multiple_births (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'dismissed')),
  member_ids TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
