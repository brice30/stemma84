-- Synchronisation avec l'application Windows (voir docs/synchronisation.md).
--
-- sync_meta : petites valeurs propres à cette base. Sur le serveur, « epoch »
-- change quand l'arbre est remplacé d'un bloc (restauration, import GEDCOM) :
-- le portable doit alors recopier l'arbre. Sur le portable : adresse du serveur,
-- clé, et où en est l'échange.
CREATE TABLE sync_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Portables autorisés à se synchroniser (sur le serveur). La clé n'est gardée
-- que sous forme d'empreinte ; elle n'est montrée qu'une fois, à la création.
CREATE TABLE sync_devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  last_sync_at TEXT,
  revoked_at TEXT
);

-- Conflits : un même champ modifié sur le serveur et sur le portable entre deux
-- synchronisations. La modification la plus récente est gardée ; l'autre est ici,
-- et peut être rétablie. Les valeurs sont en JSON.
CREATE TABLE sync_conflicts (
  id TEXT PRIMARY KEY,
  table_name TEXT NOT NULL,
  row_id TEXT NOT NULL,
  column_name TEXT NOT NULL,
  kept_value TEXT,
  kept_version TEXT,
  kept_device TEXT NOT NULL,
  lost_value TEXT,
  lost_version TEXT,
  lost_device TEXT NOT NULL,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolution TEXT CHECK (resolution IN ('kept', 'restored'))
);
CREATE INDEX sync_conflicts_open ON sync_conflicts(resolved_at);
