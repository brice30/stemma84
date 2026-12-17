-- Accounts, sessions and activity log.
-- These tables are local to one server: they are never synchronised with the
-- desktop app, which has its own sign-in to the server.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,                        -- sign-in name, compared case-insensitively
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,                   -- "scrypt$N$r$p$salt$hash", never the password
  role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'reader')),
  totp_secret TEXT,                              -- base32 secret of the authenticator app
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  totp_last_step INTEGER,                        -- last code used, so it cannot be used twice
  recovery_codes TEXT,                           -- JSON list of SHA-256 of unused recovery codes
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  disabled_at TEXT
);
CREATE UNIQUE INDEX users_username ON users(lower(username));

-- One row per signed-in browser or device. The cookie holds a random token;
-- only its SHA-256 is stored, so a copy of the database cannot be used to sign in.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,                           -- SHA-256 of the cookie token
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,                      -- sent back by the web app on every change
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  remember INTEGER NOT NULL DEFAULT 0,
  user_agent TEXT,
  ip TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);

-- Failed sign-ins, by account and by address, to slow down password guessing.
CREATE TABLE login_failures (
  key TEXT PRIMARY KEY,                          -- "user:<name>" or "ip:<address>"
  failures INTEGER NOT NULL,
  last_failure_at TEXT NOT NULL,
  locked_until TEXT
);

-- Personal access tokens, for the MCP server (AI) and scripts.
CREATE TABLE api_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,               -- SHA-256 of the token, shown once at creation
  scope TEXT NOT NULL CHECK (scope IN ('read', 'propose')),
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);

-- What happened, for the owner: sign-ins, failures, accounts, backups, restores.
-- Data changes themselves are in change_log.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  user_id TEXT,
  username TEXT,
  action TEXT NOT NULL,                          -- "login", "login_failed", "backup"...
  detail TEXT,                                   -- JSON
  ip TEXT
);
CREATE INDEX audit_log_at ON audit_log(at);
