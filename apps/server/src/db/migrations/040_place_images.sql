-- Images d'un lieu (cadastre, carte ancienne, carte postale…) : un lien de plus dans
-- media_links, qui relie déjà les images aux personnes. Une même image peut ainsi
-- servir à un acte et à un lieu sans être copiée.
ALTER TABLE media_links ADD COLUMN place_id TEXT REFERENCES places(id);
ALTER TABLE media_links ADD COLUMN place_detail TEXT;      -- lieu-dit, quartier, rue
ALTER TABLE media_links ADD COLUMN kind TEXT;              -- genre, en texte libre (packages/core/src/place-images.ts)
ALTER TABLE media_links ADD COLUMN title TEXT;
ALTER TABLE media_links ADD COLUMN date_gedcom TEXT;
ALTER TABLE media_links ADD COLUMN date_sort TEXT;
ALTER TABLE media_links ADD COLUMN provenance TEXT;        -- d'où vient l'image : dépôt et cote, collection, site
ALTER TABLE media_links ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0;
CREATE INDEX media_links_place ON media_links(place_id);
CREATE INDEX media_links_media ON media_links(media_id);
