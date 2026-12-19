-- Ce que Heredis exporte et que Stemma84 ne gardait pas :
--   coordonnées GPS de la précision du lieu (hameau, rue : balise _SUBMAP) ;
--   étiquettes libres d'une personne ou d'un événement (balise _ETI), séparées par des virgules ;
--   adresse e-mail d'un dépôt d'archives (balise EMAIL).
ALTER TABLE events ADD COLUMN place_detail_latitude REAL;
ALTER TABLE events ADD COLUMN place_detail_longitude REAL;
ALTER TABLE events ADD COLUMN tags TEXT;
ALTER TABLE persons ADD COLUMN tags TEXT;
ALTER TABLE repositories ADD COLUMN email TEXT;
