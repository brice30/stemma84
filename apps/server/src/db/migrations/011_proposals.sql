-- Propositions de modification faites par l'IA (serveur MCP), en attente de
-- l'accord de l'utilisateur. Une proposition décrit l'appel de l'API qui
-- l'appliquera (méthode, chemin, corps JSON), limité aux opérations prévues
-- (voir routes/proposals.ts). Rien n'est appliqué avant l'acceptation, qui
-- passe par l'API avec le compte de la personne qui accepte : mêmes contrôles
-- que pour une saisie à la main.
CREATE TABLE proposals (
  id TEXT PRIMARY KEY,
  token_id TEXT REFERENCES api_tokens(id) ON DELETE SET NULL,
  token_name TEXT,                               -- nom du jeton au moment de la proposition
  operation TEXT NOT NULL,                       -- create_event, update_person…
  method TEXT NOT NULL CHECK (method IN ('POST', 'PATCH')),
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
CREATE INDEX proposals_status ON proposals(status, created_at);
