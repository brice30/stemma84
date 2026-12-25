-- Fiche d'un lieu, à la façon d'Heredis : une note (histoire du lieu, sources
-- à consulter…), privée ou non. Une note privée n'est montrée ni aux lecteurs
-- (privacy/reader-view.ts) ni dans les exports.
-- Les variantes d'un lieu (ancien nom, autre graphie) sont les lieux dont
-- merged_into_id désigne ce lieu, colonne déjà présente depuis 001.
ALTER TABLE places ADD COLUMN notes TEXT;
ALTER TABLE places ADD COLUMN notes_private INTEGER NOT NULL DEFAULT 0;
