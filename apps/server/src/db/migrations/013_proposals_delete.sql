-- Une proposition peut aussi retirer quelque chose (delete_citation : retirer
-- une citation erronée). SQLite ne sait pas modifier une contrainte CHECK : la
-- table est recréée à l'identique, avec DELETE parmi les méthodes permises.
CREATE TABLE proposals_new (
  id TEXT PRIMARY KEY,
  token_id TEXT REFERENCES api_tokens(id) ON DELETE SET NULL,
  token_name TEXT,                               -- nom du jeton au moment de la proposition
  operation TEXT NOT NULL,                       -- create_event, update_person, delete_citation…
  method TEXT NOT NULL CHECK (method IN ('POST', 'PATCH', 'DELETE')),
  path TEXT NOT NULL,
  body TEXT NOT NULL,                            -- JSON
  summary TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'failed')),
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,                               -- nom de connexion de la personne qui a décidé
  result TEXT                                    -- JSON : réponse de l'API, ou code d'erreur
);
INSERT INTO proposals_new SELECT id, token_id, token_name, operation, method, path, body, summary, reason, status, created_at, decided_at, decided_by, result FROM proposals;
DROP TABLE proposals;
ALTER TABLE proposals_new RENAME TO proposals;
CREATE INDEX proposals_status ON proposals(status, created_at);
