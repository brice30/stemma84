-- Photo d'illustration d'une personne (portrait) : un média de la table media,
-- rangé dans le dossier portraits/ (voir docs/nommage-des-medias.md).
ALTER TABLE persons ADD COLUMN portrait_media_id TEXT REFERENCES media(id);
