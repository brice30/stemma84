-- Preferences of the family tree (one row), as JSON. Missing keys take their
-- default (packages/core/src/preferences.ts), so new preferences need no migration.
CREATE TABLE preferences (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT
);
