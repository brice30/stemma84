-- Titre standard des sources (« Acte de naissance - DUPONT Jean Pierre »), voir
-- apps/server/src/sources/titles.ts.
-- title_auto : 1 quand le titre est recalculé automatiquement, 0 quand il a été
-- forcé à la main. title_original : le titre d'avant le premier recalcul (par
-- exemple celui venu de Heredis), gardé pour mémoire.
ALTER TABLE sources ADD COLUMN title_auto INTEGER NOT NULL DEFAULT 1;
ALTER TABLE sources ADD COLUMN title_original TEXT;
