-- Liens de partage : un lien donne un accès en lecture seule, sans mot de passe,
-- comme un compte « lecteur ». Chaque lien est un compte de type 'link' : il a ses
-- sessions, se désactive (ce qui coupe l'accès) et apparaît dans le journal.
-- Le lien porte un jeton aléatoire ; seul son SHA-256 est gardé.
ALTER TABLE users ADD COLUMN kind TEXT NOT NULL DEFAULT 'account' CHECK (kind IN ('account', 'link'));
ALTER TABLE users ADD COLUMN link_token_hash TEXT;
ALTER TABLE users ADD COLUMN link_expires_at TEXT;
CREATE UNIQUE INDEX users_link_token ON users(link_token_hash) WHERE link_token_hash IS NOT NULL;
