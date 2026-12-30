-- « Je sais quelque chose » : ce que la famille envoie depuis un lien de partage ou un
-- compte lecteur, si le propriétaire l'a permis pour cet accès. Un message n'est pas dans
-- l'arbre : il attend que le propriétaire le garde (note, recherche) ou l'écarte.
-- Aucune clé étrangère : le message survit au lien, à la fiche et à un import.
ALTER TABLE users ADD COLUMN can_contribute INTEGER NOT NULL DEFAULT 0;

CREATE TABLE contributions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,              -- lien ou compte d'où vient le message
  via TEXT NOT NULL,                  -- son libellé, gardé si le lien est supprimé
  person_id TEXT,                     -- NULL : pas d'une fiche en particulier
  person_label TEXT,                  -- nom de la fiche au moment de l'envoi
  topic TEXT NOT NULL,                -- add, correct, document
  message TEXT NOT NULL,
  sender TEXT NOT NULL,
  contact TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, accepted, refused
  result TEXT,                        -- note, research, none
  created_at TEXT NOT NULL,
  decided_at TEXT
);
CREATE INDEX contributions_status ON contributions(status, created_at);
CREATE INDEX contributions_user ON contributions(user_id, created_at);
