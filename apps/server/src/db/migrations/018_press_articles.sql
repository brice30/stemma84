-- Articles de presse (source de type « press ») : où trouver l'article dans le
-- numéro, et de quel genre il est. Le titre du journal reste dans `document`
-- et la date du numéro dans `document_date_*`, comme avant.
-- `article_genre` : birth, marriage, death, obituary, news, legal, military,
-- honour, other (voir PRESS_GENRES dans packages/core/src/model.ts).
-- Voir docs/saisie.md, « Les articles de presse ».
ALTER TABLE sources ADD COLUMN page TEXT;
ALTER TABLE sources ADD COLUMN press_column TEXT;
ALTER TABLE sources ADD COLUMN article_genre TEXT;
