-- Recensements saisis par foyer : le ménage tel qu'il est écrit dans la liste, avec
-- ceux qui n'ont pas de fiche (domestiques, pensionnaires). Sert à comparer un foyer
-- d'un recensement à l'autre. Ce qui concerne une fiche (événement CENS, métier) est
-- aussi dans events. Le lien avec le chef est un texte : jamais une filiation.
CREATE TABLE census_households (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id),
  date_gedcom TEXT NOT NULL,
  date_sort TEXT NOT NULL,
  place_id TEXT REFERENCES places(id),
  place_detail TEXT,
  notes TEXT,
  -- Le même foyer au recensement précédent, choisi par l'utilisateur : un ménage saisi
  -- ici, ou l'un des événements CENS d'un recensement saisi fiche par fiche.
  previous_id TEXT REFERENCES census_households(id),
  previous_event_id TEXT REFERENCES events(id),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX census_households_source ON census_households(source_id);

CREATE TABLE census_lines (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES census_households(id),
  position INTEGER NOT NULL,
  person_id TEXT REFERENCES persons(id),   -- NULL : cité par son nom, sans fiche
  event_id TEXT REFERENCES events(id),     -- son événement CENS
  surname TEXT,
  given TEXT,
  sex TEXT NOT NULL DEFAULT 'U' CHECK (sex IN ('M', 'F', 'U')),
  age TEXT,
  birth_year INTEGER,
  occupation TEXT,
  relation TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX census_lines_household ON census_lines(household_id);
CREATE INDEX census_lines_person ON census_lines(person_id);
CREATE INDEX census_lines_event ON census_lines(event_id);
