-- Connexion d'un assistant (Claude…) par OAuth, sans jeton collé à la main :
-- le connecteur s'inscrit (oauth_clients), l'utilisateur donne son accord dans
-- Stemma84 (oauth_requests puis oauth_grants), et l'assistant reçoit des
-- jetons d'accès courts (api_tokens.grant_id) qu'il renouvelle seul.
-- Voir apps/server/src/routes/oauth.ts et docs/ia-mcp.md.

CREATE TABLE oauth_clients (
  id TEXT PRIMARY KEY,                           -- client_id donné au connecteur
  name TEXT NOT NULL,                            -- nom annoncé par le connecteur (non vérifié)
  redirect_uris TEXT NOT NULL,                   -- JSON : adresses de retour permises
  secret_hash TEXT,                              -- SHA-256 du secret ; vide pour un client public (PKCE seul)
  created_at TEXT NOT NULL
);

-- Demande en attente de l'accord de l'utilisateur (10 minutes).
CREATE TABLE oauth_requests (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL,
  state TEXT,
  code_challenge TEXT NOT NULL,                  -- PKCE, méthode S256
  expires_at TEXT NOT NULL
);

-- Accès accordé par un utilisateur à un connecteur. Le code d'autorisation
-- (à usage unique, 10 minutes) est effacé dès qu'il est échangé.
CREATE TABLE oauth_grants (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('read', 'propose')),
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT,
  code_hash TEXT UNIQUE,
  code_expires_at TEXT,
  code_challenge TEXT,
  redirect_uri TEXT,
  refresh_hash TEXT UNIQUE,
  refresh_expires_at TEXT
);

-- Les jetons d'accès OAuth sont des jetons ordinaires, rattachés à leur accès et limités dans le temps.
ALTER TABLE api_tokens ADD COLUMN grant_id TEXT REFERENCES oauth_grants(id) ON DELETE CASCADE;
ALTER TABLE api_tokens ADD COLUMN expires_at TEXT;
