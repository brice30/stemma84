-- Annotations dessinées sur l'image d'un acte (au stylet, au doigt ou à la souris) :
-- traits de stylo et de surligneur, en JSON (voir routes/media.ts, cleanAnnotations).
-- Le fichier de l'image n'est jamais modifié : les traits sont posés par-dessus à l'affichage.
ALTER TABLE media ADD COLUMN annotations TEXT;
