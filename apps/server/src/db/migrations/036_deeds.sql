-- Actes notariés et successions, détaillés d'après l'acte (une source) : genre,
-- notaire, personnes avec leur rôle et leur part, biens avec leur valeur. Tout est
-- écrit comme dans l'acte ; rien ne crée ni ne change un lien de parenté.
CREATE TABLE deeds (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id),
  deed_type TEXT NOT NULL,
  notary TEXT,
  notary_place TEXT,
  registered TEXT,                         -- contrôle ou enregistrement : bureau, date, droits
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX deeds_source ON deeds(source_id);

CREATE TABLE deed_people (
  id TEXT PRIMARY KEY,
  deed_id TEXT NOT NULL REFERENCES deeds(id),
  position INTEGER NOT NULL,
  person_id TEXT REFERENCES persons(id),   -- NULL : nommé dans l'acte, sans fiche
  name TEXT,
  deed_role TEXT NOT NULL,
  relation TEXT,                           -- « fils aîné », « veuve » : du texte, jamais une filiation
  share TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX deed_people_deed ON deed_people(deed_id);
CREATE INDEX deed_people_person ON deed_people(person_id);

CREATE TABLE deed_assets (
  id TEXT PRIMARY KEY,
  deed_id TEXT NOT NULL REFERENCES deeds(id),
  position INTEGER NOT NULL,
  asset_kind TEXT NOT NULL,
  description TEXT,
  location TEXT,
  amount TEXT,                             -- tel qu'écrit : « 1 200 livres 10 sous »
  party TEXT,                              -- qui l'apporte, le reçoit ou le doit
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX deed_assets_deed ON deed_assets(deed_id);
