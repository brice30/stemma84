-- Problèmes du contrôle des données que l'utilisateur a examinés et jugés
-- normaux (un couple de même sexe, un sexe vraiment inconnu…) : ils ne sont
-- plus montrés. La clé décrit le problème et les personnes concernées.
CREATE TABLE check_ignored (
  key TEXT PRIMARY KEY,
  ignored_at TEXT NOT NULL,
  ignored_by TEXT
);
